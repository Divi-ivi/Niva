// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../src/App';
import { resetDemoDb } from '../src/services/demoStore';

function setupCleanRoute(path) {
  window.history.pushState({}, '', path);
  return render(<App />);
}

describe('Niva 16-screen UI rendering & interactive flows', () => {
  beforeEach(() => {
    localStorage.clear();
    resetDemoDb();
  });

  afterEach(() => {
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
    cleanup();

    setupCleanRoute('/future');
    expect(screen.getByRole('heading', { name: 'Coming Soon' })).toBeTruthy();
    cleanup();

    setupCleanRoute('/this-does-not-exist');
    expect(screen.getByText('This page wandered off')).toBeTruthy();
  });

  it('expands GuardianConsentBox for a 13-year-old signup and enforces 12-14 safety mode', async () => {
    setupCleanRoute('/signup');

    fireEvent.change(screen.getByLabelText('Full name'), {
      target: { value: 'Riya Kapoor' },
    });
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'riya.ui@test.com' },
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
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    expect(screen.getByText(/Ages 12–14 safety view:/i)).toBeTruthy();
    // Baking and outdoor possibly-harmful gigs must not appear
    expect(screen.queryByText(/Bake & pack 40 festive cookie/i)).toBeNull();
    expect(screen.queryByText(/Repot 15 balcony herb planters/i)).toBeNull();
  });

  it('shows Unverified + interactive i risk popover, excludes Future Scope from Profile, and supports attachments & guidance', async () => {
    setupCleanRoute('/login');

    fireEvent.click(screen.getByRole('button', { name: 'Diya (12–14 · Unverified)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    // Wait for tasks (including Vikram's unverified non-harm gigs)
    await waitFor(() => {
      expect(screen.getByText('Create & review Class 5 Hindi vocabulary flashcards')).toBeTruthy();
    });

    // Unverified i info button opens risk callout on click without leaving Browse
    const infoButtons = screen.getAllByRole('button', {
      name: /Potential risk info for unverified profile/i,
    });
    expect(infoButtons.length).toBeGreaterThan(0);
    fireEvent.click(infoButtons[0]);
    expect(screen.getByText(/Potential risks \(Unverified\):/i)).toBeTruthy();

    // Open a non-harm gig detail -> requires guidance checkbox for 12-14 & allows optional file attachment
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

    // Check own ProfileView: shows Unverified + i badge, Ages 12-14 badge, and NO Future scope link
    cleanup();
    setupCleanRoute('/profile/user_worker_diya');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Diya Patel' })).toBeTruthy();
    });
    expect(screen.getByText('Ages 12–14 (Guardian consent)')).toBeTruthy();
    expect(screen.getByText('Unverified')).toBeTruthy();
    expect(screen.queryByText(/Future scope/i)).toBeNull();
    // Coming Soon stays in the footer
    expect(screen.getByText('Coming Soon')).toBeTruthy();
  });

  it('supports Adult Worker flow + Poster flow with Painting/Cleaning categories and attachments', async () => {
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Ananya (Worker)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    // Category tabs include Painting and Cleaning
    expect(screen.getByRole('tab', { name: 'Painting' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Cleaning' })).toBeTruthy();

    // Filter to Painting -> shows >= 3 painting tasks
    fireEvent.click(screen.getByRole('tab', { name: 'Painting' }));
    await waitFor(() => {
      expect(screen.getByText(/Hand-paint 2 wooden table-top welcome signs/i)).toBeTruthy();
      expect(screen.getByText(/Paint 15 floral watercolor thank-you postcards/i)).toBeTruthy();
      expect(screen.getByText(/Touch-up paint on 1 reading-corner wall/i)).toBeTruthy();
    });

    // Empty state works
    fireEvent.change(screen.getByLabelText('Search gigs'), {
      target: { value: 'zzznonexistentquery' },
    });
    await waitFor(() => {
      expect(
        screen.getByText('No gigs match your filters - try widening them.')
      ).toBeTruthy();
    });

    // Switch to Poster flow
    cleanup();
    localStorage.clear();
    resetDemoDb();
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Meera (Poster)' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'My Tasks' })).toBeTruthy();
    });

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
      expect(screen.getByText('Clean café patio benches and windows')).toBeTruthy();
    });

    // Accept -> Complete -> Simulated Paid flow still works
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
});
