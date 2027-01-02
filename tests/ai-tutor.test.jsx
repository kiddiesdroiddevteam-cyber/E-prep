import React from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AITutorPage from '../pages/AITutorPage';

const { getBillingAccess, generateTutorResponse, auth } = vi.hoisted(() => ({
  getBillingAccess: vi.fn(),
  generateTutorResponse: vi.fn(),
  auth: { user: { id: 'student-1', created_at: '2026-01-01T00:00:00.000Z' }, loading: false },
}));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('@/services/billingService', () => ({ getBillingAccess }));
vi.mock('@/services/geminiService', () => ({ generateTutorResponse }));
vi.mock('@tanstack/react-router', async () => {
  const React = await import('react');
  return { Link: ({ to, ...props }) => React.createElement('a', { href: to, ...props }) };
});

beforeEach(() => {
  auth.user = { id: 'student-1', created_at: '2026-01-01T00:00:00.000Z' };
  auth.loading = false;
  getBillingAccess.mockReset();
  generateTutorResponse.mockReset();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

test('AI Tutor waits until the first question to check paid access', async () => {
  const user = userEvent.setup();
  getBillingAccess.mockResolvedValue({ paidActive: false, trialActive: true });
  render(<AITutorPage />);

  expect(screen.getByRole('heading', { name: 'What are you working on?' })).toBeTruthy();
  expect(getBillingAccess).not.toHaveBeenCalled();

  await user.type(screen.getByLabelText('Your question'), 'Explain photosynthesis');
  await user.click(screen.getByRole('button', { name: 'Send question' }));

  expect(await screen.findByRole('heading', { name: 'Unlock the AI Tutor' })).toBeTruthy();
  expect(getBillingAccess).toHaveBeenCalledWith('student-1', '2026-01-01T00:00:00.000Z');
  expect(generateTutorResponse).not.toHaveBeenCalled();
});
