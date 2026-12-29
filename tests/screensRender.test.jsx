// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { __resetInstallPromptForTests } from '../src/hooks/useInstallPrompt';
import { __resetModalBehaviorForTests } from '../src/hooks/useModalBehavior';
import { loadDemoDb, resetDemoDb } from '../src/services/demoStore';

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
    __resetInstallPromptForTests();
    __resetModalBehaviorForTests();
  });

  afterEach(() => {
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.classList.remove('dark');
    globalThis.fetch = ORIGINAL_FETCH;
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    cleanup();
  });

  it('renders Landing, Safety, Coming Soon (in footer & /coming-soon), and 404 (*)', () => {
    setupCleanRoute('/');
    expect(screen.getByText('Work that fits your life.')).toBeTruthy();
    expect(screen.getByText(/niva · Work that fits your life/i)).toBeTruthy();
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
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeTruthy();
    expect(
      screen.getByText('This gig or link may have been moved or removed.')
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Back to Browse' })).toBeTruthy();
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
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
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

    // Both Posted and Applied tabs are accessible in top navigation (Safety & Log out live in Profile / Footer)
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('link', { name: 'Posted' })).toBeTruthy();
    expect(within(header).getByRole('link', { name: 'Applied' })).toBeTruthy();
    expect(within(header).queryByRole('link', { name: 'Safety' })).toBeNull();
    expect(within(header).queryByRole('button', { name: 'Log out' })).toBeNull();

    await waitFor(() => {
      expect(screen.getByText('Create & review Class 5 Hindi vocabulary flashcards')).toBeTruthy();
    });

    // Browse cards render icon-only Verified/Unverified icons with tooltips (no text or (i) button)
    expect(screen.getAllByTitle('Verified email').length).toBeGreaterThan(0);
    expect(screen.getAllByTitle('Unverified email').length).toBeGreaterThan(0);
    expect(
      screen.queryByRole('button', { name: /Potential risk info for unverified profile/i })
    ).toBeNull();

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
    const infoBtn = screen.getByRole('button', {
      name: /Potential risk info for unverified profile/i,
    });
    fireEvent.click(infoBtn);
    expect(screen.getByText(/Potential risks \(Unverified\):/i)).toBeTruthy();
    expect(screen.getByText('Your gig dashboard')).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'My Posted Gigs' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'My Applications' }).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Future scope/i)).toBeNull();
    expect(screen.getByText('Coming Soon')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Account' })).toBeNull();
    expect(screen.queryByText(/Private UPI ID:/i)).toBeNull();
    expect(screen.queryByLabelText('Profile statistics')).toBeNull();
    expect(screen.queryByText(/completed · .* paid/i)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Safety guide' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Log out' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(
      within(screen.getByRole('dialog', { name: 'Settings' })).getByRole(
        'button',
        { name: 'Log out' }
      )
    ).toBeTruthy();
  });

  it('lets a single account both post gigs and apply to others while hiding Apply on own gigs', async () => {
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    // Category tabs and horizontal quick-filter row are removed from main Browse header
    expect(screen.queryByRole('tab', { name: 'Painting' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Cleaning' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Urgent / Today' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Open filters' }));
    const categoryDrawer = within(screen.getByRole('dialog', { name: 'Filter gigs' }));
    expect(categoryDrawer.getByRole('button', { name: 'Painting' })).toBeTruthy();
    expect(categoryDrawer.getByRole('button', { name: 'Cleaning' })).toBeTruthy();

    fireEvent.click(categoryDrawer.getByRole('button', { name: 'Painting' }));
    fireEvent.click(categoryDrawer.getByRole('button', { name: 'Apply Filters' }));
    await waitFor(() => {
      expect(screen.getByText(/Hand-paint 2 wooden table-top welcome signs/i)).toBeTruthy();
    });

    // Same user ("Ananya") can navigate directly to Post a gig
    cleanup();
    setupCleanRoute('/tasks/new');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Post a gig' })).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'Clean café patio benches and windows' },
    });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Wipe wooden benches and sweep front courtyard before 11 AM.' },
    });
    fireEvent.change(screen.getByLabelText('Category'), {
      target: { value: 'Cleaning' },
    });
    fireEvent.change(screen.getByLabelText('Date'), {
      target: { value: '2027-01-05' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Offline' }));
    fireEvent.change(screen.getByLabelText('Area'), {
      target: { value: 'Indiranagar, near 12th Main' },
    });
    fireEvent.change(screen.getByLabelText('Amount (₹)'), {
      target: { value: '450' },
    });
    fireEvent.change(screen.getByLabelText(/Reference photos/i), {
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
      expect(screen.getByRole('button', { name: /Mark as Completed/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /Mark as Completed/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Mark as Paid/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /Mark as Paid/i }));
    await waitFor(() => {
      expect(screen.getByText('Paid by poster')).toBeTruthy();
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

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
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

    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'Prepare weekly biology quiz bank' },
    });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Compile 30 multiple choice questions either online or at our study center.' },
    });
    fireEvent.change(screen.getByLabelText('Date'), {
      target: { value: '2027-01-03' },
    });
    fireEvent.change(screen.getByLabelText('Amount (₹)'), {
      target: { value: '600' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Either' }));

    // Clears prefilled profile state/city to test required inline validation
    fireEvent.change(screen.getByLabelText(/State/i), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post gig' }));
    expect(screen.getByText('Select a state for this gig.')).toBeTruthy();
    expect(screen.getByText(/Enter an area or nearby landmark/i)).toBeTruthy();

    // Switching back to Online hides & clears location without validation errors
    fireEvent.click(screen.getByRole('button', { name: 'Online' }));
    expect(screen.queryByLabelText('Area')).toBeNull();

    // Switch back to Either and fill Rajasthan -> Kota -> Talwandi
    fireEvent.click(screen.getByRole('button', { name: 'Either' }));
    fireEvent.change(screen.getByLabelText(/State/i), {
      target: { value: 'Rajasthan' },
    });
    fireEvent.change(screen.getByLabelText(/City/i), {
      target: { value: 'Kota' },
    });
    fireEvent.change(screen.getByLabelText('Area'), {
      target: { value: 'Talwandi, near City Mall' },
    });
    fireEvent.click(screen.getByLabelText(/No experience needed/i));
    fireEvent.click(screen.getByLabelText(/Urgent today/i));
    fireEvent.click(screen.getByRole('button', { name: 'Post gig' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'My Posted Gigs' })).toBeTruthy();
      expect(screen.getByText('Prepare weekly biology quiz bank')).toBeTruthy();
    });

    // Browse screen: super clean header — Search bar + Online only switch + Filters (n) ONLY
    cleanup();
    setupCleanRoute('/tasks');
    await waitFor(() => {
      expect(screen.getByText('Prepare weekly biology quiz bank')).toBeTruthy();
    });

    // Horizontal quick-filter bar, category tabs, inline State/City, and inline Sort are all moved inside Filters
    expect(screen.queryByRole('toolbar', { name: 'Quick filters' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Urgent / Today' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Under ₹500' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Work mode filter' })).toBeNull();
    expect(screen.queryByLabelText('Filter by state')).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Tutoring' })).toBeNull();
    expect(screen.queryByLabelText('Sort gigs')).toBeNull();

    const onlineSwitch = screen.getByRole('switch', { name: 'Online only' });
    expect(onlineSwitch.getAttribute('aria-checked')).toBe('false');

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

    // Turn Online only off and test all Filters drawer sections together
    fireEvent.click(screen.getByRole('switch', { name: 'Online only' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open filters' }));

    const drawerDialog = screen.getByRole('dialog', { name: 'Filter gigs' });
    const drawer = within(drawerDialog);
    expect(drawerDialog).toBeTruthy();

    // 1. Multi-select Categories (Tutoring + Design)
    const tutoringChip = drawer.getByRole('button', { name: 'Tutoring' });
    const designChip = drawer.getByRole('button', { name: 'Design' });
    fireEvent.click(tutoringChip);
    fireEvent.click(designChip);
    expect(tutoringChip.getAttribute('aria-pressed')).toBe('true');
    expect(designChip.getAttribute('aria-pressed')).toBe('true');

    // 2. Multi-date picker + removable chips + Weekend only pill
    const datePicker = drawer.getByLabelText('Select specific dates');
    fireEvent.change(datePicker, { target: { value: '2027-01-03' } });
    fireEvent.change(datePicker, { target: { value: '2027-01-04' } });
    fireEvent.change(datePicker, { target: { value: '2027-01-05' } });
    expect(drawer.getByRole('button', { name: 'Remove date 2027-01-03' })).toBeTruthy();
    expect(drawer.getByRole('button', { name: 'Remove date 2027-01-04' })).toBeTruthy();
    fireEvent.click(drawer.getByRole('button', { name: 'Remove date 2027-01-05' }));
    expect(drawer.queryByRole('button', { name: 'Remove date 2027-01-05' })).toBeNull();

    const weekendBtn = drawer.getByRole('button', { name: 'Weekend only' });
    fireEvent.click(weekendBtn);
    expect(weekendBtn.getAttribute('aria-pressed')).toBe('true');

    // 3. Minimum pay pills (single-select, tap active again to clear)
    const pay500 = drawer.getByRole('button', { name: '₹500+' });
    const pay1000 = drawer.getByRole('button', { name: '₹1,000+' });
    expect(drawer.getByRole('button', { name: '₹2,000+' })).toBeTruthy();
    expect(drawer.getByRole('button', { name: '₹5,000+' })).toBeTruthy();
    fireEvent.click(pay1000);
    expect(pay1000.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(pay1000);
    expect(pay1000.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(pay500);
    expect(pay500.getAttribute('aria-pressed')).toBe('true');

    // 4. Timing pills (Urgent vs Flexible)
    const flexibleBtn = drawer.getByRole('button', { name: 'Flexible' });
    const urgentBtn = drawer.getByRole('button', { name: 'Urgent' });
    fireEvent.click(flexibleBtn);
    expect(flexibleBtn.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(urgentBtn);
    expect(urgentBtn.getAttribute('aria-pressed')).toBe('true');
    expect(flexibleBtn.getAttribute('aria-pressed')).toBe('false');

    // 5. Experience pills (Beginner vs Experienced)
    const noExpBtn = drawer.getByRole('button', {
      name: 'Beginner',
    });
    expect(drawer.getByRole('button', { name: 'Experienced' })).toBeTruthy();
    fireEvent.click(noExpBtn);
    expect(noExpBtn.getAttribute('aria-pressed')).toBe('true');

    // 6. Work mode + State + City + Sort by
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
      // 2 categories + 2 dates + weekend + minPay + urgency + experience + workMode + state + city + sort = 12
      expect(screen.getByRole('button', { name: 'Open filters' }).textContent).toContain(
        'Filters (12)'
      );
      expect(screen.getByText('Prepare weekly biology quiz bank')).toBeTruthy();
      expect(screen.queryByText(/Bake & pack 40 festive cookie/i)).toBeNull();
    });

    // Bookmark the gig on Browse
    const saveButtons = screen.getAllByRole('button', { name: 'Save gig' });
    fireEvent.click(saveButtons[0]);
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: 'Remove saved gig' }).length).toBeGreaterThan(0);
    });

    // Open gig detail -> shows workLocation -> Back preserves drawer filters
    fireEvent.click(screen.getByText('Prepare weekly biology quiz bank'));
    await waitFor(() => {
      expect(screen.getByText('Talwandi, near City Mall')).toBeTruthy();
    });
    expect(screen.getAllByText('Kota, Rajasthan').length).toBeGreaterThan(0);

    cleanup();
    setupCleanRoute('/tasks');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Open filters' }).textContent).toContain(
        'Filters (12)'
      );
    });

    // Drawer Reset clears all selected categories, dates, weekend, pay, urgency, experience, location, and sort
    fireEvent.click(screen.getByRole('button', { name: 'Open filters' }));
    const drawerToReset = within(screen.getByRole('dialog', { name: 'Filter gigs' }));
    expect(
      drawerToReset.getByRole('button', { name: 'Tutoring' }).getAttribute('aria-pressed')
    ).toBe('true');
    expect(
      drawerToReset.getByRole('button', { name: 'Weekend only' }).getAttribute('aria-pressed')
    ).toBe('true');
    fireEvent.click(drawerToReset.getByRole('button', { name: 'Reset' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Open filters' }).textContent).toBe('Filters');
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

    // Profile links Saved gigs (1) directly from My Applications card to My Applications -> Saved tab (no separate Saved Gigs card)
    cleanup();
    setupCleanRoute('/profile/user_worker_ananya');
    await waitFor(() => {
      expect(screen.queryByText('Saved Gigs')).toBeNull();
      expect(screen.getByRole('link', { name: /Saved gigs \(1\)/i })).toBeTruthy();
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

  it('supports 3-step completion tracker, two-way quick-tag reviews, exactAddress privacy, card reporting, guardian notice, and single similar-gig reference', async () => {
    // 1. Poster (Meera) posts an Offline "Other" gig with public neighborhood + private exactAddress
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Meera (Verified)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    cleanup();
    setupCleanRoute('/tasks/new');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Post a gig' })).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'Catalog neighborhood magazine shelf' },
    });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Sort and index 60 back-issue magazines at our reading room.' },
    });
    fireEvent.change(screen.getByLabelText('Category'), {
      target: { value: 'Other' },
    });
    fireEvent.change(screen.getByLabelText('Date'), {
      target: { value: '2027-01-06' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Offline' }));
    fireEvent.change(screen.getByLabelText(/State/i), {
      target: { value: 'Karnataka' },
    });
    fireEvent.change(screen.getByLabelText(/City/i), {
      target: { value: 'Bengaluru' },
    });
    fireEvent.change(screen.getByLabelText('Area'), {
      target: { value: 'Indiranagar 12th Main' },
    });
    fireEvent.change(screen.getByLabelText(/Exact address/i), {
      target: { value: 'Flat 4B, Lotus Enclave, Gate 2' },
    });
    fireEvent.change(screen.getByLabelText('Amount (₹)'), {
      target: { value: '500' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Post gig' }));

    await waitFor(() => {
      expect(screen.getByText('Catalog neighborhood magazine shelf')).toBeTruthy();
    });

    // 2. Switch to worker (Ananya) -> Browse hides exactAddress, exposes Report gig on card
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByText('Catalog neighborhood magazine shelf')).toBeTruthy();
    });

    expect(screen.getAllByText('12+').length).toBeGreaterThan(0);
    expect(screen.queryByText('Safe 12+ · Guidance')).toBeNull();
    expect(screen.queryByText('Flat 4B, Lotus Enclave, Gate 2')).toBeNull();
    // Browse cards omit exact-address note while keeping all 4 action icons (Share, WhatsApp, Report, Save)
    expect(screen.queryByText('Exact address revealed after acceptance.')).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Share gig' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'Share to WhatsApp' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Save gig' }).length).toBeGreaterThan(0);

    // Report gig modal directly from Browse card
    const reportBtns = screen.getAllByRole('button', { name: 'Report gig' });
    fireEvent.click(reportBtns[0]);
    const reportDialog = within(screen.getByRole('dialog', { name: 'Report gig' }));
    fireEvent.change(reportDialog.getByLabelText('Reason'), {
      target: { value: 'Spam / fake' },
    });
    fireEvent.change(reportDialog.getByLabelText(/What happened\?/i), {
      target: { value: 'Checking lightweight card report modal.' },
    });
    fireEvent.click(reportDialog.getByRole('button', { name: 'Submit report' }));
    await waitFor(() => {
      expect(
        screen.getAllByText(/Report submitted\. Thank you for helping keep Niva safe\./i)
          .length
      ).toBeGreaterThan(0);
    });

    // 3. Open Gig Detail: private exactAddress stays hidden pre-acceptance, exact-address note & guardian notice visible
    fireEvent.click(screen.getByText('Catalog neighborhood magazine shelf'));
    await waitFor(() => {
      expect(
        screen.getAllByText(
          'If you are under 18, guardian consent is required before accepting in-person work.'
        ).length
      ).toBeGreaterThan(0);
    });
    expect(screen.getAllByText('12+').length).toBeGreaterThan(0);
    expect(screen.queryByText('Safe 12+ · Guidance')).toBeNull();
    expect(screen.queryByText('Flat 4B, Lotus Enclave, Gate 2')).toBeNull();
    expect(screen.getByText('Exact address revealed after acceptance.')).toBeTruthy();

    const refSelect = screen.getByLabelText(/Attach similar past gig/i);
    expect(refSelect.textContent).toContain('Proofread 10-page neighborhood newsletter PDF');
    fireEvent.change(refSelect, { target: { value: 'task_poster_proofread' } });
    fireEvent.change(screen.getByLabelText('Short intro note'), {
      target: { value: 'Happy to index your magazine shelf this Sunday!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() => {
      expect(screen.getByText('Your application')).toBeTruthy();
    });

    // 4. Poster (Meera) opens Applicants -> sees single Attached similar gig (title + category + tags), Accepts, Marks as Completed, Reviews with quick tags
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Meera (Verified)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    cleanup();
    setupCleanRoute('/my-tasks');
    await waitFor(() => {
      expect(screen.getByText('Catalog neighborhood magazine shelf')).toBeTruthy();
    });
    fireEvent.click(screen.getAllByRole('link', { name: /View applicants/i })[0]);

    await waitFor(() => {
      expect(screen.getByText('Attached similar gig')).toBeTruthy();
      expect(screen.getByText('Proofread 10-page neighborhood newsletter PDF')).toBeTruthy();
      expect(screen.getByText('On time')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Mark as Completed' })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Mark as Completed' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Leave a review' })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Leave a review' }));

    const posterRevDialog = within(screen.getByRole('dialog', { name: 'Leave a review' }));
    // No clickable quick-tag chips — free-text input with placeholder only
    expect(posterRevDialog.queryByRole('button', { name: 'On time' })).toBeNull();
    expect(posterRevDialog.queryByRole('button', { name: 'Fair pay' })).toBeNull();
    expect(posterRevDialog.queryByRole('button', { name: 'Polite' })).toBeNull();
    const posterTagInput = posterRevDialog.getByLabelText(/Quick tags/i);
    expect(posterTagInput.getAttribute('placeholder')).toBe(
      'e.g., On time, polite, fair pay'
    );
    fireEvent.change(posterTagInput, {
      target: { value: 'Fair pay, Polite,' },
    });
    fireEvent.click(posterRevDialog.getByRole('button', { name: 'Submit review' }));
    await waitFor(() => {
      expect(screen.getByText('Reviewed')).toBeTruthy();
    });

    // 5. Worker (Ananya) sees 3-step tracker (Applied/Accepted/Completed), revealed exactAddress, and leaves review on Poster
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    cleanup();
    setupCleanRoute('/my-applications');
    await waitFor(() => {
      expect(screen.getByText(/Exact address: Flat 4B, Lotus Enclave, Gate 2/i)).toBeTruthy();
      expect(screen.getAllByText('Applied').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Accepted').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Completed').length).toBeGreaterThan(0);
    });

    const leaveRevButtons = screen.getAllByRole('button', { name: 'Leave a review' });
    fireEvent.click(leaveRevButtons[0]);
    const workerRevDialog = within(screen.getByRole('dialog', { name: 'Leave a review' }));
    const workerTagInput = workerRevDialog.getByLabelText(/Quick tags/i);
    fireEvent.change(workerTagInput, { target: { value: 'Clear instructions' } });
    fireEvent.keyDown(workerTagInput, { key: 'Enter', code: 'Enter' });
    fireEvent.click(workerRevDialog.getByRole('button', { name: 'Submit review' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Leave a review' })).toBeNull();
    });

    // Profile displays top tags & average rating cleanly
    cleanup();
    setupCleanRoute('/profile/user_poster_meera');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Meera Nair' })).toBeTruthy();
      expect(screen.getAllByText('Clear instructions').length).toBeGreaterThan(0);
    });
  });

  it('upgrades My Posted Gigs with empty state CTA, pending badges, Edit, Pause/Reopen, and Duplicate gig', async () => {
    // User with 0 posted gigs sees friendly empty state with "Post your first gig"
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    cleanup();
    setupCleanRoute('/my-tasks');
    await waitFor(() => {
      expect(screen.getByText('No posted gigs yet')).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Post your first gig' })).toBeTruthy();
    });

    // Switch to Meera -> My Posted Gigs shows Open/Assigned/Paused-Closed/Completed + pending applicant badge + quick actions
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Meera (Verified)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    cleanup();
    setupCleanRoute('/my-tasks');
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Open/i })).toBeTruthy();
      expect(screen.getByRole('tab', { name: /Assigned/i })).toBeTruthy();
      expect(screen.getByRole('tab', { name: /Closed/i })).toBeTruthy();
      expect(screen.getByRole('tab', { name: /Completed/i })).toBeTruthy();
      expect(screen.getByText('3 new applicants')).toBeTruthy();
    });

    // Edit a posted gig -> pre-filled and updates directly
    const editLinks = screen.getAllByRole('link', { name: 'Edit' });
    fireEvent.click(editLinks[0]);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Edit gig' })).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText('Amount (₹)'), {
      target: { value: '950' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'My Posted Gigs' })).toBeTruthy();
      expect(screen.getAllByText('₹950').length).toBeGreaterThan(0);
    });

    // Close -> moves to Closed tab -> Reopen brings back to Open
    const pauseButtons = screen.getAllByRole('button', { name: 'Close' });
    fireEvent.click(pauseButtons[0]);
    await waitFor(() => {
      expect(screen.getByText(/Gig paused and hidden from public Browse Gigs\./i)).toBeTruthy();
      expect(screen.getByRole('tab', { name: /Closed \(1\)/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('tab', { name: /Closed \(1\)/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Reopen' })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reopen' }));
    await waitFor(() => {
      expect(screen.getByText(/Gig reopened and visible on Browse Gigs\./i)).toBeTruthy();
      expect(screen.getByRole('tab', { name: /Closed \(0\)/i })).toBeTruthy();
    });

    // Switch back to Open -> Duplicate gig opens pre-filled draft and creates a fresh Open gig
    fireEvent.click(screen.getByRole('tab', { name: /Open/i }));
    await waitFor(() => {
      expect(screen.getAllByRole('link', { name: 'Duplicate gig' }).length).toBeGreaterThan(0);
    });
    fireEvent.click(screen.getAllByRole('link', { name: 'Duplicate gig' })[0]);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Duplicate gig' })).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'Recurring weekly community helper' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Post gig' }));
    await waitFor(() => {
      expect(screen.getByText('Recurring weekly community helper')).toBeTruthy();
    });

    // In-App Notifications: Ananya applies -> Meera sees bell badge, opens dropdown, navigates straight to Applicants
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Notifications' })).toBeTruthy();
    });

    cleanup();
    setupCleanRoute('/tasks');
    await waitFor(() => {
      expect(screen.getByLabelText('Search gigs')).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText('Search gigs'), {
      target: { value: 'Recurring weekly community helper' },
    });
    await waitFor(() => {
      expect(screen.getByText('Recurring weekly community helper')).toBeTruthy();
    });
    fireEvent.click(screen.getByText('Recurring weekly community helper'));
    await waitFor(() => {
      expect(screen.getByLabelText('Short intro note')).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText('Short intro note'), {
      target: { value: 'I would love to help with this recurring task!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() => {
      expect(screen.getByText('Your application')).toBeTruthy();
    });

    // Log in as Meera -> bell shows "Notifications (1 unread)" -> click notification opens Applicants
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Meera (Verified)' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Notifications (1 unread)' })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Notifications (1 unread)' }));
    const notifDialog = within(screen.getByRole('dialog', { name: 'Notifications' }));
    expect(notifDialog.getByText('New applicant on your gig')).toBeTruthy();
    expect(notifDialog.getByText(/Someone applied to Recurring weekly community helper/i)).toBeTruthy();
    expect(notifDialog.getByRole('button', { name: 'Mark all as read' })).toBeTruthy();

    fireEvent.click(notifDialog.getByText(/Someone applied to Recurring weekly community helper/i));
    await waitFor(() => {
      expect(
        screen.getByText(/Applicants for Recurring weekly community helper/i)
      ).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Notifications' })).toBeTruthy();
    });

    // Accept & Complete -> Ananya receives 2 unread notifications, clicks Mark all as read cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Mark as Completed' })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Mark as Completed' }));

    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Notifications (2 unread)' })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Notifications (2 unread)' }));
    const workerNotifs = within(screen.getByRole('dialog', { name: 'Notifications' }));
    expect(workerNotifs.getByText('Gig marked completed')).toBeTruthy();
    expect(workerNotifs.getByText('Application accepted')).toBeTruthy();

    fireEvent.click(workerNotifs.getByRole('button', { name: 'Mark all as read' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Notifications' })).toBeTruthy();
    });
  });

  it('supports optional Payment Mode, private UPI ID reveal on acceptance, UPI deep link, Copy UPI ID, and two-way payment confirmation', async () => {
    // 1. Worker (Ananya) saves her private UPI ID on Edit Profile
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    cleanup();
    setupCleanRoute('/profile/edit');
    await waitFor(() => {
      expect(screen.getByLabelText(/UPI ID \(optional, private\)/i)).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText(/UPI ID \(optional, private\)/i), {
      target: { value: 'ananya@ybl' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Ananya Verma' })).toBeTruthy();
    });
    expect(screen.queryByText(/ananya@ybl/i)).toBeNull();
    const { getPrivateUpiId } = await import('../src/services/userService');
    expect(await getPrivateUpiId('user_worker_ananya')).toBe('ananya@ybl');

    // 2. Poster (Meera) cannot see Ananya's UPI ID on public profile or pending application, and can choose Payment Mode
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Meera (Verified)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    cleanup();
    setupCleanRoute('/profile/user_worker_ananya');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Ananya Verma' })).toBeTruthy();
    });
    expect(screen.queryByText('ananya@ybl')).toBeNull();

    cleanup();
    setupCleanRoute('/tasks/new');
    await waitFor(() => {
      expect(screen.getByRole('group', { name: 'Payment mode' })).toBeTruthy();
    });
    expect(
      screen.getByRole('button', { name: 'UPI' }).getAttribute('aria-pressed')
    ).toBe('true');
    expect(screen.queryByRole('button', { name: 'UPI after completion' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'Create flyer price tag cards' },
    });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Design 10 small Canva product tags with clean typography.' },
    });
    fireEvent.change(screen.getByLabelText('Date'), {
      target: { value: '2027-01-06' },
    });
    fireEvent.change(screen.getByLabelText('Amount (₹)'), {
      target: { value: '500' },
    });
    fireEvent.click(screen.getByLabelText(/Offer advance payment/i));
    expect(screen.getByLabelText('Advance %').value).toBe('50');
    expect(screen.getByText('₹250 advance')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Post gig' }));
    await waitFor(() => {
      expect(screen.getByText('Create flyer price tag cards')).toBeTruthy();
    });

    // 3. Ananya applies -> pending view does NOT leak UPI ID -> Meera accepts -> Pay ₹500 via UPI link + Copy UPI ID appear
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByText('Create flyer price tag cards')).toBeTruthy();
    });
    fireEvent.click(screen.getByText('Create flyer price tag cards'));
    await waitFor(() => {
      expect(screen.getByText(/UPI · 50% advance/i)).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText('Short intro note'), {
      target: { value: 'Happy to create clean flyer tags today!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() => {
      expect(screen.getByText('Your application')).toBeTruthy();
    });

    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Meera (Verified)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });
    cleanup();
    setupCleanRoute('/my-tasks');
    await waitFor(() => {
      expect(screen.getByText('Create flyer price tag cards')).toBeTruthy();
    });
    fireEvent.click(screen.getAllByRole('link', { name: /View applicants/i })[0]);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Accept' })).toBeTruthy();
    });
    // Private UPI ID stays hidden while pending
    expect(screen.queryByText('ananya@ybl')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    await waitFor(() => {
      expect(screen.getByText('ananya@ybl')).toBeTruthy();
      const payLink = screen.getByRole('link', { name: /Pay ₹500 via UPI/i });
      expect(payLink.getAttribute('href')).toContain(
        'upi://pay?pa=ananya@ybl&pn=Ananya%20Verma&am=500&cu=INR'
      );
      expect(screen.getByRole('button', { name: 'Copy UPI ID' })).toBeTruthy();
    });

    // 4. Ananya clicks "I've completed the work" -> Meera sees notification/done -> clicks "Mark as Paid" -> Ananya confirms -> Paid ✓
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });
    cleanup();
    setupCleanRoute('/my-applications');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: "I've completed the work" })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: "I've completed the work" }));
    await waitFor(() => {
      expect(screen.getByText(/You marked this work completed/i)).toBeTruthy();
    });

    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Meera (Verified)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });
    cleanup();
    setupCleanRoute('/my-tasks');
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Assigned/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('tab', { name: /Assigned/i }));
    await waitFor(() => {
      expect(screen.getByText(/Ananya Verma marked this work completed\./i)).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Mark as Paid' })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Mark as Paid' }));
    await waitFor(() => {
      expect(screen.getByText('Paid by poster')).toBeTruthy();
    });

    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });
    cleanup();
    setupCleanRoute('/my-applications');
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Confirm Payment Received' })
      ).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Payment Received' }));
    await waitFor(() => {
      expect(screen.getAllByText('Paid ✓').length).toBeGreaterThan(0);
    });
  });

  it('posts an online work-from-home gig with physical pickup, filters it cleanly, and keeps exact address hidden until accepted', async () => {
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Meera (Verified)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    // Post an Online gig with physical pickup option
    cleanup();
    setupCleanRoute('/tasks/new');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Post a gig' })).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'Paint watercolor event poster' },
    });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: {
        value: 'Hand-paint an A3 watercolor welcome board at home for our stall.',
      },
    });
    fireEvent.change(screen.getByLabelText('Date'), {
      target: { value: '2027-01-06' },
    });

    // Online is selected by default; toggle physical handoff ON
    const handoffCheckbox = screen.getByLabelText(
      /Includes pickup or delivery/i
    );
    fireEvent.click(handoffCheckbox);

    await waitFor(() => {
      expect(
        screen.getByRole('group', { name: 'Pickup or delivery option' })
      ).toBeTruthy();
      expect(screen.getByLabelText(/State/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Poster picks up' }));
    fireEvent.change(screen.getByLabelText(/State/i), {
      target: { value: 'Rajasthan' },
    });
    fireEvent.change(screen.getByLabelText(/^City/i), {
      target: { value: 'Kota' },
    });
    fireEvent.change(screen.getByLabelText('Area'), {
      target: { value: 'Talwandi, near City Mall' },
    });
    fireEvent.change(screen.getByLabelText(/Exact address/i), {
      target: { value: 'House 77, Mahaveer Nagar' },
    });
    fireEvent.change(screen.getByLabelText('Amount (₹)'), {
      target: { value: '450' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Post gig' }));

    await waitFor(() => {
      expect(screen.getByText('Paint watercolor event poster')).toBeTruthy();
    });

    // Check Browse card display & Pickup / Delivery drawer filter without extra header buttons
    cleanup();
    setupCleanRoute('/tasks');
    await waitFor(() => {
      expect(screen.getByText('Paint watercolor event poster')).toBeTruthy();
    });
    expect(screen.getByText('Online / From Home · Pickup · Kota')).toBeTruthy();
    expect(screen.queryByText('House 77, Mahaveer Nagar')).toBeNull();

    // Open Filters drawer -> select Pickup / Delivery -> Apply
    fireEvent.click(screen.getByRole('button', { name: /Filters/i }));
    await waitFor(() => {
      expect(
        screen.getByRole('dialog', { name: 'Filter gigs' })
      ).toBeTruthy();
    });
    const drawer = screen.getByRole('dialog', { name: 'Filter gigs' });
    fireEvent.click(within(drawer).getByRole('checkbox', { name: /Physical handoff/i }));
    fireEvent.click(within(drawer).getByRole('button', { name: 'Apply Filters' }));

    await waitFor(() => {
      expect(screen.getByText('Paint watercolor event poster')).toBeTruthy();
      expect(screen.getByText('Filters (1)')).toBeTruthy();
    });

    // Switch Online only ON -> Online + physical handoff gig remains visible
    fireEvent.click(screen.getByRole('switch', { name: 'Online only' }));
    await waitFor(() => {
      expect(screen.getByText('Paint watercolor event poster')).toBeTruthy();
    });

    // Log in as Ananya -> view Detail before applying -> see handoff note + area, NOT exact address
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    fireEvent.click(screen.getByText('Paint watercolor event poster'));
    await waitFor(() => {
      expect(
        screen.getByText(/Poster picks up the finished item from the helper\./i)
      ).toBeTruthy();
      expect(screen.getByText('Talwandi, near City Mall')).toBeTruthy();
      expect(screen.getByText('Exact address revealed after acceptance.')).toBeTruthy();
      expect(screen.queryByText('House 77, Mahaveer Nagar')).toBeNull();
    });
  });

  it('unlocks 1-to-1 Gig Chat only after acceptance for both poster and worker and updates messages live', async () => {
    // 1. Meera posts an open gig
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Meera (Verified)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    cleanup();
    setupCleanRoute('/tasks/new');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Post a gig' })).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'Organize digital recipe PDF' },
    });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Format 15 family recipes into one neat PDF.' },
    });
    fireEvent.change(screen.getByLabelText('Date'), {
      target: { value: '2027-01-06' },
    });
    fireEvent.change(screen.getByLabelText('Amount (₹)'), {
      target: { value: '500' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Post gig' }));
    await waitFor(() => {
      expect(screen.getByText('Organize digital recipe PDF')).toBeTruthy();
    });

    // 2. Ananya applies -> pending status hides Chat button
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByText('Organize digital recipe PDF')).toBeTruthy();
    });
    fireEvent.click(screen.getByText('Organize digital recipe PDF'));
    await waitFor(() => {
      expect(screen.getByLabelText('Short intro note')).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText('Short intro note'), {
      target: { value: 'I can format the PDF with clean headings today.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() => {
      expect(screen.getByText('Your application')).toBeTruthy();
    });

    cleanup();
    setupCleanRoute('/my-applications');
    await waitFor(() => {
      expect(screen.getByText('Organize digital recipe PDF')).toBeTruthy();
    });
    const pendingWorkerCard = screen
      .getByText('Organize digital recipe PDF')
      .closest('.niva-card');
    expect(within(pendingWorkerCard).queryByRole('button', { name: 'Chat' })).toBeNull();

    // 3. Meera opens Applicants -> pending shows no Chat -> accepts Ananya -> Chat unlocks -> sends message via Enter
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Meera (Verified)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });
    cleanup();
    setupCleanRoute('/my-tasks');
    await waitFor(() => {
      expect(screen.getByText('Organize digital recipe PDF')).toBeTruthy();
    });
    fireEvent.click(screen.getAllByRole('link', { name: /View applicants/i })[0]);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Accept' })).toBeTruthy();
    });
    expect(screen.queryByRole('button', { name: 'Chat' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Chat' })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Chat' }));
    const chatDialog = await screen.findByRole('dialog', {
      name: 'Chat with Ananya Verma',
    });
    expect(within(chatDialog).getByText('Organize digital recipe PDF')).toBeTruthy();

    const msgInput = within(chatDialog).getByLabelText('Message');
    fireEvent.change(msgInput, {
      target: { value: 'Hi Ananya, please include a table of contents!' },
    });
    fireEvent.keyDown(msgInput, { key: 'Enter', code: 'Enter', shiftKey: false });

    await waitFor(() => {
      expect(
        within(chatDialog).getByText('Hi Ananya, please include a table of contents!')
      ).toBeTruthy();
    });

    // 4. Ananya opens My Applications -> sees Chat button -> reads Meera's message & replies
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });
    cleanup();
    setupCleanRoute('/my-applications');
    await waitFor(() => {
      expect(screen.getByText('Organize digital recipe PDF')).toBeTruthy();
    });
    const acceptedWorkerCard = screen
      .getByText('Organize digital recipe PDF')
      .closest('.niva-card');
    await waitFor(() => {
      expect(within(acceptedWorkerCard).getByRole('button', { name: 'Chat' })).toBeTruthy();
    });
    fireEvent.click(within(acceptedWorkerCard).getByRole('button', { name: 'Chat' }));

    const workerDialog = await screen.findByRole('dialog', {
      name: 'Chat with Meera Nair',
    });
    expect(
      within(workerDialog).getByText('Hi Ananya, please include a table of contents!')
    ).toBeTruthy();

    const replyInput = within(workerDialog).getByLabelText('Message');
    // Shift+Enter inserts newline without submitting prematurely
    fireEvent.keyDown(replyInput, { key: 'Enter', code: 'Enter', shiftKey: true });
    fireEvent.change(replyInput, {
      target: { value: 'Sure!\nAdding that now.' },
    });
    fireEvent.click(within(workerDialog).getByRole('button', { name: 'Send' }));

    await waitFor(() => {
      expect(within(workerDialog).getByText(/Adding that now\./i)).toBeTruthy();
    });

    // 5. Meera marks gig completed -> Chat stays unlocked on completed gigs too
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Meera (Verified)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });
    cleanup();
    setupCleanRoute('/my-tasks');
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Assigned/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('tab', { name: /Assigned/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Mark as Completed' })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Mark as Completed' }));
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Completed/i })).toBeTruthy();
    });
    fireEvent.click(screen.getAllByRole('link', { name: /View applicants/i })[0]);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Chat' })).toBeTruthy();
    });
  });

  it('supports chat image upload with preview & lightbox, unread chat dots, and opening chat directly from notifications', async () => {
    // 1. Meera posts a gig & accepts Ananya
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Meera (Verified)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    cleanup();
    setupCleanRoute('/tasks/new');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Post a gig' })).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'Illustrate kids bookmark set' },
    });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Draw 4 woodland character bookmarks in bright colors.' },
    });
    fireEvent.change(screen.getByLabelText('Date'), {
      target: { value: '2027-01-06' },
    });
    fireEvent.change(screen.getByLabelText('Amount (₹)'), {
      target: { value: '600' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Post gig' }));
    await waitFor(() => {
      expect(screen.getByText('Illustrate kids bookmark set')).toBeTruthy();
    });

    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByText('Illustrate kids bookmark set')).toBeTruthy();
    });
    fireEvent.click(screen.getByText('Illustrate kids bookmark set'));
    await waitFor(() => {
      expect(screen.getByLabelText('Short intro note')).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText('Short intro note'), {
      target: { value: 'I would love to draw the 4 bookmarks today.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() => {
      expect(screen.getByText('Your application')).toBeTruthy();
    });

    // Meera accepts -> opens Chat -> tests invalid file + preview removal + sends image-only message
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Meera (Verified)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });
    cleanup();
    setupCleanRoute('/my-tasks');
    await waitFor(() => {
      expect(screen.getByText('Illustrate kids bookmark set')).toBeTruthy();
    });
    fireEvent.click(screen.getAllByRole('link', { name: /View applicants/i })[0]);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Accept' })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Chat' })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Chat' }));

    const posterDialog = await screen.findByRole('dialog', {
      name: 'Chat with Ananya Verma',
    });
    const fileInput = within(posterDialog).getByLabelText('Choose image to send');

    // Non-image rejected cleanly
    const txtFile = new File(['abc'], 'notes.txt', { type: 'text/plain' });
    fireEvent.change(fileInput, { target: { files: [txtFile] } });
    await waitFor(() => {
      expect(within(posterDialog).getByRole('alert')).toBeTruthy();
    });

    // Valid image shows preview thumbnail -> remove via × -> re-attach & send image alone
    const sampleImg = new File(['pngdata'], 'bookmark-sketch.png', {
      type: 'image/png',
    });
    fireEvent.change(fileInput, { target: { files: [sampleImg] } });
    await waitFor(() => {
      expect(
        within(posterDialog).getByLabelText('Selected image preview')
      ).toBeTruthy();
    });
    fireEvent.click(within(posterDialog).getByRole('button', { name: 'Remove image' }));
    expect(within(posterDialog).queryByLabelText('Selected image preview')).toBeNull();

    fireEvent.change(fileInput, { target: { files: [sampleImg] } });
    await waitFor(() => {
      expect(
        within(posterDialog).getByLabelText('Selected image preview')
      ).toBeTruthy();
    });
    fireEvent.click(within(posterDialog).getByRole('button', { name: 'Send' }));

    await waitFor(() => {
      expect(
        within(posterDialog).getByRole('button', { name: 'View full image' })
      ).toBeTruthy();
      expect(within(posterDialog).queryByLabelText('Selected image preview')).toBeNull();
    });

    // Tap image -> Lightbox opens -> close Lightbox
    fireEvent.click(
      within(posterDialog).getByRole('button', { name: 'View full image' })
    );
    const lightbox = await screen.findByRole('dialog', { name: 'Image preview' });
    expect(within(lightbox).getByAltText('Full chat image')).toBeTruthy();
    fireEvent.click(
      within(lightbox).getByRole('button', { name: 'Close image preview' })
    );
    expect(screen.queryByRole('dialog', { name: 'Image preview' })).toBeNull();

    // 2. Ananya logs in -> sees Bell notification AND unread sage dot on Chat button -> clicks notification -> auto-opens exact Gig Chat & marks read
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    cleanup();
    setupCleanRoute('/my-applications');
    await waitFor(() => {
      expect(screen.getByText('Illustrate kids bookmark set')).toBeTruthy();
    });
    const workerCard = screen
      .getByText('Illustrate kids bookmark set')
      .closest('.niva-card');
    const chatBtn = within(workerCard).getByRole('button', { name: 'Chat' });
    expect(chatBtn.querySelector('.chat-btn__unread-dot')).toBeTruthy();

    // Open NotificationBell -> click "New message on Illustrate kids bookmark set"
    const bellBtn = screen.getByRole('button', { name: /Notifications/i });
    fireEvent.click(bellBtn);
    const notifDialog = await screen.findByRole('dialog', { name: 'Notifications' });
    expect(within(notifDialog).getByText('Sent an image')).toBeTruthy();
    fireEvent.click(
      within(notifDialog).getByText('New message on Illustrate kids bookmark set')
    );

    const autoOpenedDialog = await screen.findByRole('dialog', {
      name: 'Chat with Meera Nair',
    });
    expect(
      await within(autoOpenedDialog).findByRole('button', {
        name: 'View full image',
      })
    ).toBeTruthy();

    // Unread dot on Chat button clears once chat opens
    await waitFor(() => {
      expect(chatBtn.querySelector('.chat-btn__unread-dot')).toBeNull();
    });
  });

  it('displays reliability counts, payment safety tip, and two-way Report an issue flow across worker and poster views', async () => {
    // 1. Browse shows poster paid gigs count
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
      expect(screen.getAllByText(/7 paid gigs/i).length).toBeGreaterThan(0);
    });

    // 2. Profile header shows rating + availability without completed/paid summary text or duplicate stats strip
    cleanup();
    setupCleanRoute('/profile/user_poster_meera');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Meera Nair' })).toBeTruthy();
      expect(screen.queryByText(/completed · .* paid/i)).toBeNull();
      expect(screen.queryByLabelText('Profile statistics')).toBeNull();
      expect(screen.getByLabelText(/Rated .* out of 5/i)).toBeTruthy();
    });

    // 3. Worker (Ananya) goes to My Applications -> opens existing/new accepted gig Work & payment card -> sees safety tip -> files worker dispute
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Meera (Verified)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });
    cleanup();
    setupCleanRoute('/tasks/new');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Post a gig' })).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'Edit event invitation PDF' },
    });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Adjust fonts and RSVP details on an invitation flyer.' },
    });
    fireEvent.change(screen.getByLabelText('Date'), {
      target: { value: '2027-01-06' },
    });
    fireEvent.change(screen.getByLabelText('Amount (₹)'), {
      target: { value: '500' },
    });
    fireEvent.click(screen.getByLabelText(/Offer advance payment/i));
    fireEvent.click(screen.getByRole('button', { name: 'Post gig' }));
    await waitFor(() => {
      expect(screen.getByText('Edit event invitation PDF')).toBeTruthy();
    });

    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByText('Edit event invitation PDF')).toBeTruthy();
    });
    fireEvent.click(screen.getByText('Edit event invitation PDF'));
    await waitFor(() => {
      expect(screen.getByLabelText('Short intro note')).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText('Short intro note'), {
      target: { value: 'Ready to update the event invitation PDF quickly!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() => {
      expect(screen.getByText('Your application')).toBeTruthy();
    });

    // Meera checks Applicants -> sees Ananya's completed gigs count -> Accepts -> sees Payment safety tip & Poster Report an issue reasons
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Meera (Verified)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });
    cleanup();
    setupCleanRoute('/my-tasks');
    await waitFor(() => {
      expect(screen.getByText('Edit event invitation PDF')).toBeTruthy();
    });
    fireEvent.click(screen.getAllByRole('link', { name: /View applicants/i })[0]);
    await waitFor(() => {
      expect(screen.getByText(/5 completed gigs/i)).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Accept' })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));

    await waitFor(() => {
      expect(
        screen.getByText(
          /Share a quick progress photo in chat before sending a 50% advance/i
        )
      ).toBeTruthy();
    });

    // Poster Report an issue modal lists poster-specific reasons
    fireEvent.click(screen.getByRole('button', { name: /Report an issue/i }));
    const posterDisputeDialog = await screen.findByRole('dialog', {
      name: 'Report an issue',
    });
    const posterSelect = within(posterDisputeDialog).getByLabelText('Issue reason');
    expect(
      within(posterSelect).getByText("Paid advance — worker didn't complete")
    ).toBeTruthy();
    fireEvent.click(
      within(posterDisputeDialog).getByRole('button', { name: 'Cancel' })
    );

    // Worker switches in -> My Applications shows safety tip & worker reasons -> submits dispute with screenshot -> BOTH sides see "Issue reported — under review"
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });
    cleanup();
    setupCleanRoute('/my-applications');
    await waitFor(() => {
      expect(screen.getByText('Edit event invitation PDF')).toBeTruthy();
    });
    const appCard = screen
      .getByText('Edit event invitation PDF')
      .closest('.niva-card');
    expect(
      within(appCard).getByText(
        /Share a quick progress photo in chat before sending a 50% advance/i
      )
    ).toBeTruthy();

    fireEvent.click(within(appCard).getByRole('button', { name: /Report an issue/i }));
    const workerDisputeDialog = await screen.findByRole('dialog', {
      name: 'Report an issue',
    });
    const workerSelect = within(workerDisputeDialog).getByLabelText('Issue reason');
    expect(within(workerSelect).getByText("Poster didn't pay")).toBeTruthy();
    fireEvent.change(workerSelect, { target: { value: "Poster didn't pay" } });
    fireEvent.change(within(workerDisputeDialog).getByLabelText(/Note/i), {
      target: { value: 'Delivered PDF but no payment yet.' },
    });

    const proofImg = new File(['proof'], 'payment-proof.png', {
      type: 'image/png',
    });
    fireEvent.change(
      within(workerDisputeDialog).getByLabelText('Upload dispute screenshot'),
      { target: { files: [proofImg] } }
    );
    await waitFor(() => {
      expect(
        within(workerDisputeDialog).getByText('payment-proof.png')
      ).toBeTruthy();
    });

    fireEvent.click(
      within(workerDisputeDialog).getByRole('button', {
        name: 'Submit issue report',
      })
    );

    await waitFor(() => {
      const refreshedCard = screen
        .getByText('Edit event invitation PDF')
        .closest('.niva-card');
      expect(
        within(refreshedCard).getAllByText('Issue reported — under review')
          .length
      ).toBeGreaterThan(0);
    });

    // Verify poster also sees "Issue reported — under review"
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Meera (Verified)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });
    cleanup();
    setupCleanRoute('/my-tasks');
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Assigned/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('tab', { name: /Assigned/i }));
    await waitFor(() => {
      expect(screen.getByText('Edit event invitation PDF')).toBeTruthy();
    });
    const posterAssignedCard = screen
      .getByText('Edit event invitation PDF')
      .closest('.niva-card');
    expect(
      within(posterAssignedCard).getAllByText('Issue reported — under review')
        .length
    ).toBeGreaterThan(0);
  });

  it('supports Profile Portfolio/Past Work, Share/WhatsApp links, Save Worker + Direct Invite, dueDate nudges, and Auto-Expiring gigs + Repost', async () => {
    // 1. Ananya uploads a Portfolio sample on her own Profile & views her Verified on Niva completed gig
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    cleanup();
    setupCleanRoute('/profile/user_worker_ananya');
    await waitFor(() => {
      expect(
        screen.getByRole('tab', { name: /Past Work/i })
      ).toBeTruthy();
      expect(screen.getByText('Verified on Niva')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Add work sample' }));
    fireEvent.change(screen.getByLabelText('Sample title'), {
      target: { value: 'Festive bakery box label' },
    });
    fireEvent.change(screen.getByLabelText(/Short caption/i), {
      target: { value: 'Created print-ready SVG sticker labels in Canva.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save sample' }));
    await waitFor(() => {
      expect(screen.getByText('Festive bakery box label')).toBeTruthy();
    });

    // 2. Browse Share button copies link with toast & WhatsApp link has wa.me prefill
    cleanup();
    setupCleanRoute('/tasks');
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: 'Share gig' }).length).toBeGreaterThan(0);
    });
    const waLinks = screen.getAllByRole('link', { name: 'Share to WhatsApp' });
    expect(waLinks[0].getAttribute('href')).toContain('https://wa.me/?text=');
    fireEvent.click(screen.getAllByRole('button', { name: 'Share gig' })[0]);
    await waitFor(() => {
      expect(screen.getByText('Link copied!')).toBeTruthy();
    });

    // 3. Meera posts both an expired gig (hidden from Browse, shown as Expired + Repost in My Posted Gigs) and a future gig with dueDate & Direct Invite
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Meera (Verified)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    // Meera visits Ananya's profile -> saves worker -> clicks Hire again
    cleanup();
    setupCleanRoute('/profile/user_worker_ananya');
    await waitFor(() => {
      expect(screen.getByText('Festive bakery box label')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Save worker' })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save worker' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Saved worker' })).toBeTruthy();
    });

    // Post an expired gig -> verify hidden on Browse -> verify Expired + Repost in My Posted Gigs
    cleanup();
    setupCleanRoute('/tasks/new');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Post a gig' })).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'Expired December booth prep' },
    });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Fold table standees for December weekend event.' },
    });
    fireEvent.change(screen.getByLabelText('Date'), {
      target: { value: '2026-12-20' },
    });
    fireEvent.change(screen.getByLabelText('Amount (₹)'), {
      target: { value: '400' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Post gig' }));
    await waitFor(() => {
      expect(screen.getByText('Expired December booth prep')).toBeTruthy();
    });

    const expiredCard = screen
      .getByText('Expired December booth prep')
      .closest('.niva-card');
    expect(within(expiredCard).getByText('Expired')).toBeTruthy();
    expect(within(expiredCard).getByRole('link', { name: 'Repost' })).toBeTruthy();

    // Browse keeps expired gig visible with "Expired" badge sorted below active gigs
    cleanup();
    setupCleanRoute('/tasks');
    await waitFor(() => {
      expect(screen.getByText('Expired December booth prep')).toBeTruthy();
    });
    const browseExpiredCard = screen
      .getByText('Expired December booth prep')
      .closest('.niva-card');
    expect(within(browseExpiredCard).getByText('Expired')).toBeTruthy();

    // Post an upcoming gig with Due today deadline + Direct invite to saved worker Ananya
    cleanup();
    setupCleanRoute('/tasks/new');
    await waitFor(() => {
      expect(screen.getByLabelText(/Invite a saved worker/i)).toBeTruthy();
    });
    const nowDate = new Date();
    const todayStr = `${nowDate.getFullYear()}-${String(
      nowDate.getMonth() + 1
    ).padStart(2, '0')}-${String(nowDate.getDate()).padStart(2, '0')}`;

    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'Create pastel gift box tags' },
    });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Design 12 printable thank-you tags for boxes.' },
    });
    fireEvent.change(screen.getByLabelText('Date'), {
      target: { value: '2027-01-05' },
    });
    fireEvent.change(screen.getByLabelText(/Due date/i), {
      target: { value: todayStr },
    });
    fireEvent.change(screen.getByLabelText('Amount (₹)'), {
      target: { value: '500' },
    });
    fireEvent.change(screen.getByLabelText(/Invite a saved worker/i), {
      target: { value: 'user_worker_ananya' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Post gig' }));
    await waitFor(() => {
      expect(screen.getByText('Create pastel gift box tags')).toBeTruthy();
    });

    // Ananya logs in -> opens expired gig detail -> sees disabled "Expired" button; then opens NotificationBell invite -> applies
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByText('Expired December booth prep')).toBeTruthy();
    });
    fireEvent.click(screen.getByText('Expired December booth prep'));
    await waitFor(() => {
      const expiredBtn = screen.getByRole('button', { name: 'Expired' });
      expect(expiredBtn.disabled).toBe(true);
    });

    fireEvent.click(screen.getByRole('button', { name: /Notifications/i }));
    const notifDialog = await screen.findByRole('dialog', { name: 'Notifications' });
    expect(
      within(notifDialog).getByText('Direct invite: Create pastel gift box tags')
    ).toBeTruthy();
    fireEvent.click(
      within(notifDialog).getByText('Direct invite: Create pastel gift box tags')
    );

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Create pastel gift box tags' })
      ).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Share to WhatsApp' })).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText('Short intro note'), {
      target: { value: 'Thanks for the invite! Happy to design the 12 tags.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() => {
      expect(screen.getByText('Your application')).toBeTruthy();
    });

    // Meera accepts -> Ananya & Meera see "Due today" dueDate nudge badge on accepted card
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Meera (Verified)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });
    cleanup();
    setupCleanRoute('/my-tasks');
    await waitFor(() => {
      expect(screen.getByText('Create pastel gift box tags')).toBeTruthy();
    });
    const pastelCard = screen
      .getByText('Create pastel gift box tags')
      .closest('.niva-card');
    fireEvent.click(within(pastelCard).getByRole('link', { name: /View applicants/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Accept' })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));

    cleanup();
    setupCleanRoute('/my-tasks');
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Assigned/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('tab', { name: /Assigned/i }));
    await waitFor(() => {
      const assignedPastelCard = screen
        .getByText('Create pastel gift box tags')
        .closest('.niva-card');
      expect(within(assignedPastelCard).getByText('Due today')).toBeTruthy();
    });
  });

  it('shows 15-day appeal banner, disables Post/Apply when restricted, submits appeal proof, and renders UID-gated /admin dashboard', async () => {
    vi.stubEnv('VITE_ADMIN_UID', 'user_poster_meera');

    // 1. Auto-restrict Ananya with 2 strikes via service/demo store
    const { saveDemoDb, loadDemoDb } = await import('../src/services/demoStore');
    const db = loadDemoDb();
    const tenDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
    db.users.user_worker_ananya.restricted = true;
    db.users.user_worker_ananya.restrictedAt = tenDaysAgo;
    db.users.user_worker_ananya.strikeCount = 2;
    db.tasks.task_canva_menu.status = 'hidden';
    db.tasks.task_canva_menu.autoFlagged = true;
    db.tasks.task_canva_menu.reportCount = 3;
    saveDemoDb(db);

    // 2. Ananya logs in -> sees 15-day Appeal banner on Browse, Profile, and disabled Post gig
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(
        screen.getByText('Account temporarily paused — submit proof to restore')
      ).toBeTruthy();
      expect(screen.getByText(/days left to submit proof/i)).toBeTruthy();
    });

    // Blocked from /admin
    cleanup();
    setupCleanRoute('/admin');
    await waitFor(() => {
      expect(screen.getByText('Access restricted')).toBeTruthy();
    });

    // Post gig submit disabled while restricted
    cleanup();
    setupCleanRoute('/tasks/new');
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Post gig' }).disabled
      ).toBe(true);
    });

    // Submit Appeal -> banner flips to "Proof submitted — under admin review"
    fireEvent.click(
      screen.getByRole('button', { name: 'Submit Appeal' })
    );
    const appealDialog = await screen.findByRole('dialog', {
      name: 'Submit Appeal',
    });
    fireEvent.change(within(appealDialog).getByLabelText(/Short explanation/i), {
      target: { value: 'Uploaded chat confirmation and finished files.' },
    });
    const proofFile = new File(['proof'], 'appeal-proof.png', {
      type: 'image/png',
    });
    fireEvent.change(
      within(appealDialog).getByLabelText('Upload appeal proof image'),
      { target: { files: [proofFile] } }
    );
    await waitFor(() => {
      expect(within(appealDialog).getByText('appeal-proof.png')).toBeTruthy();
    });
    fireEvent.click(
      within(appealDialog).getByRole('button', { name: 'Submit appeal' })
    );
    await waitFor(() => {
      expect(
        screen.getByText('Proof submitted — under admin review')
      ).toBeTruthy();
    });

    // 3. Admin UID (Meera) logs in -> sees Admin link -> visits /admin -> sees Needs Action, Open Disputes, Resolved tabs & restores gig + approves appeal
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Meera (Verified)' }));
    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Admin' })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('link', { name: 'Admin' }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Moderation' })
      ).toBeTruthy();
      expect(screen.getByRole('tab', { name: /Pending \(2\)/i })).toBeTruthy();
      expect(screen.getByRole('tab', { name: /Disputes/i })).toBeTruthy();
      expect(screen.getByRole('tab', { name: /Resolved/i })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Restore Gig' })).toBeTruthy();
      expect(
        screen.getByRole('button', { name: /Approve & Restore/i })
      ).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Restore Gig' }));
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Pending \(1\)/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Approve & Restore/i }));
    await waitFor(() => {
      expect(screen.getByText('All clear')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('tab', { name: /Resolved/i }));
    await waitFor(() => {
      expect(screen.getByText(/Appeal · Ananya Verma/i)).toBeTruthy();
    });

    // Feedback tab in /admin displays summary, average rating, Bug/Idea/Comment filters, and Guest fallback
    const { submitFeedback } = await import('../src/services/feedbackService');
    await submitFeedback({
      type: 'bug',
      rating: 4,
      message: 'Filter drawer scroll felt slightly stiff on old Safari.',
      userId: null,
      pageUrl: 'https://niva-j2e3.onrender.com/tasks',
    });
    await submitFeedback({
      type: 'idea',
      rating: 5,
      message: 'Add dark-mode toggle later!',
      userId: 'user_worker_ananya',
      pageUrl: 'https://niva-j2e3.onrender.com/profile',
    });

    cleanup();
    setupCleanRoute('/admin');
    const feedbackTab = await screen.findByRole('tab', { name: /Feedback \(2\)/i });
    fireEvent.click(feedbackTab);
    await waitFor(() => {
      expect(screen.getByText('2 submissions')).toBeTruthy();
      expect(screen.getByLabelText(/Average rating 4\.5 out of 5 from 2 ratings/i)).toBeTruthy();
      expect(
        screen.getByText('Filter drawer scroll felt slightly stiff on old Safari.')
      ).toBeTruthy();
      expect(screen.getByText(/User: Guest/i)).toBeTruthy();
    });

    const filterGroup = screen.getByRole('group', { name: 'Filter feedback by type' });
    fireEvent.click(within(filterGroup).getByRole('button', { name: 'Idea' }));
    await waitFor(() => {
      expect(screen.getByText('Add dark-mode toggle later!')).toBeTruthy();
      expect(
        screen.queryByText('Filter drawer scroll felt slightly stiff on old Safari.')
      ).toBeNull();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Delete feedback' }));
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Feedback \(1\)/i })).toBeTruthy();
    });
  });

  it('supports PWA InstallPrompt + Profile install button, Footer Feedback modal, and all-India dependent State/City dropdowns', async () => {
    setupCleanRoute('/');

    // Footer Feedback modal supports Bug/Idea/Comment + dynamic placeholders + optional 5-star rating & renders toast
    fireEvent.click(screen.getByRole('button', { name: 'Feedback' }));
    const fbDialog = await screen.findByRole('dialog', { name: 'Send feedback' });
    expect(
      within(fbDialog).getByPlaceholderText('Describe what went wrong...')
    ).toBeTruthy();
    fireEvent.click(within(fbDialog).getByRole('button', { name: 'Idea' }));
    expect(
      within(fbDialog).getByPlaceholderText('Share an idea to improve Niva...')
    ).toBeTruthy();
    fireEvent.click(within(fbDialog).getByRole('button', { name: 'Comment' }));
    expect(
      within(fbDialog).getByPlaceholderText('Tell us what you think about Niva...')
    ).toBeTruthy();
    expect(within(fbDialog).getByText('Rate Niva (optional)')).toBeTruthy();
    fireEvent.click(within(fbDialog).getByRole('radio', { name: '5 stars' }));
    fireEvent.click(within(fbDialog).getByRole('button', { name: 'Send' }));
    await waitFor(() => {
      expect(screen.getByText('Thanks for the feedback!')).toBeTruthy();
    });
    const savedFbList = Object.values(loadDemoDb().feedback || {});
    expect(savedFbList).toHaveLength(1);
    expect(savedFbList[0].type).toBe('comment');
    expect(savedFbList[0].rating).toBe(5);
    expect(savedFbList[0].message).toBe('');

    // PWA InstallPrompt reacts to beforeinstallprompt, dismisses via localStorage, and exposes Install app in Profile
    const fakePrompt = {
      prompt: vi.fn(async () => {}),
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    };
    const promptEvent = new Event('beforeinstallprompt');
    promptEvent.preventDefault = vi.fn();
    promptEvent.prompt = fakePrompt.prompt;
    promptEvent.userChoice = fakePrompt.userChoice;
    window.dispatchEvent(promptEvent);

    await waitFor(() => {
      expect(screen.getByRole('region', { name: 'Install Niva app' })).toBeTruthy();
      expect(screen.getByText('Install Niva')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss install prompt' }));
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Install Niva app' })).toBeNull();
    });
    expect(localStorage.getItem('niva_install_dismissed')).toBe('1');

    // Sign in and confirm Install app button on own Profile + all 36 States/UTs with city reset on PostTask
    cleanup();
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    cleanup();
    setupCleanRoute('/profile/user_worker_ananya');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Settings' })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Install app' })).toBeTruthy();

    cleanup();
    setupCleanRoute('/tasks/new');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Post a gig' })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Offline' }));
    const postStateSelect = screen.getByLabelText(/State/i);
    expect(postStateSelect.textContent).toContain('Andaman and Nicobar Islands');
    expect(postStateSelect.textContent).toContain('Ladakh');
    expect(postStateSelect.textContent).toContain('West Bengal');

    fireEvent.change(postStateSelect, { target: { value: 'Karnataka' } });
    const postCitySelect = screen.getByLabelText(/^City/i);
    expect(postCitySelect.value).toBe('Bengaluru');
    fireEvent.change(postStateSelect, { target: { value: 'Tamil Nadu' } });
    expect(postCitySelect.value).toBe('');
    expect(postCitySelect.textContent).toContain('Chennai');
    expect(postCitySelect.textContent).not.toContain('Bengaluru');
    expect(postCitySelect.textContent).toContain('Other');
  });

  it('supports Cozy Forest dark mode toggle, Browse onboarding strip, Notify me gig alerts, 5-skill cap, fresh Repost date, and Seen chat receipts', async () => {
    // 1. Cozy Forest dark mode toggle persists in localStorage and updates document attribute/class
    setupCleanRoute('/');
    fireEvent.click(screen.getAllByRole('button', { name: 'Toggle theme' })[0]);
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
      expect(document.documentElement.classList.contains('dark')).toBe(true);
      expect(localStorage.getItem('niva_theme')).toBe('dark');
    });

    // 2. Sign in as Ananya -> Browse shows onboarding strip (dismissible) and Notify me alert button when filtered
    cleanup();
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByRole('region', { name: 'How Niva works' })).toBeTruthy();
      expect(screen.getByText('1. Pick a flexible gig')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss onboarding strip' }));
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'How Niva works' })).toBeNull();
    });
    expect(localStorage.getItem('niva_onboarding_dismissed')).toBe('1');

    fireEvent.click(screen.getByRole('switch', { name: 'Online only' }));
    const notifyBtn = await screen.findByRole('button', { name: 'Notify me' });
    fireEvent.click(notifyBtn);
    await waitFor(() => {
      expect(
        screen.getByText("Alert saved! We'll notify you for matching gigs.")
      ).toBeTruthy();
    });
    expect(Object.values(loadDemoDb().savedSearches || {})).toHaveLength(1);

    // 3. Edit Profile focuses strictly on core fields (no visibility/notification toggle cards); Privacy & visibility lives in Settings
    cleanup();
    setupCleanRoute('/profile/edit');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Reel Editing' })).toBeTruthy();
    });
    expect(screen.queryByText('Public profile visibility')).toBeNull();
    expect(screen.queryByText('Notification preferences')).toBeNull();
    // Ananya already has 2 skills ('Tutoring', 'Canva'); add 3 more -> reaches 5/5 cap
    fireEvent.click(screen.getByRole('button', { name: 'Reel Editing' }));
    fireEvent.click(screen.getByRole('button', { name: 'Excel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Coding' }));
    await waitFor(() => {
      expect(screen.getByText(/5\/5 selected/i)).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Writing' }).disabled).toBe(true);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Ananya Verma' })).toBeTruthy();
      // Duplicate dark mode button is removed from Profile footer
      expect(screen.queryByRole('button', { name: /Light mode|Dark mode/i })).toBeNull();
    });

    // Turn off Show bio & Show skills inside Settings -> Privacy & visibility
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const ananyaSettings = screen.getByRole('dialog', { name: 'Settings' });
    fireEvent.click(
      within(ananyaSettings).getByRole('button', { name: /Privacy & visibility/i })
    );
    await waitFor(() => {
      expect(screen.getByRole('switch', { name: 'Show bio' })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('switch', { name: 'Show bio' }));
    await waitFor(() => {
      expect(screen.getByRole('switch', { name: 'Show bio' }).getAttribute('aria-checked')).toBe('false');
    });
    fireEvent.click(screen.getByRole('switch', { name: 'Show skills' }));
    await waitFor(() => {
      expect(screen.getByRole('switch', { name: 'Show skills' }).getAttribute('aria-checked')).toBe('false');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Close settings' }));

    // 4. Duplicate/Repost an expired gig clears old Date & shows "Pick a new date to repost"; Meera respects Ananya's privacy toggles
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Meera (Verified)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    // Viewing Ananya's public profile hides Bio card & skills when turned off
    cleanup();
    setupCleanRoute('/profile/user_worker_ananya');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Ananya Verma' })).toBeTruthy();
    });
    expect(screen.queryByRole('heading', { name: 'About' })).toBeNull();
    expect(screen.queryByText('Reel Editing')).toBeNull();

    const { loadDemoDb: loadDb3, saveDemoDb: saveDb3 } = await import(
      '../src/services/demoStore'
    );
    const db3 = loadDb3();
    db3.tasks.task_canva_menu.date = '2025-01-10';
    db3.tasks.task_canva_menu.dueDate = '2025-01-11';
    saveDb3(db3);

    cleanup();
    setupCleanRoute('/tasks/new?duplicate=task_canva_menu');
    await waitFor(() => {
      expect(screen.getByText('Pick a new date to repost')).toBeTruthy();
    });
    expect(screen.getByLabelText('Date').value).toBe('');
    expect(screen.getByLabelText('Due date').value).toBe('');

    // 5. Chat read receipt shows "Seen" once recipient reads message
    const { sendApplicationMessage } = await import('../src/services/chatService');
    const db4 = loadDb3();
    db4.applications.task_canva_menu_user_worker_ananya.status = 'accepted';
    saveDb3(db4);
    await sendApplicationMessage({
      applicationId: 'task_canva_menu_user_worker_ananya',
      senderUid: 'user_poster_meera',
      text: 'Checking Seen receipt',
      recipientUid: 'user_worker_ananya',
    });

    // Ananya opens chat -> automatically marks Seen
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });
    cleanup();
    setupCleanRoute('/my-applications');
    await waitFor(() => {
      expect(screen.getByText(/Design 3 warm-toned Canva/i)).toBeTruthy();
    });
    const canvaWorkerCard = screen
      .getByText(/Design 3 warm-toned Canva/i)
      .closest('.niva-card');
    fireEvent.click(within(canvaWorkerCard).getByRole('button', { name: 'Chat' }));
    await waitFor(() => {
      expect(screen.getByText('Checking Seen receipt')).toBeTruthy();
    });

    // Meera opens chat -> sees "Seen" under her message
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Meera (Verified)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });
    cleanup();
    setupCleanRoute('/my-tasks/task_canva_menu/applicants');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Chat/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /Chat/i }));
    await waitFor(() => {
      expect(screen.getByText(/· Seen/i)).toBeTruthy();
    });
  });

  it('supports profile availability toggle, Settings modal centralization, chat report/block menu, UPI QR display, Download my data, and Delete account flow', async () => {
    // 1. Ananya switches availability to Unavailable, then verifies Don't show hides the status cleanly
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    cleanup();
    setupCleanRoute('/profile/edit');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Available' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Unavailable' })).toBeTruthy();
      expect(screen.getByRole('button', { name: "Don't show" })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: "Don't show" }));
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Ananya Verma' })).toBeTruthy();
    });
    expect(screen.queryByText('Available')).toBeNull();
    expect(screen.queryByText('Unavailable')).toBeNull();

    // Now set Unavailable via Settings -> Edit profile so poster sees Unavailable on ApplicantCard
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const settingsDialog = screen.getByRole('dialog', { name: 'Settings' });
    fireEvent.click(within(settingsDialog).getByRole('link', { name: 'Edit profile' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Unavailable' })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Unavailable' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Ananya Verma' })).toBeTruthy();
      expect(screen.getByText('Unavailable')).toBeTruthy();
    });

    // Save UPI ID and mark Canva application accepted so poster sees ApplicantCard + QR + Chat
    const { savePrivateUpiId } = await import('../src/services/userService');
    await savePrivateUpiId('user_worker_ananya', 'ananya@upi');
    const { acceptApplicant } = await import('../src/services/applicationService');
    await acceptApplicant({
      taskId: 'task_canva_menu',
      applicationId: 'task_canva_menu_user_worker_ananya',
      posterUid: 'user_poster_meera',
    });

    // 2. Poster Meera sees Unavailable on ApplicantCard, toggles UPI QR, reports & blocks/unblocks inside Chat
    cleanup();
    localStorage.removeItem('niva_demo_current_uid_v1');
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Meera (Verified)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    cleanup();
    setupCleanRoute('/my-tasks/task_canva_menu/applicants');
    await waitFor(() => {
      expect(screen.getByText('Unavailable')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Show UPI QR' })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Show UPI QR' }));
    const qrBox = screen.getByLabelText('UPI QR payment code');
    expect(qrBox.querySelector('svg')).toBeTruthy();
    expect(within(qrBox).getByText('ananya@upi')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hide UPI QR' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hide UPI QR' }));
    expect(screen.queryByLabelText('UPI QR payment code')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /^Chat$/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Chat options' })).toBeTruthy();
    });

    // Open menu -> Report user
    fireEvent.click(screen.getByRole('button', { name: 'Chat options' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Report user' }));
    fireEvent.click(screen.getByRole('button', { name: 'Harassment' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit report' }));
    await waitFor(() => {
      expect(
        screen.getByText(/Thanks, your report has been submitted for review/i)
      ).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));

    // Open menu -> Block user -> composer disabled + inline notice -> Unblock
    fireEvent.click(screen.getByRole('button', { name: 'Chat options' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Block user' }));
    await waitFor(() => {
      expect(
        screen.getByText('You blocked this user. Unblock to send messages.')
      ).toBeTruthy();
      expect(screen.getByLabelText('Message').disabled).toBe(true);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Unblock user' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Message').disabled).toBe(false);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Close chat' }));

    // 3. Profile: clean screen without standalone Logout/Download/Delete/Install; Settings sheet with sub-views
    const { blockUser } = await import('../src/services/safetyService');
    await blockUser('user_poster_meera', 'user_worker_diya');

    cleanup();
    setupCleanRoute('/profile');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Settings' })).toBeTruthy();
    });
    expect(screen.queryByRole('button', { name: 'Log out' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Download my data' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete account' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Install app' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const meeraSettings = screen.getByRole('dialog', { name: 'Settings' });
    expect(within(meeraSettings).getByRole('link', { name: 'Edit profile' })).toBeTruthy();
    expect(within(meeraSettings).getByRole('button', { name: /Privacy & visibility/i })).toBeTruthy();
    expect(within(meeraSettings).getByRole('button', { name: 'Notifications' })).toBeTruthy();
    expect(within(meeraSettings).getByRole('button', { name: /Blocked users/i })).toBeTruthy();
    expect(within(meeraSettings).queryByRole('button', { name: 'Install app' })).toBeNull();
    expect(within(meeraSettings).getByRole('button', { name: 'Download my data' })).toBeTruthy();
    expect(within(meeraSettings).getByRole('button', { name: 'Log out' })).toBeTruthy();
    expect(within(meeraSettings).getByRole('button', { name: 'Delete account' })).toBeTruthy();

    // Notifications sub-view inside Settings
    fireEvent.click(within(meeraSettings).getByRole('button', { name: 'Notifications' }));
    await waitFor(() => {
      expect(screen.getByRole('switch', { name: 'New messages' })).toBeTruthy();
      expect(screen.getByRole('switch', { name: 'Application updates' })).toBeTruthy();
      expect(screen.getByRole('switch', { name: 'Gig alerts' })).toBeTruthy();
      expect(screen.getByRole('switch', { name: 'Payments & reviews' })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('switch', { name: 'New messages' }));
    await waitFor(() => {
      expect(
        screen.getByRole('switch', { name: 'New messages' }).getAttribute('aria-checked')
      ).toBe('false');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Back to settings' }));

    // Blocked users sub-view inside Settings -> lists Diya Patel -> Unblock -> empty state
    fireEvent.click(within(meeraSettings).getByRole('button', { name: /Blocked users/i }));
    await waitFor(() => {
      expect(within(meeraSettings).getByText('Diya Patel')).toBeTruthy();
    });
    fireEvent.click(within(meeraSettings).getByRole('button', { name: 'Unblock' }));
    await waitFor(() => {
      expect(within(meeraSettings).getByText("You haven't blocked anyone.")).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Back to settings' }));

    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:mock-niva-export');
    URL.revokeObjectURL = vi.fn();
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    fireEvent.click(
      within(meeraSettings).getByRole('button', { name: 'Download my data' })
    );
    await waitFor(() => {
      expect(
        screen.getByText(/Your data has been downloaded as niva-my-data\.json/i)
      ).toBeTruthy();
    });
    expect(clickSpy).toHaveBeenCalled();

    URL.createObjectURL = origCreateObjectURL;
    URL.revokeObjectURL = origRevokeObjectURL;

    fireEvent.click(
      within(meeraSettings).getByRole('button', { name: 'Delete account' })
    );
    const deleteDialog = screen.getByRole('dialog', { name: 'Delete account' });
    const confirmDeleteBtn = within(deleteDialog).getByRole('button', {
      name: 'Permanently delete account',
    });
    expect(confirmDeleteBtn.disabled).toBe(true);

    fireEvent.change(
      within(deleteDialog).getByLabelText('Type "DELETE" to confirm'),
      { target: { value: 'DELETE' } }
    );
    expect(confirmDeleteBtn.disabled).toBe(false);
    fireEvent.click(confirmDeleteBtn);

    await waitFor(() => {
      expect(screen.getByText('Work that fits your life.')).toBeTruthy();
    });
    expect(loadDemoDb().users.user_poster_meera).toBeUndefined();
  });

  it('supports Escape/backdrop modal dismiss, scroll lock, auto-focus & return focus, double-submit guards, Browse scroll restore, and Offline banner', async () => {
    const origScrollTo = window.scrollTo;
    const scrollToSpy = vi.fn();
    window.scrollTo = scrollToSpy;

    setupCleanRoute('/');

    // Offline / online banner
    Object.defineProperty(navigator, 'onLine', {
      value: false,
      configurable: true,
    });
    fireEvent(window, new Event('offline'));
    expect(
      screen.getByText("You're offline — some actions are paused")
    ).toBeTruthy();
    Object.defineProperty(navigator, 'onLine', {
      value: true,
      configurable: true,
    });
    fireEvent(window, new Event('online'));
    expect(
      screen.queryByText("You're offline — some actions are paused")
    ).toBeNull();

    // Feedback modal: auto-focus, scroll lock, inner click stopPropagation, backdrop close & focus return
    const feedbackTrigger = screen.getByRole('button', { name: 'Feedback' });
    feedbackTrigger.focus();
    fireEvent.click(feedbackTrigger);
    const feedbackDialog = screen.getByRole('dialog', { name: 'Send feedback' });
    expect(document.body.style.overflow).toBe('hidden');
    expect(document.activeElement).toBe(screen.getByLabelText('Message'));

    fireEvent.click(screen.getByLabelText('Message'));
    expect(screen.getByRole('dialog', { name: 'Send feedback' })).toBeTruthy();

    fireEvent.click(feedbackDialog);
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Send feedback' })).toBeNull();
    });
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(feedbackTrigger);

    // Log in -> FilterDrawer Escape close + Browse scroll position preservation on Back
    cleanup();
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (18+)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Open filters' }));
    expect(screen.getByRole('dialog', { name: 'Filter gigs' })).toBeTruthy();
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Filter gigs' })).toBeNull();
    });
    expect(document.body.style.overflow).toBe('');

    Object.defineProperty(window, 'scrollY', {
      value: 460,
      configurable: true,
    });
    fireEvent.click(screen.getByText(/Design 3 warm-toned Canva/i));
    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Back' })).toBeTruthy();
    });
    scrollToSpy.mockClear();
    fireEvent.click(screen.getByRole('link', { name: 'Back' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });
    expect(scrollToSpy).toHaveBeenCalledWith(0, 460);

    // PostTask double-submit guard ("Posting...")
    const taskService = await import('../src/services/taskService');
    let resolveCreate;
    const createSpy = vi
      .spyOn(taskService, 'createTask')
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveCreate = resolve;
          })
      );

    cleanup();
    setupCleanRoute('/tasks/new');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Post a gig' })).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'Double submit safety test gig' },
    });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Testing double submit prevention with slow async creation.' },
    });
    fireEvent.change(screen.getByLabelText('Date'), {
      target: { value: '2027-02-10' },
    });
    fireEvent.change(screen.getByLabelText(/Amount/i), {
      target: { value: '350' },
    });
    const postBtn = screen.getByRole('button', { name: 'Post gig' });
    fireEvent.click(postBtn);
    fireEvent.click(postBtn);
    await waitFor(() => {
      const busyBtn = screen.getByRole('button', { name: 'Posting...' });
      expect(busyBtn.disabled).toBe(true);
    });
    expect(createSpy).toHaveBeenCalledTimes(1);
    resolveCreate?.({ id: 'task_double_test' });
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'My Posted Gigs' })
      ).toBeTruthy();
    });

    // Settings sub-view Escape close + return focus to Settings gear button + Delete input autofocus
    cleanup();
    setupCleanRoute('/profile');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Settings' })).toBeTruthy();
    });
    const settingsBtn = screen.getByRole('button', { name: 'Settings' });
    settingsBtn.focus();
    fireEvent.click(settingsBtn);
    const settingsDialog = screen.getByRole('dialog', { name: 'Settings' });
    fireEvent.click(
      within(settingsDialog).getByRole('button', { name: /Privacy & visibility/i })
    );
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull();
    });
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(settingsBtn);

    fireEvent.click(settingsBtn);
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Settings' })).getByRole(
        'button',
        { name: 'Delete account' }
      )
    );
    expect(document.activeElement).toBe(
      screen.getByLabelText('Type "DELETE" to confirm')
    );

    window.scrollTo = origScrollTo;
  });
});
