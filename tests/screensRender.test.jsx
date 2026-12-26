// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
    sessionStorage.clear();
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

    // Category chips removed from Browse bar and moved inside Filters drawer
    expect(screen.queryByRole('tab', { name: 'Painting' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Cleaning' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Open filters' }));
    const categorySelect = screen.getByLabelText('Category');
    expect(categorySelect.textContent).toContain('All Categories');
    expect(categorySelect.textContent).toContain('Painting');
    expect(categorySelect.textContent).toContain('Cleaning');

    fireEvent.change(categorySelect, { target: { value: 'Painting' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply Filters' }));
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
    fireEvent.change(screen.getByLabelText(/Work location/i), {
      target: { value: 'Indiranagar, near 12th Main' },
    });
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

  it('supports Online / Offline / Either mode posting, Browse toggle persistence, dependent State/City filters, and card/detail display', async () => {
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    // Post an Either gig with Rajasthan / Kota / Work Location
    cleanup();
    setupCleanRoute('/tasks/new');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Post a gig' })).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText('Gig title'), {
      target: { value: 'Prepare weekly biology quiz bank' },
    });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Compile 30 multiple choice questions either online or at our study center.' },
    });
    fireEvent.change(screen.getByLabelText('Preferred gig date'), {
      target: { value: '2026-12-20' },
    });
    fireEvent.change(screen.getByLabelText('Amount (INR ₹)'), {
      target: { value: '600' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Either' }));
    expect(screen.getByText(/Can be done over a call or in person/i)).toBeTruthy();

    // Clears prefilled profile state/city to test required inline validation
    fireEvent.change(screen.getByLabelText(/State/i), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post gig' }));
    expect(screen.getByText('Select a state for this gig.')).toBeTruthy();
    expect(screen.getByText(/Enter an area or nearby landmark/i)).toBeTruthy();

    // Switching back to Online hides & clears location without validation errors
    fireEvent.click(screen.getByRole('button', { name: 'Online' }));
    expect(screen.queryByLabelText(/Work location/i)).toBeNull();

    // Switch back to Either and fill Rajasthan -> Kota -> Talwandi
    fireEvent.click(screen.getByRole('button', { name: 'Either' }));
    fireEvent.change(screen.getByLabelText(/State/i), {
      target: { value: 'Rajasthan' },
    });
    fireEvent.change(screen.getByLabelText(/City/i), {
      target: { value: 'Kota' },
    });
    fireEvent.change(screen.getByLabelText(/Work location/i), {
      target: { value: 'Talwandi, near City Mall' },
    });
    fireEvent.click(screen.getByLabelText(/No experience needed/i));
    fireEvent.click(screen.getByLabelText(/Urgent \/ needed today/i));
    fireEvent.click(screen.getByRole('button', { name: 'Post gig' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'My Posted Gigs' })).toBeTruthy();
      expect(screen.getByText('Prepare weekly biology quiz bank')).toBeTruthy();
    });

    // Browse screen: Search + 3D Online only switch + Filters (n) + compact quick chips only
    cleanup();
    setupCleanRoute('/tasks');
    await waitFor(() => {
      expect(screen.getByText('Prepare weekly biology quiz bank')).toBeTruthy();
    });

    // Wide Work Mode bar, inline State/City, Category tabs, and inline Sort are moved into Filters
    expect(screen.queryByRole('group', { name: 'Work mode filter' })).toBeNull();
    expect(screen.queryByLabelText('Filter by state')).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Tutoring' })).toBeNull();
    expect(screen.queryByLabelText('Sort gigs')).toBeNull();

    const onlineSwitch = screen.getByRole('switch', { name: 'Online only' });
    expect(onlineSwitch.getAttribute('aria-checked')).toBe('false');
    expect(screen.getByRole('button', { name: 'Urgent / Today' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Under ₹500' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '₹500+' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'No experience needed' })).toBeTruthy();

    // Card shows Either (Online / Offline) + Kota, Rajasthan, but NOT landmark detail yet
    expect(screen.getAllByText('Either (Online / Offline)').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Kota, Rajasthan').length).toBeGreaterThan(0);
    expect(screen.queryByText('Talwandi, near City Mall')).toBeNull();

    // 3D Online only switch toggles aria-checked and keeps Online + Either gigs visible
    fireEvent.click(onlineSwitch);
    await waitFor(() => {
      expect(
        screen.getByRole('switch', { name: 'Online only' }).getAttribute('aria-checked')
      ).toBe('true');
      expect(screen.getByText('Prepare weekly biology quiz bank')).toBeTruthy();
    });

    // Turn Online only off and open Filters drawer for Quick Filters + Offline + Rajasthan -> Kota + Sort by Highest pay
    fireEvent.click(screen.getByRole('switch', { name: 'Online only' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open filters' }));

    const drawerDialog = screen.getByRole('dialog', { name: 'Filter gigs' });
    const drawer = within(drawerDialog);
    expect(drawerDialog).toBeTruthy();
    expect(drawer.getByLabelText('Category').textContent).toContain('All Categories');
    expect(drawer.getByLabelText('Sort by').textContent).toContain('Highest pay');

    // Quick Filters inside Filters drawer: multi-select + mutual exclusion between Under ₹500 and ₹500+
    const drawerUnder500 = drawer.getByRole('button', { name: 'Under ₹500' });
    const drawerPlus500 = drawer.getByRole('button', { name: '₹500+' });
    const drawerUrgent = drawer.getByRole('button', { name: 'Urgent / Today' });
    const drawerNoExp = drawer.getByRole('button', { name: 'No experience needed' });

    fireEvent.click(drawerUrgent);
    fireEvent.click(drawerUnder500);
    expect(drawerUnder500.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(drawerPlus500);
    expect(drawerPlus500.getAttribute('aria-pressed')).toBe('true');
    expect(drawerUnder500.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(drawerNoExp);
    expect(drawerUrgent.getAttribute('aria-pressed')).toBe('true');
    expect(drawerNoExp.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(drawer.getByRole('button', { name: 'Offline' }));
    fireEvent.change(drawer.getByLabelText('State'), {
      target: { value: 'Rajasthan' },
    });

    const citySelect = drawer.getByLabelText('City');
    expect(citySelect.textContent).toContain('Kota');
    expect(citySelect.textContent).toContain('Jodhpur');
    expect(citySelect.textContent).not.toContain('Bengaluru');

    fireEvent.change(citySelect, { target: { value: 'Kota' } });
    fireEvent.change(drawer.getByLabelText('Sort by'), {
      target: { value: 'highest_pay' },
    });
    fireEvent.click(drawer.getByRole('button', { name: 'Apply Filters' }));

    await waitFor(() => {
      // 3 quick filters (Urgent, ₹500+, No experience) + Offline + Rajasthan + Kota + Sort by = 7
      expect(screen.getByRole('button', { name: 'Open filters' }).textContent).toContain(
        'Filters (7)'
      );
      expect(
        screen.getByRole('button', { name: 'Urgent / Today' }).getAttribute('aria-pressed')
      ).toBe('true');
      expect(
        screen.getByRole('button', { name: '₹500+' }).getAttribute('aria-pressed')
      ).toBe('true');
      expect(
        screen.getByRole('button', { name: 'No experience needed' }).getAttribute('aria-pressed')
      ).toBe('true');
      expect(screen.getByText('Prepare weekly biology quiz bank')).toBeTruthy();
      expect(screen.queryByText(/Bake & pack 40 festive cookie/i)).toBeNull();
    });

    // Bookmark the gig on Browse
    const saveButtons = screen.getAllByRole('button', { name: 'Save gig' });
    fireEvent.click(saveButtons[0]);
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: 'Remove saved gig' }).length).toBeGreaterThan(0);
    });

    // Open gig detail -> shows workLocation -> Back preserves drawer & quick filters
    fireEvent.click(screen.getByText('Prepare weekly biology quiz bank'));
    await waitFor(() => {
      expect(screen.getByText('Talwandi, near City Mall')).toBeTruthy();
    });
    expect(screen.getAllByText('Kota, Rajasthan').length).toBeGreaterThan(0);

    cleanup();
    setupCleanRoute('/tasks');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Open filters' }).textContent).toContain(
        'Filters (7)'
      );
    });

    // Drawer Reset clears both quick filters and location/sort filters at once
    fireEvent.click(screen.getByRole('button', { name: 'Open filters' }));
    const drawerToReset = within(screen.getByRole('dialog', { name: 'Filter gigs' }));
    expect(
      drawerToReset.getByRole('button', { name: 'Urgent / Today' }).getAttribute('aria-pressed')
    ).toBe('true');
    fireEvent.click(drawerToReset.getByRole('button', { name: 'Reset' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Open filters' }).textContent).toBe('Filters');
      expect(
        screen.getByRole('button', { name: 'Urgent / Today' }).getAttribute('aria-pressed')
      ).toBe('false');
    });

    // Filter to Offline + Bikaner via drawer -> triggers smart empty state with Switch to Online gigs & Post a gig
    fireEvent.click(screen.getByRole('button', { name: 'Open filters' }));
    const bikanerDrawer = within(screen.getByRole('dialog', { name: 'Filter gigs' }));
    fireEvent.click(bikanerDrawer.getByRole('button', { name: 'Offline' }));
    fireEvent.change(bikanerDrawer.getByLabelText('State'), {
      target: { value: 'Rajasthan' },
    });
    fireEvent.change(bikanerDrawer.getByLabelText('City'), {
      target: { value: 'Bikaner' },
    });
    fireEvent.click(bikanerDrawer.getByRole('button', { name: 'Apply Filters' }));

    await waitFor(() => {
      expect(screen.getByText('No matching offline gigs right now')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Switch to Online gigs' })).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Post a gig' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Clear filters' })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Switch to Online gigs' }));
    await waitFor(() => {
      expect(
        screen.getByRole('switch', { name: 'Online only' }).getAttribute('aria-checked')
      ).toBe('true');
      expect(screen.getByText('Prepare weekly biology quiz bank')).toBeTruthy();
    });

    // Profile links Saved Gigs (1) directly to My Applications -> Saved tab
    cleanup();
    setupCleanRoute('/profile/user_worker_ananya');
    await waitFor(() => {
      expect(screen.getByText('Saved Gigs')).toBeTruthy();
      expect(screen.getByRole('link', { name: /Saved Gigs \(1\)/i })).toBeTruthy();
    });

    // My Applications hosts Applied | Saved tabs; own bookmarked gig can be removed -> empty state with Browse gigs
    cleanup();
    setupCleanRoute('/my-applications?tab=saved');
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Applied \(2\)/i })).toBeTruthy();
      expect(screen.getByRole('tab', { name: /Saved \(1\)/i })).toBeTruthy();
      expect(screen.getByText('Prepare weekly biology quiz bank')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Remove saved gig' }));
    await waitFor(() => {
      expect(screen.getByText('No saved gigs yet')).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Browse gigs' })).toBeTruthy();
    });

    // Click "Browse gigs", bookmark another poster's open gig, and use one-tap Apply now directly from Saved tab
    fireEvent.click(screen.getByRole('link', { name: 'Browse gigs' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Search gigs')).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText('Search gigs'), {
      target: { value: 'Storybook reading' },
    });
    await waitFor(() => {
      expect(screen.getByText('Storybook reading & pronunciation practice for Grade 3')).toBeTruthy();
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Save gig' })[0]);

    cleanup();
    setupCleanRoute('/my-applications?tab=saved');
    await waitFor(() => {
      expect(screen.getByText('Storybook reading & pronunciation practice for Grade 3')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Apply now' })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Apply now' }));
    await waitFor(() => {
      expect(screen.getByText(/Application submitted!/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('tab', { name: /Applied \(3\)/i }));
    await waitFor(() => {
      expect(screen.getByText('Storybook reading & pronunciation practice for Grade 3')).toBeTruthy();
    });
  });
});
