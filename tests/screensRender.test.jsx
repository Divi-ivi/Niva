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

  it('renders Landing (/), Safety (/safety), Future Scope (/future), and 404 (*)', () => {
    setupCleanRoute('/');
    expect(screen.getByText('Work that fits your life.')).toBeTruthy();
    expect(screen.getByText('I need help')).toBeTruthy();
    expect(screen.getByText('I want work')).toBeTruthy();
    expect(screen.getByText('Small businesses')).toBeTruthy();
    expect(screen.getByText('Teens and students')).toBeTruthy();
    expect(screen.getByText('Women and homemakers')).toBeTruthy();
    expect(screen.getByText('Guardian consent')).toBeTruthy();
    cleanup();

    setupCleanRoute('/safety');
    expect(screen.getByText('Safety on niva')).toBeTruthy();
    expect(screen.getByText(/Profile verification/i)).toBeTruthy();
    expect(screen.getByText(/Reporting and blocking/i)).toBeTruthy();
    expect(screen.getByText(/Guardian guidance for 16–17 year olds/i)).toBeTruthy();
    cleanup();

    setupCleanRoute('/future');
    expect(screen.getByText('Future Scope')).toBeTruthy();
    expect(screen.getByText(/In-app UPI & escrow payments/i)).toBeTruthy();
    cleanup();

    setupCleanRoute('/this-does-not-exist');
    expect(screen.getByText('This page wandered off')).toBeTruthy();
    expect(screen.getByText('Back home')).toBeTruthy();
  });

  it('expands GuardianConsentBox on Sign Up for under-18 DOB and blocks submit until complete', async () => {
    setupCleanRoute('/signup');

    expect(screen.getByText('I want to hire')).toBeTruthy();
    expect(screen.getByText('I want to work')).toBeTruthy();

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
      target: { value: '2010-06-15' },
    });

    // Guardian box expanded and submit blocked
    expect(screen.getByText(/Guardian Consent Required/i)).toBeTruthy();
    const createBtn = screen.getByRole('button', { name: 'Create account' });
    expect(createBtn.disabled).toBe(true);

    // Complete all guardian consent requirements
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
    // Under-18 worker sees minor-friendly banner and no non-minor-friendly task
    expect(screen.getByText(/Minor-friendly view:/i)).toBeTruthy();
    expect(screen.queryByText(/Pack and label 40 festive cookie gift boxes/i)).toBeNull();
  });

  it('supports Worker flow: Login -> Browse -> Filter empty state -> Task Detail -> Apply -> Applications -> Verify Phone -> Profile Edit/View', async () => {
    setupCleanRoute('/login');

    fireEvent.click(screen.getByRole('button', { name: 'Ananya (Worker)' }));
    await waitFor(() => {
      expect(screen.getByText('Browse gigs')).toBeTruthy();
    });

    // Bottom nav has Browse, Applications, Profile and NO Messages tab
    expect(screen.queryByText('Messages')).toBeNull();
    expect(screen.getAllByText('Applications').length).toBeGreaterThan(0);

    // Filter to non-matching query -> shows exact empty state copy
    fireEvent.change(screen.getByLabelText('Search gigs'), {
      target: { value: 'zzznonexistentquery' },
    });
    await waitFor(() => {
      expect(
        screen.getByText('No gigs match your filters - try widening them.')
      ).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    await waitFor(() => {
      expect(
        screen.getByText('Pack and label 40 festive cookie gift boxes')
      ).toBeTruthy();
    });

    // Open Task Detail and apply
    fireEvent.click(screen.getByText('Pack and label 40 festive cookie gift boxes'));
    await waitFor(() => {
      expect(screen.getByText('About this gig')).toBeTruthy();
    });
    expect(screen.getByRole('button', { name: /Report or block options/i })).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Short intro note'), {
      target: { value: 'I live nearby in Indiranagar and love packaging work!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() => {
      expect(screen.getByText('Your application')).toBeTruthy();
    });

    // Visit My Applications
    cleanup();
    setupCleanRoute('/my-applications');
    await waitFor(() => {
      expect(screen.getByText('My Applications')).toBeTruthy();
      expect(screen.getAllByText('Leave review').length).toBeGreaterThan(0);
    });

    // Visit Leave Review on completed gig (task_poster_proofread)
    cleanup();
    setupCleanRoute('/review/task_poster_proofread');
    await waitFor(() => {
      expect(screen.getByText('How was it?')).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('radio', { name: '5 stars' }));
    fireEvent.change(screen.getByLabelText('Comment (optional)'), {
      target: { value: 'Clear instructions and smooth handoff!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    await waitFor(() => {
      expect(screen.getByText('My Applications')).toBeTruthy();
    });

    // Visit Edit Profile and save
    cleanup();
    setupCleanRoute('/profile/edit');
    await waitFor(() => {
      expect(screen.getByText('Edit profile')).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText('Short bio'), {
      target: { value: 'Updated warm bio for Niva test.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));
    await waitFor(() => {
      expect(screen.getByText('Updated warm bio for Niva test.')).toBeTruthy();
    });

    // Visit Verify Phone
    cleanup();
    setupCleanRoute('/verify-phone');
    await waitFor(() => {
      expect(screen.getByText('Verify phone')).toBeTruthy();
    });
    expect(screen.getByText(/Demo: any 6 digits work/i)).toBeTruthy();
  });

  it('supports Poster flow: Login -> Post Task -> My Tasks -> Applicants -> Accept -> Complete -> Simulated Paid', async () => {
    setupCleanRoute('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Meera (Poster)' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'My Tasks' })).toBeTruthy();
    });
    expect(screen.queryByText('Messages')).toBeNull();

    // Check Post Task
    cleanup();
    setupCleanRoute('/tasks/new');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Post a gig' })).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText('Gig title'), {
      target: { value: 'Deliver pastry boxes to Indiranagar cafe' },
    });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Need quick evening delivery within 2 km radius.' },
    });
    fireEvent.change(screen.getByLabelText('Preferred gig date'), {
      target: { value: '2026-12-12' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Offline' }));
    expect(screen.getByLabelText('City')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Amount (INR ₹)'), {
      target: { value: '350' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Post gig' }));

    await waitFor(() => {
      expect(screen.getByText('Deliver pastry boxes to Indiranagar cafe')).toBeTruthy();
    });

    // Check Applicants and accept one applicant
    cleanup();
    setupCleanRoute('/my-tasks/task_canva_menu/applicants');
    await waitFor(() => {
      expect(screen.getByText(/Applicants for Design 3 warm-toned Canva/i)).toBeTruthy();
    });
    const acceptBtns = screen.getAllByRole('button', { name: 'Accept' });
    fireEvent.click(acceptBtns[0]);
    await waitFor(() => {
      expect(screen.getByText('Accepted')).toBeTruthy();
    });

    // Back on My Tasks -> Assigned tab -> Mark completed -> Mark paid (simulated)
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
