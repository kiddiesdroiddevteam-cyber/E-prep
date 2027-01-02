import React from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import QuizSetup from '../components/quiz/QuizSetup';

const { fetchQuizData, authApi } = vi.hoisted(() => ({
  fetchQuizData: vi.fn(),
  authApi: vi.fn(),
}));

vi.mock('../services/apiService', () => ({
  fetchQuizData,
  fetchTopics: async () => [],
}));
vi.mock('../services/authApi', () => ({ authApi }));

const catalog = [
  { examType: 'JAMB', subject: 'English Language', years: [2024] },
  { examType: 'JAMB', subject: 'Mathematics', years: [2024] },
  { examType: 'JAMB', subject: 'Physics', years: [2024] },
  { examType: 'JAMB', subject: 'Chemistry', years: [2024] },
  { examType: 'JAMB', subject: 'Biology', years: [2024] },
  { examType: 'WAEC', subject: 'English Language', years: [2024] },
  { examType: 'WAEC', subject: 'Mathematics', years: [2024] },
  { examType: 'NECO', subject: 'Mathematics', years: [2024] },
  { examType: 'Common Entrance', subject: 'Mathematics', years: [2024] },
  { examType: 'Junior WAEC', subject: 'Mathematics', years: [2024] },
];

beforeEach(() => {
  vi.clearAllMocks();
  fetchQuizData.mockImplementation(async setQuizData => setQuizData(catalog));
  authApi.mockResolvedValue({
    membership: {
      active: true,
      paidActive: true,
      trialActive: false,
      trialEligible: false,
      trialEndsAt: null,
      activeExams: { 'common-entrance': 'paid', 'junior-waec': 'paid', jamb: 'paid', waec: 'paid', neco: 'paid' },
    },
  });
});
afterEach(cleanup);

const chooseQuizOption = async (user, label, value) => {
  await user.click(screen.getByRole('combobox', { name: label }));
  await user.click(await screen.findByRole('option', { name: value }));
};

const chooseExamSubjectAndYear = async (user, examName, subjectName) => {
  await chooseQuizOption(user, 'Exam', examName);
  await chooseQuizOption(user, 'Subject', subjectName);
  await chooseQuizOption(user, 'Year', '2024');
};

test('practice lets students set a custom time limit', async () => {
  const user = userEvent.setup();
  const onStartQuiz = vi.fn();
  render(<QuizSetup onStartQuiz={onStartQuiz} />);

  await chooseExamSubjectAndYear(user, 'WAEC', 'Mathematics');
  await user.clear(screen.getByLabelText('Time limit'));
  await user.type(screen.getByLabelText('Time limit'), '25');
  await user.click(screen.getAllByRole('button', { name: 'Start practice' })[0]);

  expect(onStartQuiz).toHaveBeenCalledWith(expect.objectContaining({
    selectedExamType: 'WAEC',
    selectedSubject: 'Mathematics',
    selectedYear: '2024',
    numQuestions: 10,
    durationSeconds: 25 * 60,
  }));
});

test('non-JAMB exam types offer a fixed 30-question, 30-minute subject mock', async () => {
  const user = userEvent.setup();
  const onStartQuiz = vi.fn();
  render(<QuizSetup onStartQuiz={onStartQuiz} />);

  await chooseExamSubjectAndYear(user, 'WAEC', 'Mathematics');
  await user.click(screen.getByRole('button', { name: /Subject mock/ }));
  await chooseQuizOption(user, 'Year', '2024');

  expect(screen.getByText('30 minutes')).toBeTruthy();
  expect(screen.getByText('30', { selector: 'dd' })).toBeTruthy();
  await user.click(screen.getAllByRole('button', { name: 'Start subject mock' })[0]);

  expect(onStartQuiz).toHaveBeenCalledWith(expect.objectContaining({
    selectedExamType: 'WAEC',
    selectedSubject: 'Mathematics',
    selectedSubjects: ['Mathematics'],
    selectedYear: '2024',
    sessionKind: 'mock',
    numQuestions: 30,
    durationSeconds: 30 * 60,
  }));
});

test('every catalog exam type offers both practice and mock session choices', async () => {
  const user = userEvent.setup();
  render(<QuizSetup onStartQuiz={vi.fn()} />);

  await chooseQuizOption(user, 'Exam', 'JAMB');
  for (const examName of ['JAMB', 'WAEC', 'Common Entrance', 'Junior WAEC', 'NECO']) {
    if (examName !== 'JAMB') await chooseQuizOption(user, 'Exam', examName);
    expect(screen.getByRole('button', { name: /^Practice/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Full JAMB mock|Subject mock/ })).toBeTruthy();
  }
});

test('JAMB keeps the English plus three subject full mock and fixed two-hour timer', async () => {
  const user = userEvent.setup();
  const onStartQuiz = vi.fn();
  render(<QuizSetup onStartQuiz={onStartQuiz} />);

  await chooseQuizOption(user, 'Exam', 'JAMB');
  await user.click(screen.getByRole('button', { name: /Full JAMB mock/ }));
  await chooseQuizOption(user, 'Other subject 1', 'Mathematics');
  await chooseQuizOption(user, 'Other subject 2', 'Physics');
  await chooseQuizOption(user, 'Other subject 3', 'Chemistry');
  await chooseQuizOption(user, 'Exam year', '2024');
  await user.click(screen.getAllByRole('button', { name: 'Start full mock' })[0]);

  expect(onStartQuiz).toHaveBeenCalledWith(expect.objectContaining({
    selectedExamType: 'JAMB',
    selectedSubjects: ['English Language', 'Mathematics', 'Physics', 'Chemistry'],
    selectedYear: '2024',
    sessionKind: 'mock',
    numQuestions: 180,
    durationSeconds: 120 * 60,
  }));
});

test('catalog loading errors can be retried', async () => {
  fetchQuizData
    .mockRejectedValueOnce(new Error('Service is unavailable. Please try again later.'))
    .mockImplementationOnce(async setQuizData => setQuizData([{ examType: 'WAEC', subject: 'Mathematics', years: [2024] }]));
  const user = userEvent.setup();
  render(<QuizSetup onStartQuiz={vi.fn()} />);

  expect(await screen.findByText('Service is unavailable. Please try again later.')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  await user.click(await screen.findByRole('combobox', { name: 'Exam' }));
  expect(await screen.findByRole('option', { name: 'WAEC' })).toBeTruthy();
});
