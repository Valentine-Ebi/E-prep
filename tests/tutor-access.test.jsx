import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import AITutorPage from '../pages/AITutorPage';

const { authApi, generateTutorResponse } = vi.hoisted(() => ({
  authApi: vi.fn(),
  generateTutorResponse: vi.fn(),
}));

vi.mock('../services/authApi', () => ({ authApi }));
vi.mock('../services/geminiService', () => ({ generateTutorResponse }));
afterEach(cleanup);

test('trial users see the tutor paywall instead of the message form', async () => {
  authApi.mockResolvedValue({ membership: { paidActive: false } });
  render(<AITutorPage />);
  expect(await screen.findByText(/AI tutor is available with an active paid exam plan/)).toBeTruthy();
  expect(screen.queryByLabelText('Your question')).toBeNull();
  expect(screen.getByRole('link', { name: 'View exam plans' })).toBeTruthy();
});

test('paid users can open the AI tutor', async () => {
  authApi.mockResolvedValue({ membership: { paidActive: true } });
  render(<AITutorPage />);
  expect(await screen.findByLabelText('Your question')).toBeTruthy();
});
