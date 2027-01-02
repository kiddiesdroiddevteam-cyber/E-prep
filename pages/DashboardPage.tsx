import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { motion, AnimatePresence } from 'framer-motion';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { authApi } from '@/services/authApi';
import {
  readFirstDashboardHistoryPage,
  readRecentDashboardScores,
  writeFirstDashboardHistoryPage,
  writeRecentDashboardScores,
  type DashboardQuizRow,
} from '@/services/dashboardQuizCache';
import ExamLogo, { examOptions } from '@/components/ExamLogo';
import { prefetchQuizCatalog } from '@/services/apiService';

type QuizRow = DashboardQuizRow;
type Membership = { active: boolean; paidActive: boolean; trialActive: boolean; trialEligible: boolean; trialEndsAt: string | null; paidUntil: string | null };
const EXAMS = ['Common Entrance', 'JAMB', 'WAEC', 'NECO', 'Junior WAEC'];
const SUBJECT_GROUPS = [
  { name: 'Core', subjects: ['Mathematics', 'English'] },
  { name: 'Sciences', subjects: ['Biology', 'Chemistry', 'Physics', 'Further Maths'] },
  { name: 'Humanities and social sciences', subjects: ['Economics', 'Government', 'Literature', 'Geography'] },
];
const QUIZ_HISTORY_PAGE_SIZE = 5;

const formatExamName = (exam?: string | null) => {
  const value = exam?.trim();
  if (!value) return 'Practice';

  const normalized = value.toLowerCase();
  const examOption = examOptions.find(option =>
    option.id === normalized.replace(/[\s_]+/g, '-') || option.label.toLowerCase() === normalized,
  );
  if (normalized === 'ai') return 'AI';
  return examOption?.label ?? value.replace(/\b[a-z]/g, letter => letter.toUpperCase());
};

const DashboardPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const initialScoreCache = useMemo(() => user ? readRecentDashboardScores(user.id) : null, [user?.id]);
  const initialHistoryCache = useMemo(() => user ? readFirstDashboardHistoryPage(user.id) : null, [user?.id]);
  const [membership, setMembership] = useState<Membership | null>(null);
  const [quizzes, setQuizzes] = useState<QuizRow[]>(() => initialScoreCache ?? []);
  const [scoresLoading, setScoresLoading] = useState(() => initialScoreCache === null);
  const [scoreHistoryError, setScoreHistoryError] = useState('');
  const [historyQuizzes, setHistoryQuizzes] = useState<QuizRow[]>(() => initialHistoryCache?.rows ?? []);
  const [historyCount, setHistoryCount] = useState(() => initialHistoryCache?.count ?? 0);
  const [historyPage, setHistoryPage] = useState(0);
  const [historySearch, setHistorySearch] = useState('');
  const [historyExam, setHistoryExam] = useState('all');
  const [historyLoading, setHistoryLoading] = useState(() => initialHistoryCache === null);
  const [historyError, setHistoryError] = useState('');
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [exam, setExam] = useState('');
  const [subjects, setSubjects] = useState<string[]>([]);
  const [targetScore, setTargetScore] = useState(80);
  const [saving, setSaving] = useState(false);
  const [onboardingError, setOnboardingError] = useState('');
  const onboardingDialogRef = useRef<HTMLElement | null>(null);
  const onboardingTriggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!user) {
      navigate({ to: '/auth' });
      return;
    }
    setOnboardingOpen(user.user_metadata?.onboarding_completed === false);
    setExam(user.user_metadata?.preferred_exam ?? '');
    setSubjects(Array.isArray(user.user_metadata?.preferred_subjects) ? user.user_metadata.preferred_subjects : []);
    const savedTargetScore = Number(user.user_metadata?.target_score ?? 80);
    setTargetScore(Number.isFinite(savedTargetScore) ? Math.min(100, Math.max(60, savedTargetScore)) : 80);

    prefetchQuizCatalog();
    let active = true;
    authApi<{ membership: Membership }>('/api/quiz/access')
      .then(result => { if (active) setMembership(result.membership); })
      .catch(() => { if (active) setMembership(null); });
    return () => { active = false; };
  }, [user, navigate]);

  useEffect(() => {
    if (!user) {
      setQuizzes([]);
      setScoresLoading(false);
      setScoreHistoryError('');
      return;
    }

    let active = true;
    const cachedScores = readRecentDashboardScores(user.id);
    setQuizzes(cachedScores ?? []);
    setScoresLoading(cachedScores === null);
    setScoreHistoryError('');
    const loadRecentScores = async () => {
      try {
        const { data, error } = await supabase.from('quizzes')
          .select('id, score, created_at, subject, exam')
          .eq('user_id', user.id)
          .eq('completed', true)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .limit(8);
        if (!active) return;
        if (error) throw error;
        const rows = (data ?? []) as QuizRow[];
        setQuizzes(rows);
        writeRecentDashboardScores(user.id, rows);
      } catch {
        if (active && cachedScores === null) {
          setQuizzes([]);
          setScoreHistoryError('We could not load your score progress. Refresh the dashboard to try again.');
        }
      } finally {
        if (active) setScoresLoading(false);
      }
    };

    void loadRecentScores();
    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    if (!user) {
      setHistoryQuizzes([]);
      setHistoryCount(0);
      setHistoryLoading(false);
      return;
    }

    let active = true;
    const hasHistoryFilters = Boolean(historySearch.trim()) || historyExam !== 'all';
    const cachedHistory = historyPage === 0 && !hasHistoryFilters ? readFirstDashboardHistoryPage(user.id) : null;
    if (historyPage === 0 && !hasHistoryFilters) {
      setHistoryQuizzes(cachedHistory?.rows ?? []);
      setHistoryCount(cachedHistory?.count ?? 0);
    } else if (hasHistoryFilters) {
      setHistoryQuizzes([]);
      setHistoryCount(0);
    }
    setHistoryLoading(cachedHistory === null);
    setHistoryError('');
    const loadHistoryPage = async () => {
      const firstRow = historyPage * QUIZ_HISTORY_PAGE_SIZE;
      try {
        let historyQuery = supabase.from('quizzes')
          .select('id, score, created_at, subject, exam', { count: 'exact' })
          .eq('user_id', user.id)
          .eq('completed', true);
        if (historyExam !== 'all') historyQuery = historyQuery.eq('exam', historyExam as 'jamb' | 'waec' | 'neco' | 'post_utme');
        const normalizedSearch = historySearch.trim().replace(/[\\%_]/g, '\\$&');
        if (normalizedSearch) historyQuery = historyQuery.ilike('subject', `%${normalizedSearch}%`);
        const { data, count, error } = await historyQuery
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(firstRow, firstRow + QUIZ_HISTORY_PAGE_SIZE - 1);
        if (!active) return;
        if (error) throw error;

        const total = count ?? 0;
        if (historyPage > 0 && firstRow >= total) {
          setHistoryCount(total);
          setHistoryPage(Math.max(0, Math.ceil(total / QUIZ_HISTORY_PAGE_SIZE) - 1));
          return;
        }
        const rows = (data ?? []) as QuizRow[];
        setHistoryQuizzes(rows);
        setHistoryCount(total);
        if (historyPage === 0 && !hasHistoryFilters) writeFirstDashboardHistoryPage(user.id, rows, total);
      } catch {
        if (!active) return;
        if (cachedHistory === null) {
          setHistoryQuizzes([]);
          setHistoryCount(0);
          setHistoryError('We could not load your quiz history. Refresh the dashboard to try again.');
        }
      } finally {
        if (active) setHistoryLoading(false);
      }
    };

    void loadHistoryPage();
    return () => { active = false; };
  }, [user?.id, historyPage, historySearch, historyExam]);

  const scoredQuizzes = useMemo(() => quizzes.slice(0, 8).filter((quiz): quiz is QuizRow & { score: number } => quiz.score !== null), [quizzes]);
  const average = scoredQuizzes.length
    ? Math.round(scoredQuizzes.reduce((sum, quiz) => sum + quiz.score, 0) / scoredQuizzes.length)
    : 0;
  const goalProgress = Math.min(100, Math.max(0, (average / targetScore) * 100));
  const latestScore = scoredQuizzes[0]?.score ?? 0;
  const firstName = (user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Learner').split(' ')[0];
  const selectedExamKey = exam.trim().toLowerCase().replace(/[\s-]+/g, '_');
  const selectedExamLogo = examOptions.find(option => option.label.toLowerCase() === exam.trim().toLowerCase())
    ?? examOptions.find(option => option.id.replace(/-/g, '_') === selectedExamKey || (option.id === 'jamb' && selectedExamKey === 'utme'));
  const sortedChartQuizzes = useMemo(() => [...scoredQuizzes].reverse(), [scoredQuizzes]);
  const chartDateLabel = (date: string) => new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short' }).format(new Date(date));
  const chartDescription = sortedChartQuizzes.map(quiz => `${chartDateLabel(quiz.created_at)}, ${quiz.subject || 'Practice quiz'}, ${quiz.score}%`).join('; ');

  const completeOnboarding = async (skip = false) => {
    if (!user || saving) return;
    setSaving(true);
    setOnboardingError('');
    try {
      const { error } = await supabase.auth.updateUser({ data: {
        onboarding_completed: true,
        preferred_exam: exam,
        preferred_subjects: subjects,
        target_score: targetScore,
        onboarding_completed_at: new Date().toISOString(),
      } });
      if (error) {
        setOnboardingError('We could not save your study preferences. Please try again.');
        return;
      }
      setOnboardingOpen(false);
      if (!skip) navigate({ to: '/quiz' });
    } catch {
      setOnboardingError('We could not save your study preferences. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const toggleSubject = (subject: string) => setSubjects(current => current.includes(subject) ? current.filter(item => item !== subject) : [...current, subject]);
  useEffect(() => {
    if (!onboardingOpen) {
      onboardingTriggerRef.current?.focus();
      onboardingTriggerRef.current = null;
      return;
    }

    const dialog = onboardingDialogRef.current;
    dialog?.focus();
    const backgroundMains = Array.from(document.querySelectorAll<HTMLElement>('main'));
    const previousInertValues = backgroundMains.map(main => main.inert);
    backgroundMains.forEach(main => { main.inert = true; });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) {
        event.preventDefault();
        setOnboardingOpen(false);
        return;
      }
      if (event.key !== 'Tab' || !dialog) return;

      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ));
      if (!focusable.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      backgroundMains.forEach((main, index) => { main.inert = previousInertValues[index]; });
    };
  }, [onboardingOpen, saving]);

  const openOnboarding = () => {
    onboardingTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setOnboardingError('');
    setStep(0);
    setOnboardingOpen(true);
  };

  return (
    <div className="ui-page">
      <main className="study-main dashboard-main min-h-screen px-4 pb-10 pt-6 sm:px-7 lg:px-8 lg:pt-8">
        <div className="dashboard-layout">
          <header className="dashboard-page-heading">
            <div>
              <h1>Welcome back, {firstName}</h1>
            </div>
          </header>

          <section className="dashboard-practice" aria-labelledby="dashboard-practice-title">
            <div className="dashboard-practice-copy">
              <h2 id="dashboard-practice-title">Ready for your next practice?</h2>
              <p>{exam ? `Continue preparing for ${exam} with a focused practice session.` : 'Choose an exam, subject, and year to open a set of past questions.'}</p>
              {membership?.trialActive && <p className="mt-2 text-sm">Your trial ends {new Date(membership.trialEndsAt!).toLocaleDateString('en-NG')}. <Link to="/subscription" className="font-semibold underline">View exam plans</Link></p>}
              {membership && !membership.active && <p className="mt-2 text-sm">Your trial has ended. <Link to="/subscription" className="font-semibold underline">Choose an exam plan to continue</Link>.</p>}
              <div className="dashboard-actions">
                <Link to={membership && !membership.active ? '/subscription' : '/quiz'} className="dashboard-primary-action">{membership && !membership.active ? 'View plans' : 'Start practising'} <ArrowForwardRoundedIcon sx={{ fontSize: 17 }} /></Link>
                <button type="button" onClick={openOnboarding} className="dashboard-secondary-action">Edit study plan</button>
              </div>
            </div>
            <aside className="dashboard-plan-summary" aria-label="Your study plan">
              <h3>Your study plan</h3>
              <div className="dashboard-plan-exam">
                {selectedExamLogo && <ExamLogo exam={selectedExamLogo} className="exam-logo--compact" />}
                <span>{exam || 'Choose an exam'}</span>
              </div>
              <p>Focus subjects</p>
              {subjects.length ? (
                <ul className="dashboard-subject-tags">{subjects.slice(0, 4).map(subject => <li key={subject}>{subject}</li>)}</ul>
              ) : <span className="dashboard-plan-empty">Add subjects to personalize your practice.</span>}
            </aside>
          </section>

          <div className="dashboard-overview-grid">
            <section className="ui-panel dashboard-panel dashboard-performance" aria-labelledby="dashboard-progress-title">
              <header className="dashboard-panel-heading">
                <div><h2 id="dashboard-progress-title">Score progress</h2><p>Scores from your recent completed quizzes</p></div>
                {scoredQuizzes.length > 0 && <span className="dashboard-latest-score">Latest <strong>{latestScore}%</strong></span>}
              </header>
              {scoresLoading ? <div className="dashboard-empty dashboard-progress-empty" role="status"><h3>Loading score progress…</h3><p>Your latest results will appear here shortly.</p></div>
                : scoreHistoryError ? <div className="dashboard-empty dashboard-progress-empty" role="alert"><h3>Score progress is unavailable</h3><p>{scoreHistoryError}</p></div>
                : scoredQuizzes.length ? <>
                <div className="dashboard-goal-progress">
                  <div><span>Recent average</span><strong>{average}%</strong><span className="dashboard-goal-label">Goal: {targetScore}%</span></div>
                  <div className="dashboard-score-meter" role="progressbar" aria-label="Recent average toward score goal" aria-valuemin={0} aria-valuemax={targetScore} aria-valuenow={Math.min(average, targetScore)}>
                    <span className="dashboard-score-meter-fill" style={{ transform: `scaleX(${goalProgress / 100})` }} />
                  </div>
                </div>
                <div className="dashboard-chart-wrap">
                  <div className="dashboard-chart-axis" aria-hidden="true"><span>100</span><span>75</span><span>50</span><span>25</span><span>0</span></div>
                  <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="dashboard-score-chart" role="img" aria-label={`Quiz scores by date, from 0 to 100 percent: ${chartDescription}`}>
                    {[8, 29, 50, 71, 92].map(y => <line key={y} x1="0" x2="100" y1={y} y2={y} className="dashboard-score-gridline" />)}
                    {sortedChartQuizzes.map((quiz, index) => {
                      const slotWidth = 92 / sortedChartQuizzes.length;
                      const barWidth = Math.min(8, slotWidth * 0.62);
                      const centerX = sortedChartQuizzes.length === 1 ? 50 : 4 + (index + 0.5) * slotWidth;
                      const barHeight = Math.max(1.2, quiz.score * 0.84);
                      const latest = index === sortedChartQuizzes.length - 1;
                      return (
                        <rect
                          key={`${quiz.id}-${quiz.created_at}`}
                          className={`dashboard-score-bar${latest ? ' is-latest' : ''}`}
                          x={centerX - barWidth / 2}
                          y={92 - barHeight}
                          width={barWidth}
                          height={barHeight}
                          rx="1.2"
                        >
                          <title>{`${quiz.subject || 'Practice quiz'} · ${chartDateLabel(quiz.created_at)} · ${quiz.score}%`}</title>
                        </rect>
                      );
                    })}
                  </svg>
                </div>
                <div className={`dashboard-chart-labels${sortedChartQuizzes.length === 1 ? ' is-single' : ''}`} aria-hidden="true">
                  {sortedChartQuizzes.length > 1
                    ? <><span>{chartDateLabel(sortedChartQuizzes[0].created_at)}</span><span>{chartDateLabel(sortedChartQuizzes[sortedChartQuizzes.length - 1].created_at)}</span></>
                    : <span>One quiz · {chartDateLabel(sortedChartQuizzes[0].created_at)}</span>}
                </div>
              </> : <div className="dashboard-empty dashboard-progress-empty"><h3>Your score history starts with a quiz.</h3><p>Complete a practice session to see your recent results here.</p></div>}
            </section>

            <section className="ui-panel dashboard-panel dashboard-priorities" aria-labelledby="dashboard-priorities-title">
              <header className="dashboard-panel-heading">
                <div><h2 id="dashboard-priorities-title">Focus subjects</h2><p>Your study priorities</p></div>
                <button type="button" onClick={openOnboarding} className="dashboard-text-action">Edit</button>
              </header>
              {subjects.length ? <ul className="dashboard-subject-progress">{subjects.slice(0, 4).map(subject => {
                const result = quizzes.find(quiz => quiz.subject?.toLowerCase() === subject.toLowerCase() && quiz.score !== null);
                const score = result?.score ?? 0;
                return <li key={subject}>
                  <div className="dashboard-subject-progress-heading"><span>{subject}</span><span>{result ? `${score}% latest` : 'Not practised yet'}</span></div>
                  <div className="dashboard-progress-track" aria-hidden="true"><span style={{ width: `${result ? score : 0}%` }} /></div>
                </li>;
              })}</ul> : <div className="dashboard-empty dashboard-subject-empty"><h3>Choose your focus subjects</h3><p>We’ll show your latest results for each subject here.</p><button type="button" onClick={openOnboarding} className="dashboard-text-action">Set study priorities <ArrowForwardRoundedIcon sx={{ fontSize: 16 }} /></button></div>}
            </section>
          </div>

          <section className="ui-panel dashboard-panel dashboard-recent" aria-labelledby="dashboard-recent-title">
            <header className="dashboard-panel-heading dashboard-recent-heading">
              <div><h2 id="dashboard-recent-title">Quiz history</h2><p>Review any completed practice session</p></div>
              <Link to="/quiz" className="dashboard-text-action dashboard-recent-new-quiz">Start a new quiz <ArrowForwardRoundedIcon sx={{ fontSize: 16 }} /></Link>
            </header>
            <div className="dashboard-history-filters">
              <label><span>Find a subject</span><input type="search" value={historySearch} onChange={event => { setHistorySearch(event.target.value); setHistoryPage(0); }} placeholder="e.g. Mathematics" /></label>
              <label><span>Exam</span><select value={historyExam} onChange={event => { setHistoryExam(event.target.value); setHistoryPage(0); }}><option value="all">All exams</option><option value="jamb">JAMB</option><option value="waec">WAEC</option><option value="neco">NECO</option><option value="post_utme">Post-UTME</option></select></label>
            </div>
            {historyLoading && historyQuizzes.length === 0 ? <p className="dashboard-history-status" role="status">Loading your quiz history…</p>
              : historyError ? <p className="dashboard-history-error" role="alert">{historyError}</p>
              : historyQuizzes.length ? <>
                <div className={`dashboard-history-table-wrap${historyCount > QUIZ_HISTORY_PAGE_SIZE ? ' is-paginated' : ''}`} aria-busy={historyLoading}>
                {historyLoading && <span className="sr-only" role="status">Loading quiz history page {historyPage + 1}</span>}
                <table className="dashboard-quiz-table">
                <thead><tr><th scope="col">Practice set</th><th scope="col">Completed</th><th scope="col">Score</th><th scope="col" aria-label="Quiz actions" /></tr></thead>
                <tbody>{historyQuizzes.map(quiz => <tr key={quiz.id}>
                  <td><div className="dashboard-quiz-name"><strong>{quiz.subject || 'Practice quiz'}</strong><span>{formatExamName(quiz.exam)}</span></div></td>
                  <td><time>{new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(quiz.created_at))}</time></td>
                  <td className="dashboard-quiz-score">{quiz.score === null ? '—' : `${quiz.score}%`}</td>
                  <td><Link to="/quiz" search={{ quizId: quiz.id }} className="dashboard-review-action" aria-label={`Review ${quiz.subject || 'practice quiz'} from ${new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(quiz.created_at))}`}>Review <ArrowForwardRoundedIcon sx={{ fontSize: 16 }} /></Link></td>
                </tr>)}</tbody>
                </table>
                </div>
                {historyCount > QUIZ_HISTORY_PAGE_SIZE && <nav className="dashboard-history-pagination" aria-label="Quiz history pagination">
                  <p aria-live="polite">Showing {historyPage * QUIZ_HISTORY_PAGE_SIZE + 1}–{Math.min((historyPage + 1) * QUIZ_HISTORY_PAGE_SIZE, historyCount)} of {historyCount}</p>
                  <div className="dashboard-history-pagination-controls">
                    <button type="button" className="dashboard-history-page-button" disabled={historyPage === 0 || historyLoading} onClick={() => setHistoryPage(page => Math.max(0, page - 1))}>Previous</button>
                    <button type="button" className="dashboard-history-page-button" disabled={(historyPage + 1) * QUIZ_HISTORY_PAGE_SIZE >= historyCount || historyLoading} onClick={() => setHistoryPage(page => page + 1)}>Next</button>
                  </div>
                </nav>}
              </> : Boolean(historySearch.trim()) || historyExam !== 'all'
                ? <div className="dashboard-empty dashboard-recent-empty"><h3>No matching quizzes</h3><p>Try another subject or exam, or clear your filters.</p><button type="button" onClick={() => { setHistorySearch(''); setHistoryExam('all'); setHistoryPage(0); }} className="dashboard-text-action">Clear filters</button></div>
                : <div className="dashboard-empty dashboard-recent-empty"><h3>No completed quizzes yet</h3><p>Your finished practice sessions will appear here.</p><Link to="/quiz" className="dashboard-text-action">Choose a practice set <ArrowForwardRoundedIcon sx={{ fontSize: 16 }} /></Link></div>}
          </section>
        </div>
      </main>

      <AnimatePresence>
        {onboardingOpen && <motion.div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#172947]/55 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.section ref={onboardingDialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="onboarding-title" className="dashboard-onboarding relative w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-[0_24px_80px_rgba(25,31,46,.25)]" initial={{ opacity: 0, y: 18, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10 }}>
            <div className="h-1.5 bg-slate-100"><div className="h-full bg-[#2E69BF] transition-all" style={{ width: `${((step + 1) / 3) * 100}%` }} /></div>
            <button type="button" aria-label="Skip onboarding" onClick={() => void completeOnboarding(true)} className="absolute right-4 top-4 rounded-full p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900"><CloseRoundedIcon fontSize="small" /></button>
            <div className="p-6 sm:p-8">
              <div className="mb-6 flex items-center gap-2 text-base font-bold uppercase tracking-[.16em] text-[#172947]"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EAF2FC]"><AutoAwesomeRoundedIcon fontSize="small" /></span>Personalize your practice <span className="ml-auto text-slate-600">{step + 1} of 3</span></div>
              {step === 0 && <div><h2 id="onboarding-title" className="text-2xl font-bold tracking-tight">What are you preparing for?</h2><p className="mt-2 text-base leading-6 text-slate-500">We’ll shape your practice around the exam that matters to you.</p><div className="mt-6 grid grid-cols-2 gap-3">{EXAMS.map(item => <button key={item} type="button" onClick={() => setExam(item)} aria-pressed={exam === item} className={`flex min-h-16 items-center justify-between rounded-xl border px-4 text-left text-base font-semibold transition ${exam === item ? 'border-[#2E69BF] bg-[#EAF2FC] text-[#172947]' : 'border-slate-200 text-slate-700 hover:border-[#B7CCE8]'}`}>{item}{exam === item && <CheckRoundedIcon fontSize="small" />}</button>)}</div></div>}
              {step === 1 && <div><h2 id="onboarding-title" className="text-2xl font-bold tracking-tight">Which subjects should we focus on?</h2><p className="mt-2 text-base leading-6 text-slate-500">Pick the subjects you want to practise. They’re grouped to make the choices easier to scan, and you can change them any time.</p><div className="dashboard-onboarding-subject-groups">{SUBJECT_GROUPS.map(group => <fieldset key={group.name}><legend>{group.name}</legend><div>{group.subjects.map(item => <button key={item} type="button" onClick={() => toggleSubject(item)} aria-pressed={subjects.includes(item)} className={`rounded-full border px-3.5 py-2 text-base font-medium transition ${subjects.includes(item) ? 'border-[#2E69BF] bg-[#2E69BF] text-white' : 'border-slate-200 text-slate-700 hover:border-[#B7CCE8] hover:bg-[#EAF2FC]'}`}>{subjects.includes(item) ? '✓ ' : '+ '}{item}</button>)}</div></fieldset>)}</div><p className="mt-4 text-base text-slate-600">{subjects.length} selected</p></div>}
              {step === 2 && <div><h2 id="onboarding-title" className="text-2xl font-bold tracking-tight">Set a score to aim for</h2><p className="mt-2 text-base leading-6 text-slate-500">A clear goal turns practice into progress. Pick a target that feels motivating.</p><div className="mt-8 rounded-xl bg-[#EAF2FC] px-5 py-6 text-center"><div className="text-5xl font-bold tracking-tight text-[#172947]">{targetScore}%</div><p className="mt-1 text-base text-slate-500">Your target score</p><input aria-label="Target score" type="range" min="60" max="100" step="5" value={targetScore} onChange={event => setTargetScore(Number(event.target.value))} className="mt-6 w-full accent-[#2E69BF]" /><div className="mt-1 flex justify-between text-base text-slate-600"><span>60%</span><span>100%</span></div></div><p className="mt-4 flex items-center gap-2 text-base text-slate-600"><CheckRoundedIcon className="text-emerald-600" fontSize="small" />Your plan is ready when you are.</p></div>}
              {onboardingError && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-base text-red-700">{onboardingError}</p>}
              <div className="mt-8 flex items-center justify-between gap-3"><button type="button" onClick={() => step ? setStep(value => value - 1) : void completeOnboarding(true)} className="rounded-lg px-4 py-2.5 text-base font-semibold text-slate-500 hover:bg-slate-100">{step ? 'Back' : 'Skip for now'}</button><button type="button" disabled={saving || (step === 0 && !exam) || (step === 1 && !subjects.length)} aria-busy={saving} onClick={() => step < 2 ? setStep(value => value + 1) : void completeOnboarding()} className="inline-flex items-center gap-2 rounded-lg bg-[#2E69BF] px-5 py-2.5 text-base font-semibold text-white transition hover:bg-[#1E4E90] disabled:cursor-not-allowed disabled:opacity-50">{saving ? 'Saving…' : step === 2 ? 'Build my study plan' : 'Continue'}{!saving && <ArrowForwardRoundedIcon fontSize="small" />}</button></div>
            </div>
          </motion.section>
        </motion.div>}
      </AnimatePresence>
    </div>
  );
};

export default DashboardPage;
