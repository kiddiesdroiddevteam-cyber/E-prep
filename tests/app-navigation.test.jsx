import React from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import AppNavigation from '../components/AppNavigation';
import { ThemeProvider } from '../contexts/ThemeContext';

const { auth } = vi.hoisted(() => ({ auth: { user: null, loading: false } }));

vi.mock('@tanstack/react-router', async () => {
  const React = await import('react');
  return { Link: ({ to, search, ...props }) => React.createElement('a', { href: to, ...props }) };
});
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('@/contexts/RouteLoadingContext', () => ({ useRouteLoading: () => ({ skipNextRouteLoader: vi.fn() }) }));

beforeEach(() => {
  auth.user = null;
  auth.loading = false;
});
afterEach(cleanup);

test('guest landing navigation shows sign-up and icon-free log-in without learner links', () => {
  render(<AppNavigation pathname="/" />, { wrapper: ThemeProvider });

  expect(screen.getAllByRole('link', { name: 'Sign up' })).toHaveLength(2);
  const loginLinks = screen.getAllByRole('link', { name: 'Log in' });
  expect(loginLinks.length).toBeGreaterThan(0);
  expect(loginLinks.every(link => !link.querySelector('svg'))).toBe(true);
  expect(screen.queryByRole('link', { name: 'Dashboard' })).toBeNull();
  expect(screen.queryByRole('link', { name: 'Exam access' })).toBeNull();
});

test('signed-in landing navigation removes the mobile dashboard shortcut', () => {
  auth.user = { id: 'student-1' };
  render(<AppNavigation pathname="/" />, { wrapper: ThemeProvider });

  expect(screen.getByRole('link', { name: 'Dashboard' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Quizzes' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'AI tutor' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Settings' })).toBeTruthy();
  expect(document.querySelector('.app-navigation-mobile-shortcut')).toBeNull();
  expect(screen.queryByRole('link', { name: 'Log in' })).toBeNull();
});
