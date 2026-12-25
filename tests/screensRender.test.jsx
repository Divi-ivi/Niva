// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { resetDemoDb } from '../src/services/demoStore';

const ORIGINAL_FETCH = globalThis.fetch;

function setupCleanRoute(path) {
  window.history.pushState({}, '', path);
  return render(<App />);
}

describe('Niva 16-screen UI rendering & unified dual-role flows', () => {
  beforeEach(() => {
    localStorage.clear();
    resetDemoDb();
  });

  afterEach(() => {
    globalThis.fetch = ORIGINAL_FETCH;
    vi.restoreAllMocks();
    cleanup();
  });

  it('renders Landing, Safety, Coming Soon (in footer & /coming-soon), and 404 (*)', () => {
    setupCleanRoute('/');
    expect(screen.getByText('Work that fits your life.')).toBeTruthy();
    expect(screen.getByText('Coming Soon')).toBeTruthy();
    expect(screen.queryByText('Future scope')).toBeNull();
    cleanup();

    setupCleanRoute('/safety');
    expect(screen.getByText('Safety on niva')).toBeTruthy();
    expect(screen.getAllByText(/Ages 12–14/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Ages 15–17/i).length).toBeGreaterThan(0);
    cleanup();

    setupCleanRoute('/coming-soon');
    expect(screen.getByRole('heading', { name: 'Coming Soon' })).toBeTruthy();
    expect(screen.queryByText(/demo OTP placeholder/i)).toBeNull();
    cleanup();

    setupCleanRoute('/future');
    expect(screen.getByRole('heading', { name: 'Coming Soon' })).toBeTruthy();
    cleanup();

    setupCleanRoute('/this-does-not-exist');
    expect(screen.getByText('This page wandered off')).toBeTruthy();
  });

  it('requires email verification after signup, blocks Browse/Post/Apply until verified, and enforces 12-14 safety mode', async () => {
    setupCleanRoute('/signup');

    expect(screen.getByText(/One account lets you both post gigs and apply for work/i)).toBeTruthy();
    expect(screen.queryByText('I want to hire')).toBeNull();

    fireEvent.change(screen.getByLabelText('Full name'), {
      target: { value: 'Riya Kapoor' },
    });
    // Existing account email is rejected cleanly with Go to Log in link
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'meera@niva.demo' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'secret123' },
    });
    fireEvent.change(screen.getByLabelText('Date of birth'), {
      target: { value: '2013-06-15' },
    });

    expect(screen.getByText(/Guardian Consent Required/i)).toBeTruthy();
    const createBtn = screen.getByRole('button', { name: 'Create account' });
    expect(createBtn.disabled).toBe(true);

    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[0]);
    fireEvent.click(checkboxes[1]);
    fireEvent.change(screen.getByLabelText('Guardian full name'), {
      target: { value: 'Sunita Kapoor' },
    });
    fireEvent.change(screen.getByLabelText('Guardian phone number'), {
      target: { value: '9876543210' },
    });

    expect(createBtn.disabled).toBe(false);
    fireEvent.click(createBtn);

    await waitFor(() => {
      expect(
        screen.getByText(/An account with this email already exists\. Please log in instead\./i)
      ).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Go to Log in' })).toBeTruthy();
    });

    // Sign up with new email -> lands on Check your inbox verification screen
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'riya.ui@test.com' },
    });
    fireEvent.click(createBtn);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Check your inbox to verify your email' })
      ).toBeTruthy();
    });
    expect(
      screen.getByRole('button', { name: /Resend verification email \(60s\)/i }).disabled
    ).toBe(true);
    expect(screen.getByRole('button', { name: 'Change email / Sign out' })).toBeTruthy();
    // Workspace navigation stays hidden while unverified
    expect(screen.queryByRole('link', { name: 'Browse' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Post gig' })).toBeNull();

    // Unverified user is redirected back to /verify-email when trying to open /tasks/new, /tasks/:id, or /tasks
    cleanup();
    setupCleanRoute('/tasks/new');
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Check your inbox to verify your email' })
      ).toBeTruthy();
    });

    cleanup();
    setupCleanRoute('/tasks/task_math_tutor');
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Check your inbox to verify your email' })
      ).toBeTruthy();
    });

    cleanup();
    setupCleanRoute('/tasks');
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Check your inbox to verify your email' })
      ).toBeTruthy();
    });

    // Clicking "I've verified my email" before clicking link keeps user blocked
    fireEvent.click(screen.getByRole('button', { name: "I've verified my email" }));
    await waitFor(() => {
      expect(screen.getByText(/Your email is not verified yet/i)).toBeTruthy();
    });

    // Simulating inbox link click then clicking "I've verified my email" unlocks Browse gigs
    fireEvent.click(
      screen.getByRole('button', { name: /Simulate inbox link click/i })
    );
    await waitFor(() => {
      expect(screen.getByText(/Demo inbox link confirmed/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: "I've verified my email" }));

    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    expect(screen.getByText(/Ages 12–14 safety view:/i)).toBeTruthy();
    expect(screen.queryByText(/Bake & pack 40 festive cookie/i)).toBeNull();
    expect(screen.queryByText(/Repot 15 balcony herb planters/i)).toBeNull();
  });

  it('shows Unverified + interactive i risk popover, dual dashboard on Profile, and supports attachments & guidance', async () => {
    setupCleanRoute('/login');

    fireEvent.click(screen.getByRole('button', { name: 'Diya (12–14 · Unverified)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    // Both My Posted Gigs and My Applications are accessible in navigation
    expect(screen.getByRole('link', { name: 'My Posted Gigs' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'My Applications' })).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByText('Create & review Class 5 Hindi vocabulary flashcards')).toBeTruthy();
    });

    const infoButtons = screen.getAllByRole('button', {
      name: /Potential risk info for unverified profile/i,
    });
    expect(infoButtons.length).toBeGreaterThan(0);
    fireEvent.click(infoButtons[0]);
    expect(screen.getByText(/Potential risks \(Unverified\):/i)).toBeTruthy();

    fireEvent.click(screen.getByText('Create & review Class 5 Hindi vocabulary flashcards'));
    await waitFor(() => {
      expect(screen.getByText(/Guardian Guidance Required \(Ages 12–14\)/i)).toBeTruthy();
    });

    const applyBtn = screen.getByRole('button', { name: 'Apply' });
    expect(applyBtn.disabled).toBe(true);

    fireEvent.click(
      screen.getByLabelText(/I have discussed this gig with my guardian/i)
    );
    expect(applyBtn.disabled).toBe(false);

    fireEvent.change(screen.getByLabelText('Short intro note'), {
      target: { value: 'I would love to create Hindi flashcards with my parent.' },
    });
    fireEvent.change(screen.getByLabelText(/Attach optional sample photo or file/i), {
      target: {
        files: [new File(['sample'], 'flashcard-sample.txt', { type: 'text/plain' })],
      },
    });
    expect(screen.getByText('flashcard-sample.txt')).toBeTruthy();

    fireEvent.click(applyBtn);
    await waitFor(() => {
      expect(screen.getByText('Your application')).toBeTruthy();
    });

    // Own ProfileView shows both My Posted Gigs & My Applications dashboard + NO Future scope link
    cleanup();
    setupCleanRoute('/profile/user_worker_diya');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Diya Patel' })).toBeTruthy();
    });
    expect(screen.getByText('Ages 12–14 (Guardian consent)')).toBeTruthy();
    expect(screen.getByText('Unverified')).toBeTruthy();
    expect(screen.getByText('Your gig dashboard')).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'My Posted Gigs' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'My Applications' }).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Future scope/i)).toBeNull();
    expect(screen.getByText('Coming Soon')).toBeTruthy();
  });

  it('lets a single account both post gigs and apply to others while hiding Apply on own gigs', async () => {
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    // Category tabs include Painting and Cleaning
    expect(screen.getByRole('tab', { name: 'Painting' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Cleaning' })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Painting' }));
    await waitFor(() => {
      expect(screen.getByText(/Hand-paint 2 wooden table-top welcome signs/i)).toBeTruthy();
    });

    // Same user ("Ananya") can navigate directly to Post a gig
    cleanup();
    setupCleanRoute('/tasks/new');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Post a gig' })).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText('Gig title'), {
      target: { value: 'Clean café patio benches and windows' },
    });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Wipe wooden benches and sweep front courtyard before 11 AM.' },
    });
    fireEvent.change(screen.getByLabelText('Category'), {
      target: { value: 'Cleaning' },
    });
    fireEvent.change(screen.getByLabelText('Preferred gig date'), {
      target: { value: '2026-12-12' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Offline' }));
    fireEvent.change(screen.getByLabelText('Amount (INR ₹)'), {
      target: { value: '450' },
    });
    fireEvent.change(screen.getByLabelText(/Attach reference photos or files/i), {
      target: {
        files: [new File(['patio'], 'patio-note.txt', { type: 'text/plain' })],
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Post gig' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'My Posted Gigs' })).toBeTruthy();
      expect(screen.getByText('Clean café patio benches and windows')).toBeTruthy();
    });

    // Opening own posted gig hides the Apply button and shows "Your posted gig"
    fireEvent.click(screen.getByText('Clean café patio benches and windows'));
    await waitFor(() => {
      expect(screen.getByText('Your posted gig')).toBeTruthy();
    });
    expect(screen.queryByRole('button', { name: 'Apply' })).toBeNull();

    // Legacy "poster" account (Meera) can also browse gigs, post, accept, and complete
    cleanup();
    localStorage.clear();
    resetDemoDb();
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Meera (Verified)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    // Viewing Meera's own gig hides Apply; viewing Rohan's gig shows Apply
    cleanup();
    setupCleanRoute('/tasks/task_math_tutor');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Apply' })).toBeTruthy();
    });

    cleanup();
    setupCleanRoute('/my-tasks/task_canva_menu/applicants');
    await waitFor(() => {
      expect(screen.getByText(/Applicants for Design 3 warm-toned Canva/i)).toBeTruthy();
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Accept' })[0]);
    await waitFor(() => {
      expect(screen.getByText('Accepted')).toBeTruthy();
    });

    cleanup();
    setupCleanRoute('/my-tasks');
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Assigned/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('tab', { name: /Assigned/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Mark completed/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /Mark completed/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Mark paid \(simulated\)/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /Mark paid \(simulated\)/i }));
    await waitFor(() => {
      expect(screen.getByText('Paid (simulated)')).toBeTruthy();
    });
  });

  it('allows unverified users to sign out cleanly to fix their email via Change email / Sign out', async () => {
    setupCleanRoute('/signup');

    fireEvent.change(screen.getByLabelText('Full name'), {
      target: { value: 'Kabir Sen' },
    });
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'kabir.typo@test.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'secret123' },
    });
    fireEvent.change(screen.getByLabelText('Date of birth'), {
      target: { value: '1998-04-10' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Check your inbox to verify your email' })
      ).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Change email / Sign out' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Join niva' })).toBeTruthy();
    });
  });

  it('supports Firebase Email+Password login and Forgot password reset flow without any OTP tab', async () => {
    setupCleanRoute('/login');

    expect(screen.queryByRole('tab', { name: /OTP/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Send OTP/i })).toBeNull();

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'meera@niva.demo' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Reset your password' })).toBeTruthy();
    });
    expect(screen.getByLabelText('Email').value).toBe('meera@niva.demo');

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'nobody@niva.test' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    await waitFor(() => {
      expect(
        screen.getByText('No account found with this email address.')
      ).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'meera@niva.demo' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    await waitFor(() => {
      expect(
        screen.getByText(/Password reset link sent to meera@niva\.demo/i)
      ).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Back to log in' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeTruthy();
    });
  });
});
