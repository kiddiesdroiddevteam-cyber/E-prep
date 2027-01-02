import type { Analysis, Recommendation } from '../types';

export interface QuizAiInsights {
  analysis?: Analysis;
  recommendations?: Recommendation;
}

interface StoredQuizAiInsights {
  version: 2;
  analysis?: Analysis;
  recommendations?: Recommendation;
  recommendationsSavedAt?: number;
  updatedAt: number;
}

const cacheKey = (userId: string, quizId: string) => `iw-quiz-ai-insights-v2:${userId}:${quizId}`;
const recommendationsMaxAge = 7 * 24 * 60 * 60 * 1000;
const pendingInsights = new Map<string, Promise<unknown>>();

const isRecommendation = (value: unknown): value is Recommendation => {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Recommendation;
  return Array.isArray(candidate.videos) && candidate.videos.length > 0
    && candidate.videos.every(video => video && typeof video.title === 'string' && typeof video.url === 'string')
    && Array.isArray(candidate.books)
    && candidate.books.every(book => book && typeof book.title === 'string' && typeof book.author === 'string');
};

const isAnalysis = (value: unknown): value is Analysis => Boolean(
  value && typeof value === 'object'
  && typeof (value as Analysis).summary === 'string'
  && Array.isArray((value as Analysis).weakTopics)
  && (value as Analysis).weakTopics.every(topic => typeof topic === 'string'),
);

export function readQuizAiInsights(userId: string | undefined, quizId: string): QuizAiInsights | null {
  if (!userId || !quizId || typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(cacheKey(userId, quizId));
    if (!raw) return null;
    const stored = JSON.parse(raw) as Partial<StoredQuizAiInsights>;
    if (stored.version !== 2) return null;
    return {
      ...(isAnalysis(stored.analysis) ? { analysis: stored.analysis } : {}),
      ...(isRecommendation(stored.recommendations)
        && typeof stored.recommendationsSavedAt === 'number'
        && Date.now() - stored.recommendationsSavedAt < recommendationsMaxAge
        ? { recommendations: stored.recommendations } : {}),
    };
  } catch {
    return null;
  }
}

export function saveQuizAiInsights(
  userId: string | undefined,
  quizId: string,
  insights: QuizAiInsights,
): void {
  if (!userId || !quizId || typeof localStorage === 'undefined') return;
  try {
    const current = readQuizAiInsights(userId, quizId) ?? {};
    let previous: Partial<StoredQuizAiInsights> = {};
    try { previous = JSON.parse(localStorage.getItem(cacheKey(userId, quizId)) || '{}') ?? {}; }
    catch { /* Replace a damaged cache with the new insight. */ }
    const stored: StoredQuizAiInsights = {
      version: 2,
      updatedAt: Date.now(),
      ...(current.analysis ? { analysis: current.analysis } : {}),
      ...(insights.analysis ? { analysis: insights.analysis } : {}),
      ...(current.recommendations ? {
        recommendations: current.recommendations,
        recommendationsSavedAt: previous.recommendationsSavedAt,
      } : {}),
      ...(isRecommendation(insights.recommendations) ? {
        recommendations: insights.recommendations,
        recommendationsSavedAt: Date.now(),
      } : {}),
    };
    localStorage.setItem(cacheKey(userId, quizId), JSON.stringify(stored));
  } catch {
    // The result page still works if browser storage is unavailable or full.
  }
}

/** Share requests across review remounts, and retain only successful insights. */
export function loadQuizAiInsight<K extends keyof QuizAiInsights>(
  userId: string | undefined,
  quizId: string,
  kind: K,
  fetchInsight: () => Promise<NonNullable<QuizAiInsights[K]>>,
): Promise<NonNullable<QuizAiInsights[K]>> {
  if (!userId || !quizId) return fetchInsight();
  const cached = readQuizAiInsights(userId, quizId)?.[kind];
  if (cached) return Promise.resolve(cached);
  const key = `${cacheKey(userId, quizId)}:${kind}`;
  const pending = pendingInsights.get(key);
  if (pending) return pending as Promise<NonNullable<QuizAiInsights[K]>>;
  const request = Promise.resolve().then(fetchInsight).then(insight => {
    saveQuizAiInsights(userId, quizId, { [kind]: insight });
    return insight;
  }).finally(() => { pendingInsights.delete(key); });
  pendingInsights.set(key, request);
  return request;
}
