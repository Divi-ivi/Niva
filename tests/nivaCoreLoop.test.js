import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { loginUser, signupUser } from '../src/services/authService';
import {
  acceptApplicant,
  applyToTask,
  getApplicationsForTask,
  getApplicationsForWorker,
  withdrawApplication,
} from '../src/services/applicationService';
import { loadDemoDb, resetDemoDb } from '../src/services/demoStore';
import { getReviewsForUser, submitReview } from '../src/services/reviewService';
import { blockUser, createReport } from '../src/services/safetyService';
import {
  createTask,
  getOpenTasks,
  getPosterTasks,
  getTaskById,
  getTasksByIds,
  markTaskCompleted,
  markTaskPaidSimulated,
} from '../src/services/taskService';
import {
  getCachedSavedGigIds,
  getUserProfile,
  markAccountVerified,
  toggleSavedGig,
} from '../src/services/userService';
import { AGE_TIERS, CATEGORIES, RISK_LEVELS } from '../src/utils/constants';
import { SEED_TASKS, SEED_USERS } from '../src/utils/seedData';
import {
  calculateAge,
  getAgeTierFromDob,
  isMinorFromDob,
  validateAttachmentFile,
  validateDob,
  validateGuardianConsent,
} from '../src/utils/validators';

function createMemoryStorage() {
  let store = {};
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null;
    },
    setItem(key, value) {
      store[key] = String(value);
    },
    removeItem(key) {
      delete store[key];
    },
    clear() {
      store = {};
    },
  };
}

describe('Validators, tiered minor age logic, and seed data', () => {
  it('computes exact calendar age and 12-14 / 15-17 / 18+ age tiers', () => {
    const ref = new Date(2026, 10, 29); // Nov 29, 2026
    expect(calculateAge('2008-11-29', ref)).toBe(18);
    expect(getAgeTierFromDob('2008-11-29', ref)).toBe(AGE_TIERS.ADULT);
    expect(isMinorFromDob('2008-11-29', ref)).toBe(false);

    expect(calculateAge('2008-11-30', ref)).toBe(17);
    expect(getAgeTierFromDob('2008-11-30', ref)).toBe(AGE_TIERS.OLDER_MINOR);
    expect(isMinorFromDob('2008-11-30', ref)).toBe(true);

    expect(calculateAge('2011-11-30', ref)).toBe(14);
    expect(getAgeTierFromDob('2011-11-30', ref)).toBe(AGE_TIERS.YOUNG_MINOR);

    expect(calculateAge('2014-11-29', ref)).toBe(12);
    expect(getAgeTierFromDob('2014-11-29', ref)).toBe(AGE_TIERS.YOUNG_MINOR);
  });

  it('allows age 12+, rejects under-12 and future DOB', () => {
    const ref = new Date(2026, 10, 29);
    expect(validateDob('2028-01-01', ref)).toContain('future');
    expect(validateDob('2015-01-01', ref)).toContain('12'); // 11 yrs
    expect(validateDob('2014-05-10', ref)).toBe(''); // 12 yrs
  });

  it('requires full guardian consent for minors', () => {
    expect(
      validateGuardianConsent({
        approves: true,
        linksContact: false,
        guardianName: 'Priya',
        guardianPhone: '9811122334',
      }).valid
    ).toBe(false);

    expect(
      validateGuardianConsent({
        approves: true,
        linksContact: true,
        guardianName: 'Priya Sharma',
        guardianPhone: '9811122334',
      }).valid
    ).toBe(true);
  });

  it('rejects dangerous attachment extensions', () => {
    expect(validateAttachmentFile({ name: 'sketch.png', size: 1024 }, true)).toBe('');
    expect(validateAttachmentFile({ name: 'virus.exe', size: 1024 }, true)).toMatch(
      /not allowed/i
    );
  });

  it('seeds at least 3 open tasks for every category and mixes verified/unverified users', () => {
    expect(CATEGORIES).toContain('Painting');
    expect(CATEGORIES).toContain('Cleaning');

    for (const cat of CATEGORIES) {
      const openCount = SEED_TASKS.filter(
        (t) => t.category === cat && t.status === 'open'
      ).length;
      expect(openCount).toBeGreaterThanOrEqual(3);
    }

    const verifiedCount = SEED_USERS.filter((u) => u.phoneVerified).length;
    const unverifiedCount = SEED_USERS.filter((u) => !u.phoneVerified).length;
    expect(verifiedCount).toBeGreaterThan(0);
    expect(unverifiedCount).toBeGreaterThan(0);
  });
});

