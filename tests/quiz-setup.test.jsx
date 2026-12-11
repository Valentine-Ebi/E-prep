import React from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import QuizSetup from '../components/quiz/QuizSetup';

const { fetchQuizData, authApi } = vi.hoisted(() => ({
  fetchQuizData: vi.fn(),
  authApi: vi.fn(),
}));

vi.mock('../services/apiService', () => ({ fetchQuizData, fetchTopics: async () => [] }));
vi.mock('../services/authApi', () => ({ authApi }));
vi.mock('../components/FadeInFromBottom', () => ({ FadeInFromBottom: ({ children }) => <div>{children}</div> }));

const catalog = [
  { examType: 'JAMB', subject: 'Mathematics', years: [2024] },
  { examType: 'WAEC', subject: 'English', years: [2023] },
  { examType: 'Junior WAEC', subject: 'Basic Science', years: [2] },
];

beforeEach(() => {
  vi.clearAllMocks();
  fetchQuizData.mockImplementation(async setQuizData => setQuizData(catalog));
});
afterEach(cleanup);

function access({ paidActive, trialActive, activeExams = {} }) {
  authApi.mockResolvedValue({
    membership: { active: paidActive || trialActive, paidActive, trialActive,
      trialEligible: trialActive, trialEndsAt: '2027-01-01', activeExams },
  });
}

test('trial shows all exams and can start past questions, but other sources stay locked', async () => {
  access({ paidActive: false, trialActive: true });
  const onStartQuiz = vi.fn();
  const user = userEvent.setup();
  render(<QuizSetup onStartQuiz={onStartQuiz} />);

  const exam = screen.getByLabelText('2. Choose an Exam Type');
  await waitFor(() => expect(Array.from(exam.options, option => option.textContent)).toEqual([
    'Select Exam Type', 'JAMB', 'WAEC', 'Junior WAEC',
  ]));
  expect(screen.getByRole('button', { name: 'Build from a topic' }).disabled).toBe(true);
  expect(screen.getByRole('button', { name: 'Use a PDF' }).disabled).toBe(true);

  await user.selectOptions(exam, 'WAEC');
  await user.selectOptions(screen.getByLabelText('3. Choose a Subject'), 'English');
  await user.selectOptions(screen.getByLabelText('4. Choose a Year'), '2023');
  await user.click(screen.getByRole('button', { name: 'Start Quiz' }));
  expect(onStartQuiz).toHaveBeenCalledWith(expect.objectContaining({
    selectedExamType: 'WAEC', selectedSubject: 'English', selectedYear: '2023',
  }));
});

test('a paid JAMB account sees only JAMB and can use the other sources', async () => {
  access({ paidActive: true, trialActive: true, activeExams: { jamb: '2027-01-01' } });
  render(<QuizSetup onStartQuiz={vi.fn()} />);

  const exam = screen.getByLabelText('2. Choose an Exam Type');
  await waitFor(() => expect(Array.from(exam.options, option => option.textContent)).toEqual([
    'Select Exam Type', 'JAMB',
  ]));
  expect(screen.getByRole('button', { name: 'Build from a topic' }).disabled).toBe(false);
  expect(screen.getByRole('button', { name: 'Use a PDF' }).disabled).toBe(false);
  expect(screen.queryByRole('option', { name: 'WAEC' })).toBeNull();
});

test('a failed catalog can be retried', async () => {
  access({ paidActive: false, trialActive: true });
  fetchQuizData.mockRejectedValueOnce(new Error('Service is unavailable. Please try again later.'));
  const user = userEvent.setup();
  render(<QuizSetup onStartQuiz={vi.fn()} />);

  expect(await screen.findByText('Service is unavailable. Please try again later.')).toBeTruthy();
  expect(screen.getByLabelText('2. Choose an Exam Type').disabled).toBe(true);
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(screen.getByRole('option', { name: 'JAMB' })).toBeTruthy());
});

test('an expired account cannot select an exam or start a quiz', async () => {
  access({ paidActive: false, trialActive: false });
  render(<QuizSetup onStartQuiz={vi.fn()} />);
  await waitFor(() => expect(screen.getByLabelText('2. Choose an Exam Type').disabled).toBe(true));
  expect(screen.queryByRole('option', { name: 'JAMB' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Start Quiz' }).disabled).toBe(true);
});
