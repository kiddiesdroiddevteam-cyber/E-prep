import { beforeEach, expect, test, vi } from 'vitest';
import { loadQuizAiInsight, readQuizAiInsights, saveQuizAiInsights } from '../services/quizAiInsightCache';

const recommendations = {
  videos: [{ title: 'Example lesson', url: 'https://www.youtube.com/watch?v=abcdefghijk' }],
  books: [],
};

beforeEach(() => { localStorage.clear(); vi.useRealTimers(); });

test('duplicate review requests share a call and reopening uses saved recommendations', async () => {
  let complete;
  const fetchRecommendations = vi.fn(() => new Promise(resolve => { complete = resolve; }));
  const first = loadQuizAiInsight('student', 'quiz', 'recommendations', fetchRecommendations);
  const second = loadQuizAiInsight('student', 'quiz', 'recommendations', fetchRecommendations);
  await Promise.resolve();
  expect(fetchRecommendations).toHaveBeenCalledTimes(1);
  complete(recommendations);
  expect(await first).toEqual(recommendations);
  expect(await second).toEqual(recommendations);
  expect(await loadQuizAiInsight('student', 'quiz', 'recommendations', fetchRecommendations)).toEqual(recommendations);
  expect(fetchRecommendations).toHaveBeenCalledTimes(1);
  expect(readQuizAiInsights('another-student', 'quiz')).toBeNull();
});

test('failed or empty recommendations remain retryable', async () => {
  const fetchRecommendations = vi.fn()
    .mockRejectedValueOnce(new Error('quota exceeded'))
    .mockResolvedValueOnce({ videos: [], books: [] })
    .mockResolvedValueOnce(recommendations);
  await expect(loadQuizAiInsight('student', 'retry-quiz', 'recommendations', fetchRecommendations)).rejects.toThrow('quota exceeded');
  await loadQuizAiInsight('student', 'retry-quiz', 'recommendations', fetchRecommendations);
  await loadQuizAiInsight('student', 'retry-quiz', 'recommendations', fetchRecommendations);
  expect(fetchRecommendations).toHaveBeenCalledTimes(3);
});

test('recommendations expire independently of a later analysis save', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2027-01-01T00:00:00Z'));
  saveQuizAiInsights('student', 'quiz', { recommendations });
  vi.setSystemTime(new Date('2027-01-07T00:00:00Z'));
  saveQuizAiInsights('student', 'quiz', { analysis: { summary: 'Review algebra.', weakTopics: ['Algebra'] } });
  expect(readQuizAiInsights('student', 'quiz').recommendations).toEqual(recommendations);
  vi.setSystemTime(new Date('2027-01-09T00:00:00Z'));
  expect(readQuizAiInsights('student', 'quiz').recommendations).toBeUndefined();
  expect(readQuizAiInsights('student', 'quiz').analysis.summary).toBe('Review algebra.');
  vi.useRealTimers();
});

test('a damaged browser cache can be replaced after a successful request', async () => {
  localStorage.setItem('iw-quiz-ai-insights-v2:student:quiz', '{broken');
  await loadQuizAiInsight('student', 'quiz', 'recommendations', () => Promise.resolve(recommendations));
  expect(readQuizAiInsights('student', 'quiz').recommendations).toEqual(recommendations);
});