describe('Niva MVP tiered safety, attachments & core loop', () => {
  beforeEach(() => {
    globalThis.localStorage = createMemoryStorage();
    resetDemoDb();
  });

  it('blocks under-18 signup without full guardian consent', async () => {
    await expect(
      signupUser({
        role: 'worker',
        name: 'Teen Test',
        email: 'teen@test.com',
        password: 'password123',
        dob: '2013-06-01',
        parentalConsent: {
          approves: true,
          linksContact: false,
          guardianName: 'Parent',
          guardianPhone: '9876543210',
        },
      })
    ).rejects.toThrow(/guardian/i);
  });

  it('enforces 12-14 rules: non-harm only with mandatory guidance; blocks baking/electrical/possibly_harmful', async () => {
    const youngAuth = await loginUser({ email: 'diya@niva.demo', password: 'demo123' });
    const youngProfile = await getUserProfile(youngAuth.uid);
    expect(youngProfile.ageTier).toBe(AGE_TIERS.YOUNG_MINOR);

    const visibleTasks = await getOpenTasks(youngProfile);
    expect(visibleTasks.length).toBeGreaterThan(0);
    expect(visibleTasks.every((t) => t.riskLevel === RISK_LEVELS.NON_HARM)).toBe(true);

    // Cooking/baking task is blocked
    const bakingRestricted = await getTaskById('task_cookie_boxes', youngProfile);
    expect(bakingRestricted.restrictedMinor).toBe(true);

    // Electrical task is blocked
    const electricRestricted = await getTaskById('task_appliance_plugs', youngProfile);
    expect(electricRestricted.restrictedMinor).toBe(true);

    // Possibly harmful outdoor task is blocked for 12-14
    const possiblyRestricted = await getTaskById('task_garden_help', youngProfile);
    expect(possiblyRestricted.restrictedMinor).toBe(true);

    // Applying to non-harm task WITHOUT guidance acknowledgement fails
    const nonHarmTask = await getTaskById('task_math_tutor', youngProfile);
    await expect(
      applyToTask({
        task: nonHarmTask,
        workerProfile: youngProfile,
        message: 'I would love to help teach math.',
        guidanceAcknowledged: false,
      })
    ).rejects.toThrow(/guidance/i);

    // Applying WITH guidance acknowledgement succeeds
    const app = await applyToTask({
      task: nonHarmTask,
      workerProfile: youngProfile,
      message: 'My parent reviewed this and I can join online.',
      guidanceAcknowledged: true,
    });
    expect(app.status).toBe('pending');
  });

  it('enforces 15-17 rules: non-harm open, guidance for possibly_harmful, blocks harmful cooking/baking/electrical', async () => {
    const olderAuth = await loginUser({ email: 'aarav@niva.demo', password: 'demo123' });
    const olderProfile = await getUserProfile(olderAuth.uid);
    expect(olderProfile.ageTier).toBe(AGE_TIERS.OLDER_MINOR);

    const visibleTasks = await getOpenTasks(olderProfile);
    expect(visibleTasks.some((t) => t.riskLevel === RISK_LEVELS.POSSIBLY_HARMFUL)).toBe(
      true
    );
    expect(visibleTasks.some((t) => t.riskLevel === RISK_LEVELS.HARMFUL)).toBe(false);

    // Harmful baking task blocked
    const bakingRestricted = await getTaskById('task_cookie_boxes', olderProfile);
    expect(bakingRestricted.restrictedMinor).toBe(true);

    // Possibly harmful task requires guidance confirmation
    const gardenTask = await getTaskById('task_garden_help', olderProfile);
    expect(gardenTask.restrictedMinor).toBeUndefined();
    await expect(
      applyToTask({
        task: gardenTask,
        workerProfile: olderProfile,
        message: 'Happy to help repot herbs.',
        guidanceAcknowledged: false,
      })
    ).rejects.toThrow(/guidance/i);

    const gardenApp = await applyToTask({
      task: gardenTask,
      workerProfile: olderProfile,
      message: 'Reviewed safety tips with guardian and ready to help.',
      guidanceAcknowledged: true,
    });
    expect(gardenApp.status).toBe('pending');
  });

  it('supports optional attachments from both sides & completes full Poster -> Worker -> Review loop', async () => {
    const posterAuth = await signupUser({
      name: 'Kavita Shop',
      email: 'kavita@test.com',
      password: 'password123',
      dob: '1989-02-15',
    });
    const posterProfile = await markAccountVerified(
      posterAuth.uid,
      'kavita@test.com'
    );
    expect(posterProfile.phoneVerified).toBe(true);

    const posterAttachment = new File(['hello brief'], 'brief.txt', {
      type: 'text/plain',
    });

    const newTask = await createTask(posterProfile, {
      title: 'Paint 5 terracotta pots with botanical patterns',
      description: 'Need 5 small herb pots painted neatly for our bakery shelf.',
      category: 'Painting',
      date: '2026-12-10',
      mode: 'online',
      city: '',
      pay: 500,
      payType: 'fixed',
      hasCookingBakingOrElectrical: false,
      hasPhysicalOrPossiblyHarmful: false,
      attachmentFiles: [posterAttachment],
    });
    expect(newTask.status).toBe('open');
    expect(newTask.riskLevel).toBe(RISK_LEVELS.NON_HARM);
    expect(newTask.attachments.length).toBe(1);
    expect(newTask.attachments[0].name).toBe('brief.txt');

    // Prevent user from applying to their own posted gig
    await expect(
      applyToTask({
        task: newTask,
        workerProfile: posterProfile,
        message: 'Trying to apply to my own gig.',
      })
    ).rejects.toThrow(/posted yourself/i);

    // Same user can also browse and apply to another user's gig
    const otherTask = await getTaskById('task_canva_menu', posterProfile);
    const selfAppliedOther = await applyToTask({
      task: otherTask,
      workerProfile: posterProfile,
      message: 'Kavita applying to Meera gig from the same unified account.',
    });
    expect(selfAppliedOther.status).toBe('pending');

    // Legacy "worker" role user can also post a gig (backwards compatible)
    const w1Auth = await loginUser({ email: 'ananya@niva.demo', password: 'demo123' });
    const w1 = await getUserProfile(w1Auth.uid);
    const legacyWorkerTask = await createTask(w1, {
      title: 'Ananya also posting a tutoring gig',
      description: 'Checking that legacy worker accounts can also post gigs.',
      category: 'Tutoring',
      date: '2026-12-14',
      mode: 'online',
      city: '',
      pay: 300,
      payType: 'fixed',
    });
    expect(legacyWorkerTask.posterId).toBe(w1.uid);

    // Legacy "poster" role user can browse and apply to another user's gig
    const legacyPosterAuth = await loginUser({ email: 'rohan@niva.demo', password: 'demo123' });
    const legacyPoster = await getUserProfile(legacyPosterAuth.uid);
    const legacyPosterApp = await applyToTask({
      task: legacyWorkerTask,
      workerProfile: legacyPoster,
      message: 'Legacy poster applying cleanly to another gig.',
    });
    expect(legacyPosterApp.status).toBe('pending');

    const w2Auth = await loginUser({ email: 'aarav@niva.demo', password: 'demo123' });
    const w2 = await getUserProfile(w2Auth.uid);

    const workerAttachment = new File(['sample'], 'portfolio.txt', {
      type: 'text/plain',
    });

    const app1 = await applyToTask({
      task: newTask,
      workerProfile: w1,
      message: 'Happy to paint these pots cleanly.',
      attachmentFiles: [workerAttachment],
    });
    expect(app1.attachments.length).toBe(1);
    expect(app1.attachments[0].name).toBe('portfolio.txt');

    const app2 = await applyToTask({
      task: newTask,
      workerProfile: w2,
      message: 'I can help with painting layouts.',
    });

    await expect(
      applyToTask({
        task: newTask,
        workerProfile: w1,
        message: 'Applying a second time.',
      })
    ).rejects.toThrow(/already applied/i);

    const withdrawn = await withdrawApplication(app2.id, w2.uid);
    expect(withdrawn.status).toBe('withdrawn');
    await expect(withdrawApplication(app2.id, w2.uid)).rejects.toThrow(/pending/i);

    const posterTasks = await getPosterTasks(posterProfile.uid);
    expect(posterTasks.find((t) => t.id === newTask.id)?.applicantCount).toBe(1);

    const taskApps = await getApplicationsForTask(newTask.id, posterProfile);
    expect(taskApps.some((a) => a.id === app1.id)).toBe(true);

    const assignedTask = await acceptApplicant({
      taskId: newTask.id,
      applicationId: app1.id,
      posterUid: posterProfile.uid,
    });
    expect(assignedTask.status).toBe('assigned');
    expect(assignedTask.acceptedWorkerId).toBe(w1.uid);

    await expect(
      submitReview({
        taskId: newTask.id,
        reviewerProfile: posterProfile,
        rating: 5,
        comment: 'Too early',
      })
    ).rejects.toThrow(/completed/i);

    const completed = await markTaskCompleted(newTask.id, posterProfile.uid);
    expect(completed.status).toBe('completed');

    const paid = await markTaskPaidSimulated(newTask.id, posterProfile.uid);
    expect(paid.paymentStatus).toBe('simulated_paid');

    await submitReview({
      taskId: newTask.id,
      reviewerProfile: posterProfile,
      rating: 5,
      comment: 'Loved the painted pots!',
    });
    await submitReview({
      taskId: newTask.id,
      reviewerProfile: w1,
      rating: 5,
      comment: 'Very clear brief and prompt completion.',
    });

    await expect(
      submitReview({
        taskId: newTask.id,
        reviewerProfile: posterProfile,
        rating: 4,
        comment: 'Duplicate',
      })
    ).rejects.toThrow(/already reviewed/i);

    const posterReviews = await getReviewsForUser(posterProfile.uid);
    expect(posterReviews.length).toBe(1);
    const updatedPoster = await getUserProfile(posterProfile.uid);
    expect(updatedPoster.ratingAvg).toBe(5);
    expect(updatedPoster.ratingCount).toBe(1);

    const w1Apps = await getApplicationsForWorker(w1);
    const matching = w1Apps.find((a) => a.taskId === newTask.id);
    expect(matching.status).toBe('accepted');
    expect(matching.task.paymentStatus).toBe('simulated_paid');
  });

  it('automatically migrates legacy v1 localStorage cache to include all category seed tasks', () => {
    localStorage.clear();
    localStorage.setItem(
      'niva_demo_db_v1',
      JSON.stringify({
        users: {
          user_custom: { uid: 'user_custom', role: 'poster', name: 'Custom', email: 'c@test.com' },
        },
        tasks: {
          task_custom: { id: 'task_custom', title: 'Custom User Gig', category: 'Painting', status: 'open' },
        },
        applications: {},
        reviews: {},
        reports: {},
        credentials: {},
      })
    );

    const db = loadDemoDb();
    expect(db.tasks.task_custom).toBeTruthy();
    for (const cat of CATEGORIES) {
      const count = Object.values(db.tasks).filter(
        (t) => t.category === cat && t.status === 'open'
      ).length;
      expect(count).toBeGreaterThanOrEqual(3);
    }
  });

  it('stores reports and hides blocked users from each other lists', async () => {
    const posterAuth = await loginUser({ email: 'meera@niva.demo', password: 'demo123' });
    const poster = await getUserProfile(posterAuth.uid);
    const workerAuth = await loginUser({ email: 'ananya@niva.demo', password: 'demo123' });
    let worker = await getUserProfile(workerAuth.uid);

    const report = await createReport({
      reporterId: worker.uid,
      reportedUserId: poster.uid,
      taskId: 'task_canva_menu',
      reason: 'Suspicious or unsafe gig',
      details: 'Test report',
    });
    expect(report.status).toBe('new');

    await blockUser(worker.uid, poster.uid);
    worker = await getUserProfile(worker.uid);

    const workerBrowse = await getOpenTasks(worker);
    expect(workerBrowse.some((t) => t.posterId === poster.uid)).toBe(false);

    const applicantsForMeera = await getApplicationsForTask('task_canva_menu', poster);
    expect(applicantsForMeera.some((a) => a.workerId === worker.uid)).toBe(false);
  });

  it('supports Online / Offline / Either workMode, required location validation, legacy gig fallback, and State/City filtering', async () => {
    const authUser = await loginUser({ email: 'meera@niva.demo', password: 'demo123' });
    const poster = await getUserProfile(authUser.uid);

    // Rejects offline / either gig without state, city, or workLocation
    await expect(
      createTask(poster, {
        title: 'Coach Class 8 science revision',
        description: 'Review chapter notes either over video call or at our home study table.',
        category: 'Tutoring',
        date: '2026-12-18',
        workMode: 'either',
        state: '',
        city: '',
        workLocation: '',
        pay: 400,
        payType: 'fixed',
      })
    ).rejects.toThrow(/state/i);

    // Valid Either gig saves workMode='either', legacy mode='offline', and location fields
    const hybridTask = await createTask(poster, {
      title: 'Help organize study notes in Kota',
      description: 'Sort printed mock tests or guide over a call before exams.',
      category: 'Tutoring',
      date: '2026-12-18',
      workMode: 'either',
      state: 'Rajasthan',
      city: 'Kota',
      workLocation: 'Talwandi, near City Mall',
      pay: 450,
      payType: 'fixed',
    });
    expect(hybridTask.workMode).toBe('either');
    expect(hybridTask.mode).toBe('offline');
    expect(hybridTask.state).toBe('Rajasthan');
    expect(hybridTask.city).toBe('Kota');
    expect(hybridTask.workLocation).toBe('Talwandi, near City Mall');

    // Legacy gig lacking workMode/state/workLocation hydrates cleanly
    const { loadDemoDb: loadDb, saveDemoDb: saveDb } = await import(
      '../src/services/demoStore'
    );
    const db = loadDb();
    db.tasks.task_legacy_old = {
      id: 'task_legacy_old',
      posterId: poster.uid,
      posterName: poster.name,
      title: 'Legacy Bengaluru shop flyer help',
      description: 'Old schema task created without workMode or state fields.',
      category: 'Errands',
      date: '2026-12-19',
      mode: 'offline',
      city: 'Bengaluru',
      pay: 300,
      payType: 'fixed',
      riskLevel: RISK_LEVELS.NON_HARM,
      status: 'open',
      createdAt: '2026-11-28T10:00:00.000Z',
    };
    saveDb(db);

    const legacyHydrated = await getTaskById('task_legacy_old', poster);
    expect(legacyHydrated.workMode).toBe('offline');
    expect(legacyHydrated.state).toBe('Karnataka');

    // Either appears in both Online and Offline browse filters
    const onlineResults = await getOpenTasks(poster, { workMode: 'online' });
    expect(onlineResults.some((t) => t.id === hybridTask.id)).toBe(true);

    const offlineKota = await getOpenTasks(poster, {
      workMode: 'offline',
      state: 'Rajasthan',
      city: 'Kota',
    });
    expect(offlineKota.some((t) => t.id === hybridTask.id)).toBe(true);
    expect(offlineKota.every((t) => t.city === 'Kota' && t.state === 'Rajasthan')).toBe(
      true
    );
  });

  it('filters quick chips (Urgent/Today, Under ₹500, ₹500+, No experience needed), sorts (highest pay, closest), and persists saved gigs', async () => {
    const authUser = await loginUser({ email: 'ananya@niva.demo', password: 'demo123' });
    const worker = await getUserProfile(authUser.uid);

    const under500 = await getOpenTasks(worker, { priceBand: 'under_500' });
    expect(under500.length).toBeGreaterThan(0);
    expect(under500.every((t) => Number(t.pay) < 500)).toBe(true);

    const plus500 = await getOpenTasks(worker, { priceBand: '500_plus' });
    expect(plus500.length).toBeGreaterThan(0);
    expect(plus500.every((t) => Number(t.pay) >= 500)).toBe(true);

    const urgent = await getOpenTasks(worker, { urgentToday: true });
    expect(urgent.length).toBeGreaterThanOrEqual(3);

    const noExp = await getOpenTasks(worker, { noExperienceOnly: true });
    expect(noExp.length).toBeGreaterThan(0);
    expect(noExp.every((t) => t.riskLevel === RISK_LEVELS.NON_HARM)).toBe(true);

    const byPay = await getOpenTasks(worker, { sortBy: 'highest_pay' });
    for (let i = 1; i < byPay.length; i += 1) {
      expect(Number(byPay[i - 1].pay)).toBeGreaterThanOrEqual(Number(byPay[i].pay));
    }

    // Ananya's profile city is Bengaluru (Karnataka) -> Closest prioritizes Bengaluru first
    const byClosest = await getOpenTasks(worker, { sortBy: 'closest' });
    expect(byClosest[0].city).toBe('Bengaluru');

    // Saved / bookmarked gig persistence per user
    const firstToggle = await toggleSavedGig(worker.uid, 'task_math_tutor', []);
    expect(firstToggle.isSaved).toBe(true);
    expect(firstToggle.savedIds).toEqual(['task_math_tutor']);
    expect(getCachedSavedGigIds(worker.uid)).toContain('task_math_tutor');

    const savedList = await getTasksByIds(
      [...firstToggle.savedIds, 'task_missing_id'],
      worker
    );
    expect(savedList.map((t) => t.id)).toEqual(['task_math_tutor']);
    expect(savedList[0].posterName).toBeTruthy();

    // Under-15 minor sees restrictedMinor flag on harmful tasks in Saved list
    const aaravSnap = loadDemoDb();
    const youngMinor = aaravSnap.users.user_minor_aarav;
    const harmfulTask = Object.values(aaravSnap.tasks).find(
      (t) => t.riskLevel === RISK_LEVELS.HARMFUL
    );
    if (youngMinor && harmfulTask) {
      const restrictedSaved = await getTasksByIds([harmfulTask.id], youngMinor);
      expect(restrictedSaved[0].restrictedMinor).toBe(true);
    }

    const secondToggle = await toggleSavedGig(
      worker.uid,
      'task_math_tutor',
      firstToggle.savedIds
    );
    expect(secondToggle.isSaved).toBe(false);
    expect(secondToggle.savedIds).toEqual([]);

    // Newly posted gig stores explicit urgent/dueToday/noExperienceNeeded + smart-detects today's date & legacy gigs
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const taggedTask = await createTask(worker, {
      title: 'Sort class notes cleanly',
      description: 'Arrange biology PDF notes into 5 clearly named folders.',
      category: CATEGORIES[0],
      date: todayIso,
      workMode: 'online',
      pay: 350,
      urgent: true,
      noExperienceNeeded: true,
    });
    expect(taggedTask.urgent).toBe(true);
    expect(taggedTask.dueToday).toBe(true);
    expect(taggedTask.noExperienceNeeded).toBe(true);

    const matchedQuick = await getOpenTasks(worker, {
      urgentToday: true,
      priceBand: 'under_500',
      noExperienceOnly: true,
    });
    expect(matchedQuick.some((t) => t.id === taggedTask.id)).toBe(true);

    // Older gig without urgent/dueToday/noExperienceNeeded fields falls back cleanly
    const dbSnap = loadDemoDb();
    dbSnap.tasks.task_legacy_no_flags = {
      id: 'task_legacy_no_flags',
      posterId: 'user_poster_meera',
      posterName: 'Meera Nair',
      posterVerified: true,
      title: 'Organize digital library sheet',
      description: 'Clean up 40 book titles in a simple Google Sheet.',
      category: CATEGORIES[0],
      date: todayIso,
      mode: 'online',
      pay: 300,
      payType: 'fixed',
      riskLevel: RISK_LEVELS.NON_HARM,
      status: 'open',
      createdAt: '2026-11-18T10:00:00.000Z',
    };
    const { saveDemoDb } = await import('../src/services/demoStore');
    saveDemoDb(dbSnap);

    const legacyMatched = await getOpenTasks(worker, {
      urgentToday: true,
      noExperienceOnly: true,
    });
    expect(legacyMatched.some((t) => t.id === 'task_legacy_no_flags')).toBe(true);

    // Supports deadline date string and experience = 'none' | 'optional'
    const expNoneDb = loadDemoDb();
    expNoneDb.tasks.task_exp_optional = {
      id: 'task_exp_optional',
      posterId: 'user_poster_meera',
      posterName: 'Meera Nair',
      posterVerified: true,
      title: 'Assist with event seating chart',
      description: 'Update printed seat numbers before evening check-in.',
      category: CATEGORIES[12],
      deadline: todayIso,
      experience: 'optional',
      mode: 'offline',
      city: 'Bengaluru',
      state: 'Karnataka',
      pay: 500,
      payType: 'fixed',
      riskLevel: RISK_LEVELS.POSSIBLY_HARMFUL,
      status: 'open',
      createdAt: '2026-11-18T10:00:00.000Z',
    };
    saveDemoDb(expNoneDb);

    const matchedDeadlineExp = await getOpenTasks(worker, {
      urgentToday: true,
      priceBand: '500_plus',
      noExperienceOnly: true,
    });
    expect(matchedDeadlineExp.some((t) => t.id === 'task_exp_optional')).toBe(true);
  });

  it('keeps firestore.rules permissive for verified users across users, tasks, and applications', () => {
    const rules = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
    expect(rules).toContain('request.auth.token.email_verified == true');
    expect(rules).toContain('match /users/{userId}');
    expect(rules).toContain('request.auth.uid == userId');
    expect(rules).toContain('match /tasks/{taskId}');
    expect(rules).toContain('allow read: if isVerifiedUser();');
    expect(rules).toContain('request.resource.data.posterId == request.auth.uid');
    expect(rules).toContain('function hasUserDoc()');
    expect(rules).toContain('resource.data.workerId == request.auth.uid');
    expect(rules).toContain('resource.data.posterId == request.auth.uid');
  });
});
