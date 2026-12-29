import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  adminApproveAppeal,
  adminRejectAppeal,
  adminResolveDispute,
  adminRestoreGig,
  fetchAdminDashboardData,
} from '../src/services/adminService';
import {
  getAppealWindowInfo,
  submitAppeal,
  syncExpiredAppealStatus,
} from '../src/services/appealService';
import {
  deleteAccountAndData,
  loginUser,
  signupUser,
} from '../src/services/authService';
import {
  acceptApplicant,
  applyToTask,
  confirmPaymentReceivedByWorker,
  getApplicationsForTask,
  getApplicationsForWorker,
  getCompletedSimilarGigsForWorker,
  markApplicationPaidByPoster,
  markWorkDoneByWorker,
  withdrawApplication,
} from '../src/services/applicationService';
import { hasActiveAlertFilters, saveGigAlert } from '../src/services/alertService';
import {
  markApplicationMessagesSeen,
  sendApplicationMessage,
  subscribeApplicationMessages,
} from '../src/services/chatService';
import { loadDemoDb, resetDemoDb } from '../src/services/demoStore';
import { createDispute, getDisputesForUser } from '../src/services/disputeService';
import { submitFeedback, deleteFeedbackEntry, fetchFeedbackEntries } from '../src/services/feedbackService';
import {
  computeTopTagsFromReviews,
  getReviewsForUser,
  submitReview,
} from '../src/services/reviewService';
import {
  blockUser,
  createReport,
  createUserReport,
} from '../src/services/safetyService';
import {
  createTask,
  getCompletedGigsByWorker,
  getOpenTasks,
  getPosterTasks,
  getTaskById,
  getTasksByIds,
  markTaskCompleted,
  markTaskPaidSimulated,
  toggleTaskPauseStatus,
  updateTask,
} from '../src/services/taskService';
import {
  addPortfolioSample,
  getCachedSavedGigIds,
  getPrivateUpiId,
  getUserProfile,
  markAccountVerified,
  removePortfolioSample,
  savePrivateUpiId,
  toggleSavedGig,
  toggleSavedWorker,
  updateUserProfile,
  getBlockedUidList,
  getNotificationPrefs,
  DEFAULT_NOTIFICATION_PREFS,
  DEFAULT_PROFILE_PRIVACY,
  exportUserData,
  getProfileAvailability,
  getProfilePrivacy,
} from '../src/services/userService';
import {
  createNotification,
  isNotificationTypeEnabled,
  markAllNotificationsRead,
  markChatNotificationsRead,
  markNotificationRead,
  NOTIFICATION_TYPES,
  subscribeNotifications,
} from '../src/services/notificationService';
import {
  INDIA_STATES_CITIES,
  STATES,
  getCitiesForState,
} from '../src/data/locations';
import { AGE_TIERS, CATEGORIES, MAX_SKILLS, RISK_LEVELS, STARTER_SKILLS } from '../src/utils/constants';
import { SEED_TASKS, SEED_USERS } from '../src/utils/seedData';
import {
  formatGigShareMessage,
  getWhatsAppShareUrl,
  shareGigLink,
} from '../src/utils/share';
import {
  buildUpiDeepLink,
  calculateAge,
  getAgeTierFromDob,
  getDueDateStatus,
  isMinorFromDob,
  isTaskExpired,
  validateAttachmentFile,
  validateDob,
  validateGuardianConsent,
  validateTaskForm,
  validateUpiId,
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
      date: '2027-01-03',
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
      date: '2027-01-04',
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
        date: '2027-01-03',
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
      date: '2027-01-03',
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
      date: '2027-01-04',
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

    // Multi-category, multi-date, weekend-only, minPay tiers, urgency vs flexible, and experience filters
    const sundayGig = await createTask(worker, {
      title: 'Weekend portrait photography meetup',
      description: 'Shoot casual portrait photos at Cubbon Park on Sunday.',
      category: 'Design',
      date: '2027-01-03', // Sunday
      workMode: 'offline',
      state: 'Karnataka',
      city: 'Bengaluru',
      workLocation: 'Cubbon Park Gate',
      pay: 2000,
      experienceRequired: true,
    });
    const mondayGig = await createTask(worker, {
      title: 'Weekday math worksheet review',
      description: 'Check 15 geometry solutions cleanly from home.',
      category: 'Tutoring',
      date: '2027-01-04', // Monday
      workMode: 'online',
      pay: 1000,
      experience: 0,
      flexible: true,
    });

    const multiCat = await getOpenTasks(worker, {
      selectedCategories: ['Design', 'Tutoring'],
    });
    expect(multiCat.some((t) => t.id === sundayGig.id)).toBe(true);
    expect(multiCat.some((t) => t.id === mondayGig.id)).toBe(true);

    const multiDates = await getOpenTasks(worker, {
      selectedDates: ['2027-01-03', '2027-01-04'],
    });
    expect(multiDates.some((t) => t.id === sundayGig.id)).toBe(true);
    expect(multiDates.some((t) => t.id === mondayGig.id)).toBe(true);

    const weekendTasks = await getOpenTasks(worker, { weekendOnly: true });
    expect(weekendTasks.some((t) => t.id === sundayGig.id)).toBe(true);
    expect(weekendTasks.some((t) => t.id === mondayGig.id)).toBe(false);

    const pay2000Plus = await getOpenTasks(worker, { minPay: 2000 });
    expect(pay2000Plus.every((t) => Number(t.pay) >= 2000)).toBe(true);
    expect(pay2000Plus.some((t) => t.id === sundayGig.id)).toBe(true);
    expect(pay2000Plus.some((t) => t.id === mondayGig.id)).toBe(false);

    const urgentOnly = await getOpenTasks(worker, { urgency: 'urgent' });
    expect(urgentOnly.some((t) => t.id === taggedTask.id)).toBe(true);
    expect(urgentOnly.some((t) => t.id === mondayGig.id)).toBe(false);

    const flexibleOnly = await getOpenTasks(worker, { urgency: 'flexible' });
    expect(flexibleOnly.some((t) => t.id === mondayGig.id)).toBe(true);

    const zeroExpOnly = await getOpenTasks(worker, { experienceFilter: 'none' });
    expect(zeroExpOnly.some((t) => t.id === mondayGig.id)).toBe(true);
    expect(zeroExpOnly.some((t) => t.id === sundayGig.id)).toBe(false);

    const expRequiredOnly = await getOpenTasks(worker, {
      experienceFilter: 'required',
    });
    expect(expRequiredOnly.some((t) => t.id === sundayGig.id)).toBe(true);
    expect(expRequiredOnly.some((t) => t.id === mondayGig.id)).toBe(false);
  });

  it('enforces exactAddress privacy, records step timestamps, tags reviews, stores blockedUsers, and attaches single similar gig reference', async () => {
    const posterAuth = await loginUser({ email: 'meera@niva.demo', password: 'demo123' });
    const poster = await getUserProfile(posterAuth.uid);
    const workerAuth = await loginUser({ email: 'ananya@niva.demo', password: 'demo123' });
    const worker = await getUserProfile(workerAuth.uid);

    const created = await createTask(poster, {
      title: 'Private address organizer task',
      description: 'Sort community book cartons at our apartment library room.',
      category: 'Other',
      date: '2027-01-06',
      workMode: 'offline',
      state: 'Karnataka',
      city: 'Bengaluru',
      workLocation: 'Indiranagar 12th Main',
      exactAddress: 'Tower C, Flat 904, Banyan Grove',
      pay: 650,
    });

    // Browse & other workers must never receive private exactAddress before acceptance
    const listed = await getOpenTasks(worker);
    const openMatch = listed.find((t) => t.id === created.id);
    expect(openMatch.exactAddress).toBe('');

    const preAcceptDetail = await getTaskById(created.id, worker);
    expect(preAcceptDetail.exactAddress).toBe('');
    const posterDetail = await getTaskById(created.id, poster);
    expect(posterDetail.exactAddress).toBe('Tower C, Flat 904, Banyan Grove');

    // Completed similar gig lookup finds Ananya's completed 'Other' gig
    const similar = await getCompletedSimilarGigsForWorker(worker, created);
    expect(similar.some((s) => s.taskId === 'task_poster_proofread')).toBe(true);
    const selectedRef = similar.find((s) => s.taskId === 'task_poster_proofread');

    const app = await applyToTask({
      task: created,
      workerProfile: worker,
      message: 'Happy to help organize cartons carefully!',
      referenceGig: selectedRef,
    });
    expect(app.appliedAt).toBeTruthy();
    expect(app.referenceGig.taskId).toBe('task_poster_proofread');

    const acceptedTask = await acceptApplicant({
      taskId: created.id,
      applicationId: app.id,
      posterUid: poster.uid,
    });
    expect(acceptedTask.acceptedAt).toBeTruthy();

    // Accepted worker can now see exactAddress
    const postAcceptDetail = await getTaskById(created.id, worker);
    expect(postAcceptDetail.exactAddress).toBe('Tower C, Flat 904, Banyan Grove');

    const completedTask = await markTaskCompleted(created.id, poster.uid);
    expect(completedTask.completedAt).toBeTruthy();

    const posterRev = await submitReview({
      taskId: created.id,
      reviewerProfile: poster,
      rating: 5,
      tags: ['On time', 'Polite'],
    });
    expect(posterRev.role).toBe('poster');
    expect(posterRev.tags).toEqual(['On time', 'Polite']);

    const reviews = await getReviewsForUser(worker.uid);
    const top = computeTopTagsFromReviews(reviews);
    expect(top).toContain('On time');

    // Blocking populates users/{uid}.blockedUsers and hides their tasks
    const updatedBlocker = await blockUser(worker.uid, poster.uid);
    expect(updatedBlocker.blockedUsers).toContain(poster.uid);
  });

  it('tracks pendingApplicantCount, updates gig fields, and toggles paused/reopened visibility between Browse and My Posted Gigs', async () => {
    const posterAuth = await loginUser({ email: 'meera@niva.demo', password: 'demo123' });
    const poster = await getUserProfile(posterAuth.uid);
    const workerAuth = await loginUser({ email: 'ananya@niva.demo', password: 'demo123' });
    const worker = await getUserProfile(workerAuth.uid);

    // Seed task_canva_menu has 3 pending applicants
    const initialPosterTasks = await getPosterTasks(poster.uid);
    const canvaTask = initialPosterTasks.find((t) => t.id === 'task_canva_menu');
    expect(canvaTask.pendingApplicantCount).toBe(3);

    // Edit existing gig details including private exactAddress
    const edited = await updateTask(poster, 'task_canva_menu', {
      title: 'Design 4 warm-toned Canva bakery menu cards',
      description: 'Updated brief with 4 A5 printable cards for our weekend stall.',
      category: 'Design',
      date: '2027-01-06',
      workMode: 'offline',
      state: 'Karnataka',
      city: 'Bengaluru',
      workLocation: 'Indiranagar 100ft Rd',
      exactAddress: 'Bakery Backdoor, Lane 4',
      pay: 850,
    });
    expect(edited.title).toBe('Design 4 warm-toned Canva bakery menu cards');
    expect(edited.pay).toBe(850);
    const posterEditedView = await getTaskById('task_canva_menu', poster);
    expect(posterEditedView.exactAddress).toBe('Bakery Backdoor, Lane 4');

    // Pause -> hidden from public Browse, kept in My Posted Gigs, kept in existing worker's Applied list
    const paused = await toggleTaskPauseStatus('task_canva_menu', poster.uid);
    expect(paused.status).toBe('paused');

    const browseWhilePaused = await getOpenTasks(worker);
    expect(browseWhilePaused.some((t) => t.id === 'task_canva_menu')).toBe(false);

    const posterAfterPause = await getPosterTasks(poster.uid);
    expect(posterAfterPause.some((t) => t.id === 'task_canva_menu' && t.status === 'paused')).toBe(
      true
    );

    const workerAppsWhilePaused = await getApplicationsForWorker(worker);
    expect(workerAppsWhilePaused.some((a) => a.taskId === 'task_canva_menu')).toBe(true);

    // Reopen -> returns to Open and public Browse feed
    const reopened = await toggleTaskPauseStatus('task_canva_menu', poster.uid);
    expect(reopened.status).toBe('open');
    const browseAfterReopen = await getOpenTasks(worker);
    expect(browseAfterReopen.some((t) => t.id === 'task_canva_menu')).toBe(true);
  });

  it('triggers strictly the 4 notification events (new_applicant, application_accepted, gig_completed, new_review) and marks read cleanly', async () => {
    const posterAuth = await loginUser({ email: 'meera@niva.demo', password: 'demo123' });
    const poster = await getUserProfile(posterAuth.uid);
    const workerAuth = await loginUser({ email: 'ananya@niva.demo', password: 'demo123' });
    const worker = await getUserProfile(workerAuth.uid);

    const posterFeed = [];
    const workerFeed = [];
    const unsubPoster = subscribeNotifications(poster.uid, (list) => {
      posterFeed.splice(0, posterFeed.length, ...list);
    });
    const unsubWorker = subscribeNotifications(worker.uid, (list) => {
      workerFeed.splice(0, workerFeed.length, ...list);
    });

    // Create/Edit/Pause must NOT create notifications
    const task = await createTask(poster, {
      title: 'Arrange community art supplies',
      description: 'Group markers and sketch pads cleanly by color.',
      category: 'Design',
      date: '2027-01-06',
      workMode: 'online',
      pay: 450,
    });
    await updateTask(poster, task.id, {
      title: 'Arrange community art supplies',
      description: 'Group markers and sketch pads cleanly by color and box.',
      category: 'Design',
      date: '2027-01-06',
      workMode: 'online',
      pay: 500,
    });
    await toggleTaskPauseStatus(task.id, poster.uid);
    await toggleTaskPauseStatus(task.id, poster.uid);
    expect(posterFeed.length).toBe(0);
    expect(workerFeed.length).toBe(0);

    // 1. new_applicant -> notifies poster
    const app = await applyToTask({
      task,
      workerProfile: worker,
      message: 'Happy to organize the art supplies today!',
    });
    expect(posterFeed.length).toBe(1);
    expect(posterFeed[0].type).toBe(NOTIFICATION_TYPES.NEW_APPLICANT);
    expect(posterFeed[0].message).toContain('Arrange community art supplies');
    expect(posterFeed[0].read).toBe(false);

    await markNotificationRead(posterFeed[0].id, poster.uid);
    expect(posterFeed[0].read).toBe(true);

    // 2. application_accepted -> notifies accepted applicant
    await acceptApplicant({
      taskId: task.id,
      applicationId: app.id,
      posterUid: poster.uid,
    });
    expect(workerFeed[0].type).toBe(NOTIFICATION_TYPES.APPLICATION_ACCEPTED);
    expect(workerFeed[0].message).toContain('Tap to view exact address');

    // 3. gig_completed -> notifies accepted worker
    await markTaskCompleted(task.id, poster.uid);
    expect(workerFeed[0].type).toBe(NOTIFICATION_TYPES.GIG_COMPLETED);
    expect(workerFeed[0].message).toContain('Leave a quick review!');
    expect(workerFeed.length).toBe(2);

    // Mark all worker notifications as read
    await markAllNotificationsRead(worker.uid, workerFeed);
    expect(workerFeed.every((n) => n.read === true)).toBe(true);

    // 4. new_review -> notifies reviewee
    await submitReview({
      taskId: task.id,
      reviewerProfile: poster,
      rating: 5,
      tags: ['On time'],
    });
    expect(workerFeed[0].type).toBe(NOTIFICATION_TYPES.NEW_REVIEW);
    expect(workerFeed[0].message).toContain('5-star review');

    unsubPoster();
    unsubWorker();
  });

  it('keeps UPI ID private until accepted, supports UPI deep link, worker done flag, and two-way payment confirmation', async () => {
    expect(validateUpiId('bad-upi')).toBeTruthy();
    expect(validateUpiId('ananya@okaxis')).toBe('');

    const posterAuth = await loginUser({ email: 'meera@niva.demo', password: 'demo123' });
    const poster = await getUserProfile(posterAuth.uid);
    const workerAuth = await loginUser({ email: 'ananya@niva.demo', password: 'demo123' });
    const worker = await getUserProfile(workerAuth.uid);

    // Save private UPI ID on worker's account (not leaked on public profile doc)
    await savePrivateUpiId(worker.uid, 'ananya@okaxis');
    expect(await getPrivateUpiId(worker.uid)).toBe('ananya@okaxis');
    const publicWorkerDoc = await getUserProfile(worker.uid);
    expect(publicWorkerDoc.upiId).toBeUndefined();

    const task = await createTask(poster, {
      title: 'Format inventory pricing sheet',
      description: 'Clean up 80 item SKUs and format prices clearly.',
      category: 'Data Entry',
      date: '2027-01-06',
      workMode: 'online',
      pay: 550,
      paymentMode: 'advance_50',
    });
    expect(task.paymentMode).toBe('advance_50');

    const customAdvanceTask = await createTask(poster, {
      title: 'Format secondary spreadsheet',
      description: 'Verify custom UPI advance percentage storage cleanly.',
      category: 'Data Entry',
      date: '2027-01-06',
      workMode: 'online',
      pay: 1000,
      paymentMode: 'upi',
      offerAdvance: true,
      advancePercent: 30,
    });
    expect(customAdvanceTask.paymentMode).toBe('upi');
    expect(customAdvanceTask.advancePercent).toBe(30);

    const app = await applyToTask({
      task,
      workerProfile: worker,
      message: 'Happy to format the inventory sheet carefully!',
    });
    expect(app.paymentStatus).toBe('unpaid');
    expect(app.workerMarkedDone).toBe(false);

    // Before accepting: poster cannot see worker's private UPI ID
    const pendingApps = await getApplicationsForTask(task.id, poster);
    expect(pendingApps[0].workerUpiId).toBe('');

    // After accepting: poster sees workerUpiId + deep link
    await acceptApplicant({
      taskId: task.id,
      applicationId: app.id,
      posterUid: poster.uid,
    });
    const acceptedApps = await getApplicationsForTask(task.id, poster);
    expect(acceptedApps[0].workerUpiId).toBe('ananya@okaxis');
    expect(
      buildUpiDeepLink({
        upiId: acceptedApps[0].workerUpiId,
        workerName: acceptedApps[0].workerName,
        amount: task.pay,
        gigTitle: task.title,
      })
    ).toContain('upi://pay?pa=ananya@okaxis&pn=Ananya%20Verma&am=550&cu=INR');

    // Worker marks work completed -> poster notifies -> poster marks paid -> worker confirms receipt
    const markedDone = await markWorkDoneByWorker({
      applicationId: app.id,
      workerProfile: worker,
    });
    expect(markedDone.workerMarkedDone).toBe(true);

    // Cannot confirm payment received before poster marks paid
    await expect(
      confirmPaymentReceivedByWorker({
        applicationId: app.id,
        workerUid: worker.uid,
      })
    ).rejects.toThrow(/not marked/i);

    const paidByPoster = await markApplicationPaidByPoster({
      applicationId: app.id,
      posterUid: poster.uid,
    });
    expect(paidByPoster.paymentStatus).toBe('paid_by_poster');

    const confirmed = await confirmPaymentReceivedByWorker({
      applicationId: app.id,
      workerUid: worker.uid,
    });
    expect(confirmed.paymentStatus).toBe('confirmed_received');
  });

  it('keeps firestore.rules permissive for verified users and enforces private subcollection, UPI, & notification security', () => {
    const rules = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
    expect(rules).toContain('request.auth.token.email_verified == true');
    expect(rules).toContain('match /users/{userId}');
    expect(rules).toContain("!('upiId' in request.resource.data)");
    expect(rules).toContain('allow read: if isVerifiedUser() && request.auth.uid == userId;');
    expect(rules).toContain('allow create, update: if isSignedIn()');
    expect(rules).toContain('request.resource.data.upiId is string');
    expect(rules).toContain('request.auth.uid == userId');
    expect(rules).toContain('match /tasks/{taskId}');
    expect(rules).toContain("!('exactAddress' in request.resource.data)");
    expect(rules).toContain('match /private/{docId}');
    expect(rules).toContain('getTask(taskId).acceptedWorkerId == request.auth.uid');
    expect(rules).toContain('getApplication(appId).status == \'accepted\'');
    expect(rules).toContain("!('workerUpiId' in request.resource.data)");
    expect(rules).toContain('match /notifications/{notificationId}');
    expect(rules).toContain('resource.data.userId == request.auth.uid');
    expect(rules).toContain("affectedKeys().hasOnly(['read'])");
    expect(rules).toContain('allow read: if isVerifiedUser();');
    expect(rules).toContain('request.resource.data.posterId == request.auth.uid');
    expect(rules).toContain('function hasUserDoc()');
    expect(rules).toContain('resource.data.workerId == request.auth.uid');
    expect(rules).toContain('resource.data.posterId == request.auth.uid');
  });

  it('supports work-from-home physical pickup/delivery gigs, private address gating, and Pickup / Delivery filtering', async () => {
    const posterAuth = await loginUser({ email: 'meera@niva.demo', password: 'demo123' });
    const poster = await getUserProfile(posterAuth.uid);
    const workerAuth = await loginUser({ email: 'ananya@niva.demo', password: 'demo123' });
    const worker = await getUserProfile(workerAuth.uid);

    const invalidCheck = validateTaskForm({
      title: 'Paint canvas sign at home',
      description: 'Create an A2 hand-painted canvas welcome sign from home.',
      category: 'Design',
      date: '2027-01-06',
      workMode: 'online',
      hasPhysicalHandoff: true,
      handoffType: 'deliver',
      state: '',
      city: '',
      workLocation: '',
      pay: 600,
    });
    expect(invalidCheck.valid).toBe(false);
    expect(invalidCheck.errors.state).toBeTruthy();
    expect(invalidCheck.errors.city).toBeTruthy();
    expect(invalidCheck.errors.workLocation).toBeTruthy();

    const handoffTask = await createTask(poster, {
      title: 'Make origami gift boxes from home',
      description: 'Fold 25 pastel gift boxes at home and hand off locally.',
      category: 'Crafts',
      date: '2027-01-06',
      workMode: 'online',
      hasPhysicalHandoff: true,
      handoffType: 'deliver',
      state: 'Rajasthan',
      city: 'Kota',
      workLocation: 'Talwandi',
      exactAddress: 'Plot 19, Vigyan Nagar',
      pay: 650,
    });

    expect(handoffTask.workMode).toBe('online');
    expect(handoffTask.hasPhysicalHandoff).toBe(true);
    expect(handoffTask.handoffType).toBe('deliver');
    expect(handoffTask.city).toBe('Kota');

    // Matches both Online only + Pickup / Delivery filter and State/City filter
    const onlineHandoffMatches = await getOpenTasks(worker, {
      onlineOnly: true,
      pickupDeliveryOnly: true,
    });
    expect(onlineHandoffMatches.some((t) => t.id === handoffTask.id)).toBe(true);
    expect(onlineHandoffMatches.every((t) => t.hasPhysicalHandoff)).toBe(true);

    const cityHandoffMatches = await getOpenTasks(worker, {
      workMode: 'all',
      state: 'Rajasthan',
      city: 'Kota',
      pickupDeliveryOnly: true,
    });
    expect(cityHandoffMatches.some((t) => t.id === handoffTask.id)).toBe(true);

    // Exact address stays private from worker before acceptance
    const beforeAccept = await getTaskById(handoffTask.id, worker);
    expect(beforeAccept.workLocation).toBe('Talwandi');
    expect(beforeAccept.exactAddress).toBe('');

    const app = await applyToTask({
      task: beforeAccept,
      workerProfile: worker,
      message: 'I can craft all 25 gift boxes neatly and deliver in Talwandi.',
    });
    let workerApps = await getApplicationsForWorker(worker);
    let currentApp = workerApps.find((a) => a.id === app.id);
    expect(currentApp.task.exactAddress).toBe('');

    await acceptApplicant({
      taskId: handoffTask.id,
      applicationId: app.id,
      posterUid: poster.uid,
    });

    const afterAccept = await getTaskById(handoffTask.id, worker);
    expect(afterAccept.exactAddress).toBe('Plot 19, Vigyan Nagar');
    workerApps = await getApplicationsForWorker(worker);
    currentApp = workerApps.find((a) => a.id === app.id);
    expect(currentApp.task.exactAddress).toBe('Plot 19, Vigyan Nagar');

    // Editing handoff off while staying online clears location fields cleanly
    const plainOnlineTask = await createTask(poster, {
      title: 'Type chemistry notes from home',
      description: 'Digitize 12 handwritten chemistry pages neatly.',
      category: 'Tutoring',
      date: '2027-01-06',
      workMode: 'online',
      hasPhysicalHandoff: true,
      handoffType: 'pickup',
      state: 'Rajasthan',
      city: 'Kota',
      workLocation: 'Talwandi',
      exactAddress: 'Sector 2',
      pay: 400,
    });
    const updatedPlain = await updateTask(poster, plainOnlineTask.id, {
      ...plainOnlineTask,
      hasPhysicalHandoff: false,
    });
    expect(updatedPlain.hasPhysicalHandoff).toBe(false);
    expect(updatedPlain.handoffType).toBe('');
    expect(updatedPlain.city).toBe('');
    expect(updatedPlain.exactAddress).toBe('');
  });

  it('unlocks 1-to-1 Gig Chat only on accepted/completed applications, streams ordered messages, and enforces firestore.rules boundaries', async () => {
    const posterAuth = await loginUser({ email: 'meera@niva.demo', password: 'demo123' });
    const poster = await getUserProfile(posterAuth.uid);
    const workerAuth = await loginUser({ email: 'ananya@niva.demo', password: 'demo123' });
    const worker = await getUserProfile(workerAuth.uid);
    const outsider = SEED_USERS.find(
      (u) => u.uid !== poster.uid && u.uid !== worker.uid
    );

    const task = await createTask(poster, {
      title: 'Sketch illustrated recipe cards',
      description: 'Create 8 clean illustrated recipe cards in A5 size.',
      category: 'Design',
      date: '2027-01-06',
      workMode: 'online',
      pay: 800,
    });

    const app = await applyToTask({
      task,
      workerProfile: worker,
      message: 'Happy to sketch clean cards with ingredient callouts!',
    });

    // Pending application: chat is locked
    let streamed = [];
    const unsub = subscribeApplicationMessages(app.id, (list) => {
      streamed = list;
    });
    expect(streamed).toEqual([]);
    await expect(
      sendApplicationMessage({
        applicationId: app.id,
        senderUid: poster.uid,
        text: 'Hello before accept',
      })
    ).rejects.toThrow(/accepted/i);

    // Accept applicant -> chat unlocks for poster & accepted worker only
    await acceptApplicant({
      taskId: task.id,
      applicationId: app.id,
      posterUid: poster.uid,
    });

    await expect(
      sendApplicationMessage({
        applicationId: app.id,
        senderUid: worker.uid,
        text: '   ',
      })
    ).rejects.toThrow(/type a message/i);

    await expect(
      sendApplicationMessage({
        applicationId: app.id,
        senderUid: worker.uid,
        text: 'x'.repeat(1001),
      })
    ).rejects.toThrow(/1000/i);

    await expect(
      sendApplicationMessage({
        applicationId: app.id,
        senderUid: outsider.uid,
        text: 'Can I read or join?',
      })
    ).rejects.toThrow(/poster and accepted worker/i);

    await sendApplicationMessage({
      applicationId: app.id,
      senderUid: poster.uid,
      text: '  Hi Ananya! Can we start with 2 sample cards?  ',
    });
    await sendApplicationMessage({
      applicationId: app.id,
      senderUid: worker.uid,
      text: 'Yes, sharing the first drafts by 6 PM today.',
    });

    expect(streamed.length).toBe(2);
    expect(streamed[0].senderId).toBe(poster.uid);
    expect(streamed[0].text).toBe('Hi Ananya! Can we start with 2 sample cards?');
    expect(streamed[1].senderId).toBe(worker.uid);
    expect(streamed[1].text).toBe('Yes, sharing the first drafts by 6 PM today.');

    // Completed gigs also keep chat accessible
    await markTaskCompleted(task.id, poster.uid);
    await sendApplicationMessage({
      applicationId: app.id,
      senderUid: poster.uid,
      text: 'Thanks again for the crisp illustrations!',
    });
    expect(streamed.length).toBe(3);

    unsub();

    // Check firestore.rules protections for applications/{appId}/messages/{messageId}
    const rules = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
    expect(rules).toContain('match /messages/{messageId}');
    expect(rules).toContain("getApplication(appId).status in ['accepted', 'completed']");
    expect(rules).toContain('getApplication(appId).posterId == request.auth.uid');
    expect(rules).toContain('request.resource.data.senderId == request.auth.uid');
    expect(rules).toContain('request.resource.data.text.size() <= 1000');
    expect(rules).toContain('request.resource.data.imageUrl is string');
    expect(rules).toContain('allow update, delete: if false;');
    expect(rules).toContain("'new_message'");
    expect(rules).toContain('request.resource.data.applicationId is string');
  });

  it('supports image-only & captioned chat messages, creates new_message notifications, and marks chat notifications read', async () => {
    const posterAuth = await loginUser({ email: 'meera@niva.demo', password: 'demo123' });
    const poster = await getUserProfile(posterAuth.uid);
    const workerAuth = await loginUser({ email: 'ananya@niva.demo', password: 'demo123' });
    const worker = await getUserProfile(workerAuth.uid);

    const task = await createTask(poster, {
      title: 'Design neighborhood flyer',
      description: 'Create a 1-page printable flyer with event timings.',
      category: 'Design',
      date: '2027-01-06',
      workMode: 'online',
      pay: 600,
    });
    const app = await applyToTask({
      task,
      workerProfile: worker,
      message: 'Would love to design this neighborhood flyer.',
    });
    await acceptApplicant({
      taskId: task.id,
      applicationId: app.id,
      posterUid: poster.uid,
    });

    const workerNotifs = [];
    const posterNotifs = [];
    const unsubW = subscribeNotifications(worker.uid, (list) => {
      workerNotifs.splice(0, workerNotifs.length, ...list);
    });
    const unsubP = subscribeNotifications(poster.uid, (list) => {
      posterNotifs.splice(0, posterNotifs.length, ...list);
    });

    // Reject non-image file
    const badFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    await expect(
      sendApplicationMessage({
        applicationId: app.id,
        senderUid: poster.uid,
        imageFile: badFile,
      })
    ).rejects.toThrow(/image file/i);

    // Send image-only message -> creates new_message notification with "Sent an image"
    const imgFile = new File(['fake-png-bytes'], 'sample.png', {
      type: 'image/png',
    });
    const imgMsg = await sendApplicationMessage({
      applicationId: app.id,
      senderUid: poster.uid,
      imageFile: imgFile,
      taskTitle: task.title,
      gigId: task.id,
    });
    expect(imgMsg.text).toBe('');
    expect(imgMsg.imageUrl).toContain('data:image/png;base64');

    const imgNotif = workerNotifs.find(
      (n) => n.type === NOTIFICATION_TYPES.NEW_MESSAGE && n.applicationId === app.id
    );
    expect(imgNotif).toBeTruthy();
    expect(imgNotif.title).toBe('New message on Design neighborhood flyer');
    expect(imgNotif.message).toBe('Sent an image');
    expect(imgNotif.read).toBe(false);

    // Opening chat marks unread chat notifications for that applicationId read
    await markChatNotificationsRead(worker.uid, app.id, workerNotifs);
    const updatedNotif = workerNotifs.find((n) => n.id === imgNotif.id);
    expect(updatedNotif.read).toBe(true);

    // Captioned image message from worker notifies poster with text preview
    const captionedMsg = await sendApplicationMessage({
      applicationId: app.id,
      senderUid: worker.uid,
      text: 'Here is draft v1!',
      imageFile: imgFile,
      taskTitle: task.title,
      gigId: task.id,
    });
    expect(captionedMsg.imageUrl).toContain('data:image/png;base64');
    const posterChatNotif = posterNotifs.find(
      (n) => n.type === NOTIFICATION_TYPES.NEW_MESSAGE && n.applicationId === app.id
    );
    expect(posterChatNotif.message).toBe('Here is draft v1!');

    unsubW();
    unsubP();
  });

  it('supports two-way disputes, increments reliability counts, and enforces dispute/stat rules in firestore.rules', async () => {
    const posterAuth = await loginUser({ email: 'meera@niva.demo', password: 'demo123' });
    const poster = await getUserProfile(posterAuth.uid);
    const workerAuth = await loginUser({ email: 'ananya@niva.demo', password: 'demo123' });
    const worker = await getUserProfile(workerAuth.uid);

    const beforePosterPaid = Number(poster.paidGigsCount || 0);
    const beforeWorkerCompleted = Number(worker.completedGigsCount || 0);

    // Open tasks & task detail hydrate posterPaidGigs reliability stats
    const open = await getOpenTasks(worker);
    const meeraTask = open.find((t) => t.posterId === poster.uid);
    expect(meeraTask.posterPaidGigs).toBe(beforePosterPaid);

    const task = await createTask(poster, {
      title: 'Print-ready festival menu PDF',
      description: 'Prepare 2-page PDF menu with clear pricing columns.',
      category: 'Design',
      date: '2027-01-06',
      workMode: 'online',
      pay: 700,
      paymentMode: 'advance_50',
    });
    const app = await applyToTask({
      task,
      workerProfile: worker,
      message: 'Happy to prepare the print-ready festival menu.',
    });

    // Pending app cannot file a dispute
    await expect(
      createDispute({
        applicationId: app.id,
        gigId: task.id,
        reportedByUid: worker.uid,
        reportedAgainstUid: poster.uid,
        role: 'worker',
        reason: "Poster didn't pay",
      })
    ).rejects.toThrow(/accepted or completed/i);

    await acceptApplicant({
      taskId: task.id,
      applicationId: app.id,
      posterUid: poster.uid,
    });

    // Applicants view includes workerCompletedGigs
    const appsForPosterBefore = await getApplicationsForTask(task.id, poster);
    expect(appsForPosterBefore[0].workerCompletedGigs).toBe(beforeWorkerCompleted);

    // Worker submits dispute with screenshot -> visible to BOTH sides
    const proofFile = new File(['proof-img'], 'upi-chat-proof.png', {
      type: 'image/png',
    });
    const workerDispute = await createDispute({
      applicationId: app.id,
      gigId: task.id,
      reportedByUid: worker.uid,
      reportedAgainstUid: poster.uid,
      role: 'worker',
      reason: "Poster didn't pay",
      note: 'Completed first draft and sent on chat.',
      screenshotFile: proofFile,
    });
    expect(workerDispute.status).toBe('open');
    expect(workerDispute.screenshotUrl).toContain('data:image/png;base64');

    const posterDisputes = await getDisputesForUser(poster.uid);
    expect(posterDisputes.some((d) => d.id === workerDispute.id)).toBe(true);

    const posterAppsAfterDispute = await getApplicationsForTask(task.id, poster);
    expect(posterAppsAfterDispute[0].hasDispute).toBe(true);

    const workerAppsAfterDispute = await getApplicationsForWorker(worker);
    const currentWorkerApp = workerAppsAfterDispute.find((a) => a.id === app.id);
    expect(currentWorkerApp.hasDispute).toBe(true);

    // Poster can also log a dispute from poster side
    const posterDispute = await createDispute({
      applicationId: app.id,
      gigId: task.id,
      reportedByUid: poster.uid,
      reportedAgainstUid: worker.uid,
      role: 'poster',
      reason: 'Work incomplete / not as agreed',
      note: 'Missing second page.',
    });
    expect(posterDispute.role).toBe('poster');

    // Completing & confirming payment increments reliability counts
    await markApplicationPaidByPoster({
      applicationId: app.id,
      posterUid: poster.uid,
    });
    await confirmPaymentReceivedByWorker({
      applicationId: app.id,
      workerUid: worker.uid,
    });
    await markTaskCompleted(task.id, poster.uid);

    const updatedPoster = await getUserProfile(poster.uid);
    const updatedWorker = await getUserProfile(worker.uid);
    expect(updatedPoster.paidGigsCount).toBe(beforePosterPaid + 1);
    expect(updatedWorker.completedGigsCount).toBe(beforeWorkerCompleted + 1);

    const rules = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
    expect(rules).toContain('match /disputes/{disputeId}');
    expect(rules).toContain('resource.data.reportedByUid == request.auth.uid');
    expect(rules).toContain('resource.data.reportedAgainstUid == request.auth.uid');
    expect(rules).toContain("request.resource.data.role in ['worker', 'poster']");
    expect(rules).toContain('completedGigsCount');
    expect(rules).toContain('paidGigsCount');
  });

  it('supports Portfolio samples + Niva completed gigs, WhatsApp share links, savedWorkers direct invite, dueDate nudges, and auto-expiring open gigs', async () => {
    const posterAuth = await loginUser({ email: 'meera@niva.demo', password: 'demo123' });
    const poster = await getUserProfile(posterAuth.uid);
    const workerAuth = await loginUser({ email: 'ananya@niva.demo', password: 'demo123' });
    const worker = await getUserProfile(workerAuth.uid);

    // 1. Portfolio samples (max 5) + Niva-completed gigs
    const imgFile = new File(['sample'], 'work.png', { type: 'image/png' });
    let items = [];
    for (let i = 1; i <= 5; i += 1) {
      items = await addPortfolioSample(
        worker.uid,
        {
          title: `Sample ${i}`,
          caption: `Sample work item ${i}`,
          imageFile: i === 1 ? imgFile : null,
        },
        items
      );
    }
    expect(items.length).toBe(5);
    expect(items.find((x) => x.title === 'Sample 1').imageUrl).toContain(
      'data:image/png;base64'
    );
    await expect(
      addPortfolioSample(worker.uid, { title: 'Sample 6' }, items)
    ).rejects.toThrow(/up to 5/i);
    items = await removePortfolioSample(worker.uid, items[0].id, items);
    expect(items.length).toBe(4);

    const completedForWorker = await getCompletedGigsByWorker(worker.uid);
    expect(completedForWorker.some((t) => t.id === 'task_poster_proofread')).toBe(
      true
    );

    // 2. Share link & WhatsApp share string formatting
    const sampleTask = {
      id: 'task_share_1',
      title: 'Design Diwali menu card',
      pay: 550,
      workMode: 'offline',
      city: 'Kota',
    };
    expect(
      formatGigShareMessage(sampleTask, 'https://niva.example/tasks/task_share_1')
    ).toBe(
      'Design Diwali menu card — ₹550 · Kota · Apply on Niva: https://niva.example/tasks/task_share_1'
    );
    expect(
      getWhatsAppShareUrl(sampleTask, 'https://niva.example/tasks/task_share_1')
    ).toContain('https://wa.me/?text=');

    // 3. Rehire / Save Worker + Direct Invite notification
    const saveRes = await toggleSavedWorker(poster.uid, worker, []);
    expect(saveRes.savedWorkers.some((w) => w.uid === worker.uid)).toBe(true);

    const workerNotifs = [];
    const unsubW = subscribeNotifications(worker.uid, (list) => {
      workerNotifs.splice(0, workerNotifs.length, ...list);
    });

    const todayDate = new Date();
    const ymdToday = `${todayDate.getFullYear()}-${String(
      todayDate.getMonth() + 1
    ).padStart(2, '0')}-${String(todayDate.getDate()).padStart(2, '0')}`;

    const invitedGig = await createTask(poster, {
      title: 'Follow-up cupcake sticker pack',
      description: 'Create 6 pastel round label stickers for weekend boxes.',
      category: 'Design',
      date: ymdToday,
      dueDate: ymdToday,
      workMode: 'online',
      pay: 500,
      invitedWorkerId: worker.uid,
    });
    expect(invitedGig.dueDate).toBe(ymdToday);

    const inviteNotif = workerNotifs.find(
      (n) =>
        n.type === NOTIFICATION_TYPES.DIRECT_INVITE && n.gigId === invitedGig.id
    );
    expect(inviteNotif).toBeTruthy();
    expect(inviteNotif.title).toBe('Direct invite: Follow-up cupcake sticker pack');
    expect(inviteNotif.message).toContain('Meera Nair invited you to apply');
    unsubW();

    // 4. Deadline nudges & Auto-Expiring Open Gigs
    const refDay = new Date(2026, 11, 27); // Dec 27, 2026
    expect(getDueDateStatus('2026-12-26', refDay)?.label).toBe('Overdue');
    expect(getDueDateStatus('2026-12-27', refDay)?.label).toBe('Due today');
    expect(getDueDateStatus('2026-12-29', refDay)?.label).toBe('Due in 2 days');
    expect(isTaskExpired({ date: '2026-12-27' }, refDay)).toBe(false);
    expect(isTaskExpired({ date: '2026-12-26' }, refDay)).toBe(true);
    expect(
      isTaskExpired({ date: '2027-01-05', dueDate: '2026-12-26' }, refDay)
    ).toBe(true);

    const expiredGig = await createTask(poster, {
      title: 'Old holiday wrapping help',
      description: 'Gift wrap orders from last week before courier pickup.',
      category: 'Crafts',
      date: '2026-12-20',
      workMode: 'online',
      pay: 350,
    });
    const openBrowse = await getOpenTasks(worker);
    const invitedIdx = openBrowse.findIndex((t) => t.id === invitedGig.id);
    const expiredIdx = openBrowse.findIndex((t) => t.id === expiredGig.id);
    expect(invitedIdx).toBeGreaterThanOrEqual(0);
    expect(expiredIdx).toBeGreaterThan(invitedIdx);

    await expect(
      applyToTask({
        task: expiredGig,
        workerProfile: worker,
        message: 'Trying to apply to an expired listing.',
      })
    ).rejects.toThrow(/expired/i);

    const posterAll = await getPosterTasks(poster.uid);
    expect(posterAll.some((t) => t.id === expiredGig.id)).toBe(true);

    const rules = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
    expect(rules).toContain('portfolioItems');
    expect(rules).toContain('savedWorkers');
    expect(rules).toContain("'direct_invite'");
    expect(rules).toContain('getTask(request.resource.data.gigId).posterId == request.auth.uid');
  });

  it('enforces auto-hide at 3 reports, auto-restrict at 2+ strikes, 15-day appeal window, /admin restore actions, and rules', async () => {
    const posterAuth = await loginUser({ email: 'meera@niva.demo', password: 'demo123' });
    let poster = await getUserProfile(posterAuth.uid);
    const workerAuth = await loginUser({ email: 'ananya@niva.demo', password: 'demo123' });
    let worker = await getUserProfile(workerAuth.uid);
    const otherAuth = await loginUser({ email: 'rohan@niva.demo', password: 'demo123' });
    const other = await getUserProfile(otherAuth.uid);

    // 1. Gig auto-hides after 3 reports (`status: 'hidden'`, `autoFlagged: true`)
    const task = await createTask(poster, {
      title: 'Suspicious prize claim task',
      description: 'Quick test gig for report threshold guardrail.',
      category: 'Other',
      date: '2027-01-06',
      workMode: 'online',
      pay: 300,
    });
    await createReport({
      reporterId: worker.uid,
      reportedUserId: poster.uid,
      taskId: task.id,
      reason: 'Misleading pay',
    });
    await createReport({
      reporterId: other.uid,
      reportedUserId: poster.uid,
      taskId: task.id,
      reason: 'Unsafe / inappropriate',
    });
    let fetchedTask = await getTaskById(task.id, poster);
    expect(fetchedTask.status).toBe('open');

    await createReport({
      reporterId: 'user_worker_aarav',
      reportedUserId: poster.uid,
      taskId: task.id,
      reason: 'Other',
    });
    fetchedTask = await getTaskById(task.id, poster);
    expect(fetchedTask.status).toBe('hidden');
    expect(fetchedTask.autoFlagged).toBe(true);
    const browseList = await getOpenTasks(worker);
    expect(browseList.some((t) => t.id === task.id)).toBe(false);

    // 2. Single report does NOT restrict user; 2+ open disputes / fake-account reports auto-restrict
    const cleanWorker = await getUserProfile(worker.uid);
    expect(Boolean(cleanWorker.restricted)).toBe(false);

    await createReport({
      reporterId: other.uid,
      reportedUserId: worker.uid,
      reason: 'Spam / fake',
    });
    let afterOneStrike = await getUserProfile(worker.uid);
    expect(afterOneStrike.strikeCount).toBe(1);
    expect(Boolean(afterOneStrike.restricted)).toBe(false);

    // Second fake-account strike auto-restricts worker
    await createReport({
      reporterId: poster.uid,
      reportedUserId: worker.uid,
      reason: 'Spam / fake',
    });
    worker = await getUserProfile(worker.uid);
    expect(worker.strikeCount).toBe(2);
    expect(worker.restricted).toBe(true);
    expect(worker.restrictedAt).toBeTruthy();

    // Restricted user blocked from creating tasks or applying
    await expect(
      createTask(worker, {
        title: 'Blocked post test',
        description: 'Should be rejected when restricted.',
        category: 'Design',
        date: '2027-01-06',
        workMode: 'online',
        pay: 400,
      })
    ).rejects.toThrow(/paused/i);
    await expect(
      applyToTask({
        task: (await getOpenTasks(poster)).find((t) => t.posterId === poster.uid),
        workerProfile: worker,
        message: 'Trying to apply while restricted.',
      })
    ).rejects.toThrow(/paused/i);

    // 3. 15-day appeal window calculation & expired auto-sync
    const restrictedMs = new Date(worker.restrictedAt).getTime();
    const day3Info = getAppealWindowInfo(
      worker,
      new Date(restrictedMs + 3 * 24 * 60 * 60 * 1000)
    );
    expect(day3Info.daysLeft).toBe(12);
    expect(day3Info.isExpired).toBe(false);

    const expiredProfile = await syncExpiredAppealStatus(
      worker,
      new Date(restrictedMs + 16 * 24 * 60 * 60 * 1000)
    );
    expect(expiredProfile.appealStatus).toBe('expired');
    await expect(
      submitAppeal({ userProfile: expiredProfile, appealNote: 'Too late appeal' })
    ).rejects.toThrow(/expired/i);

    // Reset appealStatus back inside 15-day window -> submit proof appeal
    const freshDb = loadDemoDb();
    freshDb.users[worker.uid].appealStatus = '';
    const { saveDemoDb } = await import('../src/services/demoStore');
    saveDemoDb(freshDb);
    worker = await getUserProfile(worker.uid);

    const proofImg = new File(['proof'], 'receipt.png', { type: 'image/png' });
    const appealRes = await submitAppeal({
      userProfile: worker,
      appealNote: 'Both clients confirmed work was delivered accurately.',
      proofFile: proofImg,
    });
    expect(appealRes.appeal.status).toBe('pending');
    expect(appealRes.appeal.appealProofUrl).toContain('data:image/png;base64');
    expect(appealRes.updatedProfile.appealStatus).toBe('submitted');

    // 4. Admin dashboard actions: restore hidden gig, approve appeal (notifies user), reject & resolve disputes
    const adminData = await fetchAdminDashboardData();
    expect(adminData.flaggedGigs.some((g) => g.id === task.id)).toBe(true);
    expect(adminData.pendingAppeals.some((a) => a.userId === worker.uid)).toBe(
      true
    );

    await adminRestoreGig(task.id);
    const restoredTask = await getTaskById(task.id, poster);
    expect(restoredTask.status).toBe('open');
    expect(restoredTask.autoFlagged).toBe(false);

    const workerNotifs = [];
    const unsub = subscribeNotifications(worker.uid, (list) => {
      workerNotifs.splice(0, workerNotifs.length, ...list);
    });
    await adminApproveAppeal({
      appealId: appealRes.appeal.id,
      targetUserId: worker.uid,
      adminUid: poster.uid,
    });
    const restoredWorker = await getUserProfile(worker.uid);
    expect(restoredWorker.restricted).toBe(false);
    expect(restoredWorker.appealStatus).toBe('approved');
    expect(
      workerNotifs.some((n) => n.message === 'Your account has been restored')
    ).toBe(true);
    unsub();

    // Test reject appeal flow & dispute resolution
    await recordStrikeAndCheckAutoRestrictCheck(other.uid, poster.uid, task.id);
    await adminRejectAppeal({ targetUserId: poster.uid, adminNote: 'Unverified proof' });
    const rejectedPoster = await getUserProfile(poster.uid);
    expect(rejectedPoster.appealStatus).toBe('rejected');

    // Rules verification
    const rules = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
    expect(rules).toContain('function isAdmin()');
    expect(rules).toContain('function isNotRestricted()');
    expect(rules).toContain('match /appeals/{appealId}');
    expect(rules).toContain("request.resource.data.autoFlagged == true");
    expect(rules).toContain("'account_restored'");
    expect(rules).toContain('allow update: if isAdmin();');
  });

  it('includes valid PWA manifest, icons, iOS/theme meta tags, and Firebase-safe service worker', () => {
    const manifestRaw = fs.readFileSync(
      path.resolve('public/manifest.webmanifest'),
      'utf8'
    );
    const manifest = JSON.parse(manifestRaw);
    expect(manifest.name).toBe('Niva');
    expect(manifest.short_name).toBe('Niva');
    expect(manifest.description).toBe('Work that fits your life');
    expect(manifest.start_url).toBe('/');
    expect(manifest.display).toBe('standalone');
    expect(manifest.background_color).toBe('#E6DCCF');
    expect(manifest.theme_color).toBe('#4F6D4B');

    const iconPaths = (manifest.icons || []).map((i) => i.src);
    expect(iconPaths).toContain('/icon-192.png');
    expect(iconPaths).toContain('/icon-512.png');
    expect(fs.existsSync(path.resolve('public/icon-192.png'))).toBe(true);
    expect(fs.existsSync(path.resolve('public/icon-512.png'))).toBe(true);
    expect(fs.existsSync(path.resolve('public/apple-touch-icon.png'))).toBe(true);
    expect(fs.existsSync(path.resolve('public/icon.svg'))).toBe(true);

    const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
    expect(html).toContain('rel="manifest" href="/manifest.webmanifest"');
    expect(html).toContain('name="theme-color" content="#4F6D4B"');
    expect(html).toContain('name="apple-mobile-web-app-capable" content="yes"');
    expect(html).toContain('name="apple-mobile-web-app-title" content="Niva"');
    expect(html).toContain('rel="apple-touch-icon"');

    const sw = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
    expect(sw).toContain('url.origin !== self.location.origin');
    expect(sw).toContain('shouldBypass');
    expect(sw).toContain("request.method !== 'GET'");

    const mainSrc = fs.readFileSync(path.resolve('src/main.jsx'), 'utf8');
    expect(mainSrc).toContain("navigator.serviceWorker.register('/sw.js')");

    const serverSrc = fs.readFileSync(
      path.resolve('scripts/serveDist.mjs'),
      'utf8'
    );
    expect(serverSrc).toContain("'.webmanifest': 'application/manifest+json; charset=utf-8'");
  });

  it('includes complete 36 Indian States/UTs alphabetically, validates feedback, and renders OG/Twitter meta tags', async () => {
    expect(STATES).toHaveLength(36);
    expect(STATES).toEqual([...STATES].sort((a, b) => a.localeCompare(b)));
    expect(STATES).toContain('Andaman and Nicobar Islands');
    expect(STATES).toContain('Ladakh');
    expect(STATES).toContain('Lakshadweep');
    expect(STATES).toContain('Telangana');
    expect(STATES).toContain('Uttarakhand');

    STATES.forEach((st) => {
      const cities = getCitiesForState(st);
      expect(cities.length).toBeGreaterThan(0);
      expect(cities).toEqual([...cities].sort((a, b) => a.localeCompare(b)));
      expect(INDIA_STATES_CITIES[st]).toEqual(cities);
    });

    await expect(
      submitFeedback({ message: '   ', type: 'bug', rating: null })
    ).rejects.toThrow(/rating or write a message/i);

    const ratingOnly = await submitFeedback({
      message: '',
      type: 'comment',
      rating: 5,
      userId: null,
      pageUrl: 'https://niva-j2e3.onrender.com/',
    });
    expect(ratingOnly.type).toBe('comment');
    expect(ratingOnly.rating).toBe(5);
    expect(ratingOnly.message).toBe('');

    const savedFeedback = await submitFeedback({
      message: 'Filter drawer looks crisp on mobile.',
      type: 'idea',
      rating: null,
      userId: 'user_worker_ananya',
      pageUrl: 'https://niva-j2e3.onrender.com/tasks',
    });
    expect(savedFeedback.type).toBe('idea');
    expect(savedFeedback.rating).toBeNull();
    expect(savedFeedback.userId).toBe('user_worker_ananya');
    const db = loadDemoDb();
    expect(db.feedback[savedFeedback.id].message).toBe(
      'Filter drawer looks crisp on mobile.'
    );
    expect(db.feedback[ratingOnly.id].rating).toBe(5);

    const rules = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
    expect(rules).toContain('match /feedback/{feedbackId}');
    expect(rules).toContain('allow create: if true;');
    expect(rules).toContain(
      "allow read, delete: if request.auth != null\n        && request.auth.uid == 'HGrmw7wCdVX11rF7Shvwje7bjCu2';"
    );

    const fetchedFeedback = await fetchFeedbackEntries();
    expect(fetchedFeedback).toHaveLength(2);
    await deleteFeedbackEntry(ratingOnly.id);
    expect(await fetchFeedbackEntries()).toHaveLength(1);

    // Native navigator.share + silent AbortError handling
    const origShare = navigator.share;
    const shareMock = vi.fn(async () => {
      const err = new Error('Share canceled');
      err.name = 'AbortError';
      throw err;
    });
    Object.defineProperty(navigator, 'share', {
      value: shareMock,
      configurable: true,
    });
    const shareAbortRes = await shareGigLink({
      id: 'task_share_abort',
      title: 'Sketch logo',
      pay: 400,
      workMode: 'online',
    });
    expect(shareMock).toHaveBeenCalledWith({
      text: 'Sketch logo — ₹400 · Online on Niva',
      url: '/tasks/task_share_abort',
    });
    expect(shareAbortRes.status).toBe('cancelled');

    const origWindow = globalThis.window;
    globalThis.window = { location: { origin: 'https://niva-j2e3.onrender.com' } };
    const successShareMock = vi.fn(async () => {});
    Object.defineProperty(navigator, 'share', {
      value: successShareMock,
      configurable: true,
    });
    const shareOkRes = await shareGigLink({
      id: 'task_share_ok',
      title: 'Design card',
      pay: 500,
      workMode: 'online',
    });
    expect(successShareMock).toHaveBeenCalledTimes(1);
    const sharePayload = successShareMock.mock.calls[0][0];
    expect(sharePayload).toEqual({
      text: 'Design card — ₹500 · Online on Niva',
      url: 'https://niva-j2e3.onrender.com/tasks/task_share_ok',
    });
    expect(sharePayload.text).not.toContain('https://');
    expect(shareOkRes.status).toBe('shared');
    if (origWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = origWindow;
    }

    Object.defineProperty(navigator, 'share', {
      value: origShare,
      configurable: true,
    });

    const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
    expect(html).toContain('property="og:site_name" content="Niva"');
    expect(html).toContain('property="og:title" content="Niva — Work that fits your life"');
    expect(html).toContain(
      'content="Find and post flexible, short-term local and online gigs for students, teens, and homemakers."'
    );
    expect(html).toContain('property="og:type" content="website"');
    expect(html).toContain('property="og:url" content="https://niva-j2e3.onrender.com/"');
    expect(html).toContain(
      'property="og:image" content="https://niva-j2e3.onrender.com/og-image.png?v=2"'
    );
    expect(html).toContain(
      'name="twitter:image" content="https://niva-j2e3.onrender.com/og-image.png?v=2"'
    );
    expect(html).toContain('property="og:image:type" content="image/png"');
    expect(html).toContain('property="og:image:width" content="1200"');
    expect(html).toContain('property="og:image:height" content="630"');
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
    expect(fs.existsSync(path.resolve('public/og-image.png'))).toBe(true);

    const { renderHtmlWithOg, injectTaskOgMeta, fetchTaskForOg } = await import(
      '../scripts/serveDist.mjs'
    );
    const gigOgHtml = await renderHtmlWithOg(html, {
      origin: 'https://niva-j2e3.onrender.com',
      urlPath: '/tasks/task_canva_menu',
    });
    expect(gigOgHtml).toContain(
      'property="og:url" content="https://niva-j2e3.onrender.com/tasks/task_canva_menu"'
    );
    expect(gigOgHtml).toContain(
      'Design 3 warm-toned Canva menu cards for weekend pop-up — ₹600 · Niva'
    );
    expect(gigOgHtml).toContain(
      'Online gig on Niva. Tap to view details and apply.'
    );
    expect(gigOgHtml).toContain('https://niva-j2e3.onrender.com/og-image.png?v=2');

    // Firestore REST lookup helper parses task fields & falls back cleanly on error
    const fsTask = await fetchTaskForOg('remote_gig_1', {
      projectId: 'niva-test',
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({
          fields: {
            title: { stringValue: 'Math tutoring session' },
            pay: { integerValue: '450' },
            workMode: { stringValue: 'offline' },
            city: { stringValue: 'Jaipur' },
          },
        }),
      }),
    });
    expect(fsTask).toEqual({
      id: 'remote_gig_1',
      title: 'Math tutoring session',
      pay: 450,
      mode: 'Offline',
      city: 'Jaipur',
    });
    expect(
      await fetchTaskForOg('remote_err', {
        projectId: 'niva-test',
        fetchImpl: async () => {
          throw new Error('network down');
        },
      })
    ).toBeNull();

    // Escapes XSS/HTML chars and falls back cleanly on unknown tasks
    const escapedHtml = injectTaskOgMeta(
      html,
      {
        id: 'task_xss',
        title: 'Menu & "<Poster>"',
        pay: 750,
        workMode: 'offline',
        city: 'Kota',
      },
      'https://niva-j2e3.onrender.com'
    );
    expect(escapedHtml).toContain(
      'Menu &amp; &quot;&lt;Poster&gt;&quot; — ₹750 · Niva'
    );
    expect(escapedHtml).toContain(
      'Offline gig on Niva in Kota. Tap to view details and apply.'
    );
    const fallbackHtml = await renderHtmlWithOg(html, {
      origin: 'https://niva-j2e3.onrender.com',
      urlPath: '/tasks/nonexistent_gig_id',
      fetchTask: async () => null,
    });
    expect(fallbackHtml).toBe(html);

    // Saved Search Gig Alerts, 5-skill cap, and Chat read receipts (`readBy`/`seenAt`)
    expect(STARTER_SKILLS).toContain('Reel Editing');
    expect(STARTER_SKILLS).toContain('Coding');
    expect(MAX_SKILLS).toBe(5);
    expect(hasActiveAlertFilters({ workMode: 'all', state: 'All', city: 'All' })).toBe(false);
    expect(hasActiveAlertFilters({ selectedCategories: ['Design'], workMode: 'all', state: 'All', city: 'All' })).toBe(true);

    const savedAlert = await saveGigAlert({
      userId: 'user_worker_ananya',
      filters: { selectedCategories: ['Design'], minPay: 500 },
    });
    expect(savedAlert.filters.selectedCategories).toEqual(['Design']);
    expect(loadDemoDb().savedSearches[savedAlert.id]).toBeTruthy();

    expect(rules).toContain('match /savedSearches/{id}');
    expect(rules).toContain("affectedKeys().hasOnly(['readBy', 'seenAt'])");

    const seenAppDb = loadDemoDb();
    seenAppDb.applications.task_canva_menu_user_worker_ananya.status = 'accepted';
    const { saveDemoDb: saveDbForChat } = await import('../src/services/demoStore');
    saveDbForChat(seenAppDb);
    const chatMsg = await sendApplicationMessage({
      applicationId: 'task_canva_menu_user_worker_ananya',
      senderUid: 'user_poster_meera',
      text: 'Can you share a draft today?',
      recipientUid: 'user_worker_ananya',
    });
    expect(chatMsg.readBy).toEqual(['user_poster_meera']);
    const markedSeen = await markApplicationMessagesSeen(
      'task_canva_menu_user_worker_ananya',
      'user_worker_ananya'
    );
    expect(markedSeen).toBe(1);
    const updatedChatMsg = loadDemoDb().applicationMessages[chatMsg.id];
    expect(updatedChatMsg.readBy).toContain('user_worker_ananya');
    expect(updatedChatMsg.seenAt).toBeTruthy();

    // Profile visibility privacy defaults & persistence + Warm Charcoal dark palette tokens
    expect(getProfilePrivacy(null)).toEqual(DEFAULT_PROFILE_PRIVACY);
    const updatedPrivacyProfile = await updateUserProfile('user_worker_ananya', {
      privacy: { showCity: false, showBio: false, showSkills: false, showMode: false },
    });
    expect(updatedPrivacyProfile.privacy).toEqual({
      showCity: false,
      showBio: false,
      showSkills: false,
      showMode: false,
    });
    const hiddenApps = await getApplicationsForTask(
      'task_canva_menu',
      await getUserProfile('user_poster_meera')
    );
    const hiddenWorkerApp = hiddenApps.find((a) => a.workerId === 'user_worker_ananya');
    expect(hiddenWorkerApp.workerSkills).toEqual([]);

    const tokensCss = fs.readFileSync(path.resolve('src/styles/tokens.css'), 'utf8');
    expect(tokensCss).toContain('--bg-oat: #141413');
    expect(tokensCss).toContain('--surface-linen: #1E1E1C');
    expect(tokensCss).toContain('--sage-primary: #7C9A7E');
  });

  it('supports profile availability status, chat user reports & blocking enforcement, data export, and account deletion + rules', async () => {
    expect(getProfileAvailability(null)).toBe('available');
    expect(getProfileAvailability({ availability: 'open' })).toBe('available');
    expect(getProfileAvailability({ availability: 'busy' })).toBe('unavailable');
    expect(getProfileAvailability({ availability: 'hidden' })).toBe('hidden');

    const updatedAvail = await updateUserProfile('user_worker_ananya', {
      availability: 'unavailable',
    });
    expect(updatedAvail.availability).toBe('unavailable');
    expect(getProfileAvailability(updatedAvail)).toBe('unavailable');

    const appsWithAvail = await getApplicationsForTask(
      'task_canva_menu',
      await getUserProfile('user_poster_meera')
    );
    const ananyaApp = appsWithAvail.find(
      (a) => a.workerId === 'user_worker_ananya'
    );
    expect(ananyaApp.workerAvailability).toBe('unavailable');

    const hiddenAvail = await updateUserProfile('user_worker_ananya', {
      availability: 'hidden',
    });
    expect(hiddenAvail.availability).toBe('hidden');

    await expect(
      createUserReport({
        reporterId: 'user_poster_meera',
        reportedUserId: 'user_poster_meera',
        reason: 'Spam',
      })
    ).rejects.toThrow(/own account/i);

    const chatReport = await createUserReport({
      reporterId: 'user_poster_meera',
      reportedUserId: 'user_worker_ananya',
      chatId: 'task_canva_menu_user_worker_ananya',
      reason: 'Payment scam',
      note: 'Asked to pay off-platform',
    });
    expect(chatReport.reason).toBe('Payment scam');
    expect(loadDemoDb().userReports[chatReport.id]).toBeTruthy();

    const chatPrepDb = loadDemoDb();
    chatPrepDb.applications.task_canva_menu_user_worker_ananya.status = 'accepted';
    const { saveDemoDb: saveDbForModeration } = await import(
      '../src/services/demoStore'
    );
    saveDbForModeration(chatPrepDb);

    await blockUser('user_poster_meera', 'user_worker_ananya');
    await expect(
      sendApplicationMessage({
        applicationId: 'task_canva_menu_user_worker_ananya',
        senderUid: 'user_worker_ananya',
        text: 'Hello?',
        recipientUid: 'user_poster_meera',
      })
    ).rejects.toThrow(/blocked/i);

    const exported = await exportUserData('user_worker_ananya');
    expect(exported.uid).toBe('user_worker_ananya');
    expect(exported.profile.availability).toBe('hidden');
    expect(Array.isArray(exported.postedGigs)).toBe(true);
    expect(Array.isArray(exported.applications)).toBe(true);
    expect(Array.isArray(exported.savedSearches)).toBe(true);

    // Notification preferences & blocked list helpers
    expect(getNotificationPrefs(null)).toEqual(DEFAULT_NOTIFICATION_PREFS);
    expect(
      isNotificationTypeEnabled(NOTIFICATION_TYPES.NEW_MESSAGE, {
        newMessages: false,
      })
    ).toBe(false);
    await updateUserProfile('user_poster_meera', {
      notificationPrefs: { ...DEFAULT_NOTIFICATION_PREFS, newMessages: false },
    });
    const suppressedNotif = await createNotification({
      userId: 'user_poster_meera',
      fromUserId: 'user_worker_ananya',
      type: NOTIFICATION_TYPES.NEW_MESSAGE,
      title: 'Suppressed message',
      message: 'Should be skipped',
    });
    expect(suppressedNotif).toBeNull();
    expect(
      getBlockedUidList({
        blockedUsers: ['user_worker_ananya'],
        blockedUids: ['user_worker_ananya', 'u2'],
      })
    ).toEqual(['user_worker_ananya', 'u2']);

    const baseCss = fs.readFileSync(path.resolve('src/styles/base.css'), 'utf8');
    expect(baseCss).toContain('font-size: 16px');
    const componentsCss = fs.readFileSync(path.resolve('src/styles/components.css'), 'utf8');
    expect(componentsCss).toContain('.offline-banner');

    const newSignup = await signupUser({
      name: 'Temp Member',
      email: 'temp-delete@niva.demo',
      password: 'password123',
      dob: '2000-03-04',
    });
    await savePrivateUpiId(newSignup.uid, 'temp@upi');
    await saveGigAlert({
      userId: newSignup.uid,
      filters: { selectedCategories: ['Design'] },
    });
    await deleteAccountAndData(newSignup.uid);
    const dbAfterDelete = loadDemoDb();
    expect(dbAfterDelete.users[newSignup.uid]).toBeUndefined();
    expect(dbAfterDelete.credentials['temp-delete@niva.demo']).toBeUndefined();
    expect(dbAfterDelete.userPrivatePayouts[newSignup.uid]).toBeUndefined();
    expect(
      Object.values(dbAfterDelete.savedSearches || {}).some(
        (s) => s.userId === newSignup.uid
      )
    ).toBe(false);

    const rules = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
    expect(rules).toContain('match /userReports/{id}');
    expect(rules).toContain(
      'request.resource.data.reporterId == request.auth.uid'
    );
    expect(rules).toContain(
      'allow delete: if isSignedIn() && request.auth.uid == userId;'
    );
  });
});

async function recordStrikeAndCheckAutoRestrictCheck(reporterUid, targetUid, gigId) {
  const { recordStrikeAndCheckAutoRestrict } = await import(
    '../src/services/safetyService'
  );
  await recordStrikeAndCheckAutoRestrict(targetUid);
  await recordStrikeAndCheckAutoRestrict(targetUid);
  const d = await createDispute({
    applicationId: 'task_poster_proofread_user_worker_ananya',
    gigId,
    reportedByUid: reporterUid,
    reportedAgainstUid: targetUid,
    role: 'poster',
    reason: 'Other',
    note: 'Admin resolve test',
  });
  await adminResolveDispute({ disputeId: d.id, adminNote: 'Handled cleanly' });
  const after = await fetchAdminDashboardData();
  expect(after.resolvedDisputes.some((x) => x.id === d.id)).toBe(true);
}
