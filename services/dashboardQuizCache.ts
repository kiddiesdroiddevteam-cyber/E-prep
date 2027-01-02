export interface DashboardQuizRow {
  id: string;
  score: number | null;
  created_at: string;
  subject: string | null;
  exam?: string | null;
}

interface StoredRows {
  version: 1;
  rows: DashboardQuizRow[];
  savedAt: number;
}

interface StoredHistory extends StoredRows {
  count: number;
}

const scoreCacheKey = (userId: string) => `iw-dashboard-scores-v1:${userId}`;
const historyCacheKey = (userId: string) => `iw-dashboard-history-v1:${userId}`;

const isQuizRow = (value: unknown): value is DashboardQuizRow => {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<DashboardQuizRow>;
  return typeof row.id === 'string'
    && (row.score === null || (typeof row.score === 'number' && Number.isFinite(row.score)))
    && typeof row.created_at === 'string'
    && (row.subject === null || typeof row.subject === 'string')
    && (row.exam === undefined || row.exam === null || typeof row.exam === 'string');
};

const readRows = (key: string): DashboardQuizRow[] | null => {
  try {
    const stored = JSON.parse(localStorage.getItem(key) || 'null') as Partial<StoredRows> | null;
    if (stored?.version !== 1 || !Array.isArray(stored.rows) || !stored.rows.every(isQuizRow)) return null;
    return stored.rows;
  } catch {
    return null;
  }
};

const newestFirst = (rows: DashboardQuizRow[]) => [...rows].sort((left, right) => {
  const dateDelta = Date.parse(right.created_at) - Date.parse(left.created_at);
  return Number.isFinite(dateDelta) && dateDelta !== 0 ? dateDelta : right.id.localeCompare(left.id);
});

export function readRecentDashboardScores(userId: string): DashboardQuizRow[] | null {
  return readRows(scoreCacheKey(userId));
}

export function writeRecentDashboardScores(userId: string, rows: DashboardQuizRow[]): void {
  try {
    const stored: StoredRows = { version: 1, rows: newestFirst(rows).slice(0, 8), savedAt: Date.now() };
    localStorage.setItem(scoreCacheKey(userId), JSON.stringify(stored));
  } catch { /* The dashboard can still load directly from Supabase. */ }
}

export function readFirstDashboardHistoryPage(userId: string): { rows: DashboardQuizRow[]; count: number } | null {
  try {
    const stored = JSON.parse(localStorage.getItem(historyCacheKey(userId)) || 'null') as Partial<StoredHistory> | null;
    if (stored?.version !== 1 || !Array.isArray(stored.rows) || !stored.rows.every(isQuizRow)
      || !Number.isInteger(stored.count) || Number(stored.count) < 0) return null;
    return { rows: stored.rows, count: Number(stored.count) };
  } catch {
    return null;
  }
}

export function writeFirstDashboardHistoryPage(userId: string, rows: DashboardQuizRow[], count: number): void {
  try {
    const stored: StoredHistory = {
      version: 1,
      rows: newestFirst(rows).slice(0, 5),
      count: Math.max(0, Math.trunc(count)),
      savedAt: Date.now(),
    };
    localStorage.setItem(historyCacheKey(userId), JSON.stringify(stored));
  } catch { /* The dashboard can still load directly from Supabase. */ }
}

export function cacheCompletedDashboardQuiz(userId: string, row: DashboardQuizRow): void {
  const scores = readRecentDashboardScores(userId) ?? [];
  writeRecentDashboardScores(userId, [row, ...scores.filter(item => item.id !== row.id)]);

  const history = readFirstDashboardHistoryPage(userId);
  const alreadyPresent = history?.rows.some(item => item.id === row.id) ?? false;
  writeFirstDashboardHistoryPage(
    userId,
    [row, ...(history?.rows ?? []).filter(item => item.id !== row.id)],
    history ? history.count + (alreadyPresent ? 0 : 1) : 1,
  );
}
