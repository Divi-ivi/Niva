import { beforeEach, describe, expect, it } from 'vitest';
import { loginUser, signupUser } from '../src/services/authService';
import {
  acceptApplicant,
  applyToTask,
  getApplicationsForTask,
  getApplicationsForWorker,
  withdrawApplication,
} from '../src/services/applicationService';
import { resetDemoDb } from '../src/services/demoStore';
import { getReviewsForUser, submitReview } from '../src/services/reviewService';
import { blockUser, createReport } from '../src/services/safetyService';
import {
  createTask,
  getOpenTasks,
  getTaskById,
  markTaskCompleted,
  markTaskPaidSimulated,
} from '../src/services/taskService';
import { getUserProfile, verifyPhoneDemo } from '../src/services/userService';
import {
  calculateAge,
  isMinorFromDob,
  validateDob,
  validateGuardianConsent,
  validateOtp,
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

describe('Validators and under-18 age logic', () => {
  it('computes exact calendar age around birthday boundary', () => {
    const ref = new Date(2026, 10, 28); // Nov 28, 2026
    expect(calculateAge('2008-11-28', ref)).toBe(18);
    expect(isMinorFromDob('2008-11-28', ref)).toBe(false);

    expect(calculateAge('2008-11-29', ref)).toBe(17);
    expect(isMinorFromDob('2008-11-29', ref)).toBe(true);
  });

  it('rejects future DOB and under-13 DOB', () => {
    const ref = new Date(2026, 10, 28);
    expect(validateDob('2028-01-01', ref)).toContain('future');
    expect(validateDob('2016-01-01', ref)).toContain('13');
    expect(validateDob('2010-05-10', ref)).toBe('');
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

  it('validates 6-digit demo OTP', () => {
    expect(validateOtp('123456')).toBe('');
    expect(validateOtp('12345')).not.toBe('');
    expect(validateOtp('abcdef')).not.toBe('');
  });
});

describe('Niva MVP full core loop & safety rules', () => {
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
        dob: '2010-06-01',
        parentalConsent: {
          approves: true,
          linksContact: false,
          guardianName: 'Parent',
          guardianPhone: '9876543210',
        },
      })
    ).rejects.toThrow(/guardian/i);
  });

  it('restricts under-18 workers to minor-friendly gigs only', async () => {
    const minorAuth = await signupUser({
      role: 'worker',
      name: 'Riya Minor',
      email: 'riya@test.com',
      password: 'password123',
      dob: '2010-06-01',
      parentalConsent: {
        approves: true,
        linksContact: true,
        guardianName: 'Sunita Minor',
        guardianPhone: '9876543210',
      },
    });
    const minorProfile = await getUserProfile(minorAuth.uid);
    expect(minorProfile.isMinor).toBe(true);

    const visibleTasks = await getOpenTasks(minorProfile);
    expect(visibleTasks.length).toBeGreaterThan(0);
    expect(visibleTasks.every((t) => t.minorFriendly === true)).toBe(true);

    // Non-minor-friendly task should be restricted on direct fetch & apply
    const restricted = await getTaskById('task_cookie_boxes', minorProfile);
    expect(restricted.restrictedMinor).toBe(true);

    const adultTaskRaw = {
      id: 'task_cookie_boxes',
      posterId: 'user_poster_meera',
      status: 'open',
      minorFriendly: false,
    };
    await expect(
      applyToTask({
        task: adultTaskRaw,
        workerProfile: minorProfile,
        message: 'I want to try applying anyway.',
      })
    ).rejects.toThrow(/minor-friendly/i);
  });

  it('completes the full Poster -> Worker -> Accept -> Complete -> Simulated Pay -> Review loop', async () => {
    // 1. Poster signs up and verifies demo phone
    const posterAuth = await signupUser({
      role: 'poster',
      name: 'Kavita Shop',
      email: 'kavita@test.com',
      password: 'password123',
      dob: '1989-02-15',
    });
    const posterProfile = await verifyPhoneDemo(
      posterAuth.uid,
      '9898989898',
      '123456'
    );
    expect(posterProfile.phoneVerified).toBe(true);

    // 2. Poster posts a task
    const newTask = await createTask(posterProfile, {
      title: 'Make 5 Canva festival stickers',
      description: 'Need 5 printable square sticker designs in warm colors.',
      category: 'Design',
      date: '2026-12-10',
      mode: 'online',
      city: '',
      pay: 500,
      payType: 'fixed',
      minorFriendly: true,
    });
    expect(newTask.status).toBe('open');

    // 3. Two workers apply; one withdraws and cannot withdraw again
    const w1Auth = await loginUser({ email: 'ananya@niva.demo', password: 'demo123' });
    const w1 = await getUserProfile(w1Auth.uid);
    const w2Auth = await loginUser({ email: 'aarav@niva.demo', password: 'demo123' });
    const w2 = await getUserProfile(w2Auth.uid);

    const app1 = await applyToTask({
      task: newTask,
      workerProfile: w1,
      message: 'Happy to design these Canva stickers today.',
    });
    const app2 = await applyToTask({
      task: newTask,
      workerProfile: w2,
      message: 'I can help with sticker layouts right after school.',
    });

    // Prevent duplicate application
    await expect(
      applyToTask({
        task: newTask,
        workerProfile: w1,
        message: 'Applying a second time.',
      })
    ).rejects.toThrow(/already applied/i);

    // Worker 2 withdraws while pending
    const withdrawn = await withdrawApplication(app2.id, w2.uid);
    expect(withdrawn.status).toBe('withdrawn');

    // Cannot withdraw twice
    await expect(withdrawApplication(app2.id, w2.uid)).rejects.toThrow(/pending/i);

    // 4. Poster views applicants and accepts Worker 1
    const taskApps = await getApplicationsForTask(newTask.id, posterProfile);
    expect(taskApps.some((a) => a.id === app1.id)).toBe(true);

    const assignedTask = await acceptApplicant({
      taskId: newTask.id,
      applicationId: app1.id,
      posterUid: posterProfile.uid,
    });
    expect(assignedTask.status).toBe('assigned');
    expect(assignedTask.acceptedWorkerId).toBe(w1.uid);

    // 5. Cannot review before completion
    await expect(
      submitReview({
        taskId: newTask.id,
        reviewerProfile: posterProfile,
        rating: 5,
        comment: 'Too early',
      })
    ).rejects.toThrow(/completed/i);

    // 6. Poster marks completed and marks paid (simulated)
    const completed = await markTaskCompleted(newTask.id, posterProfile.uid);
    expect(completed.status).toBe('completed');

    const paid = await markTaskPaidSimulated(newTask.id, posterProfile.uid);
    expect(paid.paymentStatus).toBe('simulated_paid');

    // 7. Both sides review once and ratings update
    await submitReview({
      taskId: newTask.id,
      reviewerProfile: posterProfile,
      rating: 5,
      comment: 'Loved the sticker designs!',
    });
    await submitReview({
      taskId: newTask.id,
      reviewerProfile: w1,
      rating: 5,
      comment: 'Very clear brief and prompt completion.',
    });

    // Duplicate review blocked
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

    // Worker applications list reflects accepted + completed + simulated_paid
    const w1Apps = await getApplicationsForWorker(w1);
    const matching = w1Apps.find((a) => a.taskId === newTask.id);
    expect(matching.status).toBe('accepted');
    expect(matching.task.paymentStatus).toBe('simulated_paid');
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

    // Worker no longer sees Meera's tasks
    const workerBrowse = await getOpenTasks(worker);
    expect(workerBrowse.some((t) => t.posterId === poster.uid)).toBe(false);

    // Poster no longer sees Ananya in applicants for Meera's task
    const applicantsForMeera = await getApplicationsForTask('task_canva_menu', poster);
    expect(applicantsForMeera.some((a) => a.workerId === worker.uid)).toBe(false);
  });
});
