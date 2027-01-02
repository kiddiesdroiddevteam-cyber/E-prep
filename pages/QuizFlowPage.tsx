import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { v4 as uuidv4 } from 'uuid';
import QuizSetup from '../components/quiz/QuizSetup';
import QuizPlayer from '../components/quiz/QuizPlayer';
import QuizResults from '../components/quiz/QuizResults';
import { Quiz, QuizSettings, UserAnswer, QuizResult, QuizMode, Question, QuizProgress } from '../types';
import { transformQuestions } from '@/helper/transformQuestions';
import { generateQuizQuestionsFromPdf, generateQuizQuestionsFromTopic } from '../services/geminiService'; // Assuming you put both functions here
import { fetchAlocQuestions } from '../services/alocApiService';
import { fetchQuizCatalog } from '../services/apiService';
import { getMissedQuestions } from '@/services/weaknessDrillService';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '../integrations/supabase/client';
import { normalizeExamType } from '@/services/billingService';
import { cacheCompletedDashboardQuiz } from '@/services/dashboardQuizCache';
import LoadingIndicator from '@/components/ui/LoadingIndicator';

type QuizFlowState = 'restoring' | 'setup' | 'loading' | 'playing' | 'results';
type ResultSaveState = 'idle' | 'saving' | 'saved' | 'failed';

const restoreLoadingMessages = [
  'Checking your saved quiz…',
  'Loading your questions…',
  'Restoring your answers…',
  'Getting your quiz ready…',
];

type StoredQuizSession = {
  version: 1;
  quiz: Quiz;
  progress: QuizProgress;
};

const isQuiz = (value: unknown): value is Quiz => {
  if (!value || typeof value !== 'object') return false;
  const quiz = value as Quiz;
  return typeof quiz.id === 'string'
    && !!quiz.settings && typeof quiz.settings === 'object'
    && Array.isArray(quiz.questions) && quiz.questions.length > 0
    && quiz.questions.every(question => question && typeof question.id === 'string' && typeof question.prompt === 'string' && Array.isArray(question.choices));
};

const saveQuizSession = (key: string, quiz: Quiz, progress: QuizProgress) => {
  try {
    const quizForStorage = { ...quiz, settings: { ...quiz.settings, pdfExtractedText: undefined } };
    localStorage.setItem(key, JSON.stringify({ version: 1, quiz: quizForStorage, progress } satisfies StoredQuizSession));
    return true;
  } catch {
    return false;
  }
};

const readQuizSession = (key: string): StoredQuizSession | null => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Partial<StoredQuizSession>;
    if (saved.version !== 1 || !isQuiz(saved.quiz) || !saved.progress || !Number.isFinite(saved.progress.expiresAt)) {
      localStorage.removeItem(key);
      return null;
    }

    const currentQuestionIndex = Number.isInteger(saved.progress.currentQuestionIndex)
      ? Math.max(0, Math.min(saved.progress.currentQuestionIndex, saved.quiz.questions.length - 1))
      : 0;
    const answerMap = saved.progress.answers && typeof saved.progress.answers === 'object' ? saved.progress.answers : {};
    const answers = Object.fromEntries(Object.entries(answerMap).filter(([questionId, answer]) => {
      const question = saved.quiz!.questions.find(item => item.id === questionId);
      return question && Number.isInteger(answer) && Number(answer) >= 0 && Number(answer) < question.choices.length;
    })) as Record<string, number>;

    return {
      version: 1,
      quiz: saved.quiz,
      progress: { currentQuestionIndex, answers, expiresAt: saved.progress.expiresAt },
    };
  } catch {
    try { localStorage.removeItem(key); } catch { /* Ignore unavailable storage. */ }
    return null;
  }
};

const shuffledQuestions = <T,>(questions: T[], count: number): T[] => {
  const shuffled = [...questions];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled.slice(0, count);
};

const jambMockQuestionCount = (subject: string) => /english/i.test(subject) ? 60 : 40;

const fetchRandomMockQuestions = async (subject: string, examType: string, years: number[], count: number): Promise<Question[]> => {
  const shuffledYears = shuffledQuestions([...new Set(years)], years.length);
  const questionPool: Question[] = [];

  for (let index = 0; index < shuffledYears.length; index += 4) {
    const yearBatch = shuffledYears.slice(index, index + 4);
    const results = await Promise.allSettled(yearBatch.map(async year => {
      const response = await fetchAlocQuestions({ subject, year, type: examType });
      return transformQuestions(response).questions;
    }));

    results.forEach(result => {
      if (result.status === 'fulfilled') {
        questionPool.push(...result.value.map(question => ({ ...question, topicId: subject })));
      } else if (!(result.reason instanceof Error && result.reason.message === 'No questions were found for that selection.')) {
        throw result.reason;
      }
    });
  }

  const uniqueQuestions = [...new Map(questionPool.map(question => [
    `${question.prompt.trim().toLocaleLowerCase()}::${question.choices.join('|').trim().toLocaleLowerCase()}`,
    question,
  ])).values()];
  if (uniqueQuestions.length < count) throw new Error('MOCK_QUESTION_SHORTAGE');
  return shuffledQuestions(uniqueQuestions, count);
};

const QuizFlowPage: React.FC = () => {
  const [flowState, setFlowState] = useState<QuizFlowState>('restoring');
  const [restoreMessageIndex, setRestoreMessageIndex] = useState(0);
  const [questionLoadingLabel, setQuestionLoadingLabel] = useState('Preparing your questions…');
  const [currentQuiz, setCurrentQuiz] = useState<Quiz | null>(null);
  const [quizProgress, setQuizProgress] = useState<QuizProgress | null>(null);
  const [quizResult, setQuizResult] = useState<QuizResult | null>(null);
  const [resultSaveState, setResultSaveState] = useState<ResultSaveState>('idle');
  const [resultSaveError, setResultSaveError] = useState<string | null>(null);
  const completedSaveStepsRef = useRef<{ quizId: string; quiz: boolean; attempt: boolean; result: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { user } = useAuth();
  const navigate = useNavigate();
 const { quizId } = useSearch({ strict: false }) as { quizId?: string };
 const activeSessionKey = user ? `iw-active-quiz-v1:${user.id}` : null;
// const quizId = searchParams.get("quizId");

  useEffect(() => {
    setRestoreMessageIndex(0);
    if (flowState !== 'restoring') return;

    const intervalId = window.setInterval(() => {
      setRestoreMessageIndex(index => (index + 1) % restoreLoadingMessages.length);
    }, 1600);

    return () => window.clearInterval(intervalId);
  }, [flowState]);

  useEffect(() => {
    if (!activeSessionKey) {
      setFlowState('setup');
      return;
    }
    if (quizId) {
      setFlowState('restoring');
      return;
    }

    const saved = readQuizSession(activeSessionKey);
    if (saved) {
      setCurrentQuiz(saved.quiz);
      setQuizProgress(saved.progress);
      setQuizResult(null);
      setResultSaveState('idle');
      setError(null);
      setFlowState('playing');
    } else {
      setCurrentQuiz(null);
      setQuizProgress(null);
      setFlowState('setup');
    }
  }, [activeSessionKey, quizId]);

  const handleProgressChange = useCallback((progress: QuizProgress) => {
    setQuizProgress(progress);
    if (!activeSessionKey || !currentQuiz) return;
    if (!saveQuizSession(activeSessionKey, currentQuiz, progress)) {
      setError('Your quiz is in progress, but this browser couldn’t save your latest progress. Keep this tab open until you finish.');
    }
  }, [activeSessionKey, currentQuiz]);

const handleLoadHistory = async (quizAttemptId: string) => {
  setError(null);
  setResultSaveState('saved');
  try {
    // Get user once
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData?.user) throw new Error("User not authenticated");

    const userId = userData.user.id;

    // 1. Fetch attempt data
    const { data: attempt, error: attemptError } = await supabase
      .from<any, any>("quiz_attempts")
      .select("*")
      .eq("quiz_id", quizAttemptId)
      .eq("user_id", userId)
      .single();

    if (attemptError) throw attemptError;

    // 2. Fetch result data
    const { data: resultData, error: resultError } = await supabase
      .from<any, any>("quiz_results")
      .select("*")
      .eq("quiz_id", quizAttemptId)   // <-- FIXED (results table should reference attempt_id)
      .eq("user_id", userId)
      .single();

    if (resultError) throw resultError;

    // 3. Rehydrate result
    const rehydratedResult: QuizResult = {
      quizId: quizAttemptId,
      score: resultData.score,
      answers: Array.isArray(resultData.answers) ? resultData.answers : [],
      topicPerformance: Array.isArray(resultData.topic_performance) ? resultData.topic_performance : [],
    };

    // 4. Rehydrate quiz
    const attemptQuestions = Array.isArray(attempt.questions) ? attempt.questions : [];
    const rehydratedQuiz: Quiz = {
      id: typeof attempt.quiz_id === 'string' ? attempt.quiz_id : quizAttemptId,
      questions: attemptQuestions,
      settings: {
        mode: attempt.mode === 'past'
          ? QuizMode.PAST_QUESTIONS
          : attempt.mode === 'weakness_drill' ? QuizMode.WEAKNESS_DRILL
            : attempt.mode === 'pdf_upload' ? QuizMode.PDF_UPLOAD : QuizMode.AI_GENERATED,
        selectedSubject: attempt.subject,
        examType: attempt.exam,
        selectedExamType: attempt.exam,
        topicName: attempt.mode === 'ai_generated' ? attempt.subject : undefined,
        topic: attempt.mode === 'ai_generated' && typeof attempt.subject === 'string'
          ? { id: `history-${attempt.quiz_id ?? quizAttemptId}`, name: attempt.subject }
          : undefined,
        numQuestions: Number.isInteger(attempt.total_questions) ? attempt.total_questions : attemptQuestions.length,
      }
    };

    // 5. Update context
    setCurrentQuiz(rehydratedQuiz);
    setQuizResult(rehydratedResult);

    // 6. Navigate
    setFlowState("results");

  } catch (error) {
    console.error('Could not load quiz history:', error);
    setError('This saved quiz couldn’t be opened. Choose another quiz from the options below.');
    setFlowState('setup');
  }
};


  const handleStartQuiz = useCallback(async (settings: QuizSettings) => {
    setQuestionLoadingLabel(settings.mode === QuizMode.PDF_UPLOAD
      ? 'Creating questions from your PDF…'
      : settings.mode === QuizMode.WEAKNESS_DRILL
        ? 'Finding questions you missed…'
      : settings.mode === QuizMode.AI_GENERATED
        ? 'Creating your practice questions…'
        : settings.sessionKind === 'mock'
          ? 'Preparing your Mock Exam…'
        : 'Loading past questions…');
    setFlowState('loading');
    setError(null);
    setResultSaveState('idle');
    try {
      let questions: Question[] = [];

      if (settings.mode === QuizMode.WEAKNESS_DRILL) {
        const missedQuestions = await getMissedQuestions();
        questions = shuffledQuestions(missedQuestions, settings.numQuestions);
        if (questions.length === 0) throw new Error('NO_WEAKNESS_QUESTIONS');
      } else if (settings.mode === QuizMode.PAST_QUESTIONS) {
        if (settings.sessionKind === 'mock') {
          const subjects = settings.selectedSubjects ?? [];
          if (subjects.length === 0 || !settings.durationSeconds || !settings.selectedExamType) {
            throw new Error('MOCK_SETTINGS_INVALID');
          }
          const subjectSets = subjects.length === 4
            ? await (async () => {
                const catalog = await fetchQuizCatalog();
                return Promise.all(subjects.map(subject => {
                  const years = catalog.find(item => item.examType === settings.selectedExamType && item.subject === subject)?.years ?? [];
                  if (years.length === 0) throw new Error('MOCK_SETTINGS_INVALID');
                  return fetchRandomMockQuestions(subject, settings.selectedExamType!, years, jambMockQuestionCount(subject));
                }));
              })()
            : await Promise.all(subjects.map(async subject => {
                const response = await fetchAlocQuestions({
                  subject,
                  year: Number(settings.selectedYear),
                  type: settings.selectedExamType!,
                });
                const transformed = transformQuestions(response);
                if (transformed.questions.length < settings.numQuestions) throw new Error('MOCK_QUESTION_SHORTAGE');
                return shuffledQuestions(transformed.questions, settings.numQuestions).map(question => ({
                  ...question,
                  topicId: subject,
                }));
              }));
          questions = subjectSets.flat();
        } else {
          const fetchedQuestions = await fetchAlocQuestions({
            subject: settings.selectedSubject!,
            year: Number(settings.selectedYear),
            type: settings.selectedExamType!,
          });
          const transformed = transformQuestions(fetchedQuestions);
          questions = shuffledQuestions(transformed.questions, settings.numQuestions).map(question => ({
            ...question,
            topicId: settings.selectedSubject!,
          }));
        }

      } else if (settings.mode === QuizMode.AI_GENERATED) {
        if (!settings.topic) {
          throw new Error("Topic not provided for AI generated quiz.");
        }
        const generatedQuestions = await generateQuizQuestionsFromTopic(settings.topic, settings.numQuestions);
        questions = generatedQuestions?.map(q => ({
          ...q,
          id: uuidv4(),
          topicId: settings.topic!.id // Use non-null assertion as we checked for !settings.topic
        } as Question));

      } else if (settings.mode === QuizMode.PDF_UPLOAD) {
        if (!settings.pdfContentId) {
          throw new Error("PDF content ID not provided for PDF upload quiz.");
        }
        // Here, generateQuizQuestionsFromPdf should internally fetch the PDF content
        // based on the pdfContentId from your backend, or the backend might
        // have already returned the full text in the initial upload response
        // which could then be passed here. For simplicity, assume generateQuizQuestionsFromPdf
        // takes the ID and handles fetching.
        const generatedQuestions = await generateQuizQuestionsFromPdf(settings.pdfExtractedText, settings.numQuestions);
        questions = generatedQuestions?.map(q => ({
          ...q,
          id: uuidv4(),
          topicId: settings.pdfContentId // Using PDF content ID as topicId for consistency
        } as Question));
      }

      if (questions.length === 0) {
        throw new Error(`No questions could be generated for the selected criteria.`);
      }

      if (questions.length < settings.numQuestions) {
        console.warn(`Requested ${settings.numQuestions} questions but only found/generated ${questions.length}.`);
      }

      const quizSettings = settings.mode === QuizMode.WEAKNESS_DRILL
        ? { ...settings, numQuestions: questions.length }
        : settings.mode === QuizMode.PAST_QUESTIONS && settings.sessionKind !== 'mock'
          ? { ...settings, numQuestions: questions.length }
          : settings;
      const newQuiz: Quiz = {
        id: uuidv4(),
        settings: quizSettings,
        questions,
      };
      const progress: QuizProgress = {
        currentQuestionIndex: 0,
        answers: {},
        expiresAt: Date.now() + (quizSettings.durationSeconds ?? questions.length * 60) * 1000,
      };
      setQuizProgress(progress);
      if (activeSessionKey && !saveQuizSession(activeSessionKey, newQuiz, progress)) {
        setError('Your quiz is in progress, but this browser couldn’t save your latest progress. Keep this tab open until you finish.');
      }
      setCurrentQuiz(newQuiz);
      setFlowState('playing');
    } catch (err: any) {
      console.error('Could not start quiz:', err);
      setError(err?.message === 'MOCK_QUESTION_SHORTAGE'
        ? 'We could not find enough questions for this Mock Exam. Try again later or use practice mode.'
        : err?.message === 'MOCK_SETTINGS_INVALID'
          ? 'Your Mock Exam setup is incomplete. Review your exam and subject selections.'
          : err?.message === 'NO_WEAKNESS_QUESTIONS'
            ? 'No missed questions are ready yet. Finish a quiz and try again.'
            : settings.mode === QuizMode.WEAKNESS_DRILL && err instanceof Error
              ? err.message
              : 'We couldn’t load questions for those settings. Review your selections and try again.');
      setFlowState('setup');
    }
  }, [activeSessionKey]);

  const handleSubmitQuiz = useCallback(async (answers: UserAnswer[]) => {
    if (!currentQuiz) return;
    if (completedSaveStepsRef.current?.quizId !== currentQuiz.id) {
      completedSaveStepsRef.current = { quizId: currentQuiz.id, quiz: false, attempt: false, result: false };
    }
    const completedSaveSteps = completedSaveStepsRef.current!;
    let saveStage = 'checking your account';
    setResultSaveError(null);
    // Mark the quiz complete before any network writes so a slow or failed save
    // cannot restore this finished attempt as an active quiz on the next visit.
    if (activeSessionKey) {
      try { localStorage.removeItem(activeSessionKey); } catch { /* Keep the completed result visible in this tab. */ }
    }
    const correctAnswers = answers.filter(a => a.isCorrect).length;
    const score = Math.round((correctAnswers / currentQuiz.questions.length) * 100);

    const result: QuizResult = {
      quizId: currentQuiz.id,
      score,
      answers,
      topicPerformance: [{
        // Adjust topicName based on quiz mode for better reporting
        topicName: currentQuiz.settings.mode === QuizMode.WEAKNESS_DRILL
          ? 'Weakness drill'
          : currentQuiz.settings.mode === QuizMode.PAST_QUESTIONS
          ? currentQuiz.settings.selectedSubject!
          : currentQuiz.settings.mode === QuizMode.AI_GENERATED
            ? currentQuiz.settings.topic!.name
            : 'PDF Uploaded Content', // Default for PDF_UPLOAD
        correct: correctAnswers,
        total: currentQuiz.questions.length
      }]
    };

    setQuizResult(result);
    setResultSaveState('saving');
    setFlowState('results');
    setError(null);
    let subjectNameForDB: string;
    let examTypeForDB: string = "ai"; // Used by quiz_attempts; generated sessions are not tied to an exam.
    let modeForDB: string = 'ai_generated'; // Used by quiz_attempts to rehydrate the source.
    let quizModeForDB: 'past' | 'ai_generated' = 'ai_generated'; // quizzes.mode is a Postgres enum.
    let quizExamForDB: 'jamb' | 'waec' | 'neco' | 'post_utme' | null = null;

    if (currentQuiz.settings.mode === QuizMode.WEAKNESS_DRILL) {
      subjectNameForDB = 'Weakness drill';
      modeForDB = 'weakness_drill';
    } else if (currentQuiz.settings.mode === QuizMode.PAST_QUESTIONS) {
      subjectNameForDB = currentQuiz.settings.selectedSubject!;
      examTypeForDB = normalizeExamType(currentQuiz.settings.selectedExamType!) ?? currentQuiz.settings.selectedExamType!.toLowerCase();
      modeForDB = 'past';
      quizModeForDB = 'past';
      if (['jamb', 'waec', 'neco', 'post_utme'].includes(examTypeForDB)) {
        quizExamForDB = examTypeForDB as 'jamb' | 'waec' | 'neco' | 'post_utme';
      }
    } else if (currentQuiz.settings.mode === QuizMode.AI_GENERATED) {
      subjectNameForDB = currentQuiz.settings.topic!.name;
      examTypeForDB = 'ai';
    } else { // QuizMode.PDF_UPLOAD
      subjectNameForDB = `PDF-${currentQuiz.settings.pdfContentId?.substring(0, 8)}`; // Use a truncated ID
      modeForDB = 'pdf_upload';
    }

    try {
      saveStage = 'checking your account';
      const user = (await supabase.auth.getUser()).data.user;

if (!user) {
  throw new Error("User not authenticated");
}

// 1. Insert into quizzes table. Keep the completed row idempotent for save retries.
const newQuizId = currentQuiz.id;
if (!completedSaveSteps.quiz) {
  saveStage = 'saving the quiz record';
  const { data: quizData, error: quizError } = await supabase
    .from('quizzes')
    .upsert({
      id: newQuizId,
      user_id: user.id,
      mode: quizModeForDB,
      subject: subjectNameForDB,
      exam: quizExamForDB,
      score: score,
      question_ids: [],
      total_questions: currentQuiz.questions.length,
      completed: true,
      time_limit_seconds: currentQuiz.settings.durationSeconds ?? currentQuiz.settings.numQuestions * 60,
      created_at: new Date().toISOString(),
      completed_at: new Date().toISOString()
    }, { onConflict: 'id' })
    .select()
    .single();

  if (quizError) throw quizError;
  cacheCompletedDashboardQuiz(user.id, {
    id: quizData.id,
    score: quizData.score,
    created_at: quizData.created_at,
    subject: quizData.subject,
    exam: quizData.exam,
  });
  completedSaveSteps.quiz = true;
}

// 2. Insert into quiz_attempts table (Linking via quiz_id)
if (!completedSaveSteps.attempt) {
  saveStage = 'saving the quiz attempt';
  const { error: attemptError } = await supabase
    .from('quiz_attempts')
    .insert({
      quiz_id: newQuizId,
      user_id: user.id,
      mode: modeForDB,
      subject: subjectNameForDB,
      exam: examTypeForDB,
      score: score,
      questions: currentQuiz.questions,
      total_questions: currentQuiz.questions.length,
      completed: true,
      time_limit_seconds: currentQuiz.settings.durationSeconds ?? currentQuiz.settings.numQuestions * 60,
      created_at: new Date().toISOString(),
      completed_at: new Date().toISOString()
    });

  // A retry can arrive after the database committed but before the response did.
  if (attemptError && attemptError.code !== '23505') throw attemptError;
  completedSaveSteps.attempt = true;
}

// 3. Insert into quiz_results table (Linking via quiz_id)
if (!completedSaveSteps.result) {
  saveStage = 'saving the answer review';
  const { error: resultError } = await supabase
    .from('quiz_results')
    .insert({
      quiz_id: newQuizId,
      user_id: user.id,
      score: result.score,
      answers: result.answers,
      topic_performance: result.topicPerformance
    });

  if (resultError && resultError.code !== '23505') throw resultError;
  completedSaveSteps.result = true;
}

setResultSaveState('saved');
    }
    catch (err) {
      const detail = err && typeof err === 'object' && 'message' in err ? String(err.message) : String(err);
      const code = err && typeof err === 'object' && 'code' in err ? ` (${String(err.code)})` : '';
      console.error(`Could not save quiz results while ${saveStage}:`, err);
      setResultSaveError(`${saveStage}${code}: ${detail}`);
      setResultSaveState('failed');
    }
  }, [activeSessionKey, currentQuiz]);

  const handleRestart = useCallback(() => {
    setError(null);
    setResultSaveState('idle');
    if (currentQuiz) {
      const restartedQuiz: Quiz = { ...currentQuiz, id: uuidv4() };
      const progress: QuizProgress = {
        currentQuestionIndex: 0,
        answers: {},
        expiresAt: Date.now() + (currentQuiz.settings.durationSeconds ?? currentQuiz.questions.length * 60) * 1000,
      };
      setQuizProgress(progress);
      setCurrentQuiz(restartedQuiz);
      if (activeSessionKey && !saveQuizSession(activeSessionKey, restartedQuiz, progress)) {
        setError('Your quiz is in progress, but this browser couldn’t save your latest progress. Keep this tab open until you finish.');
      }
      setFlowState('playing');
    }
  }, [activeSessionKey, currentQuiz]);

  const handleNewQuiz = useCallback(() => {
    setError(null);
    if (activeSessionKey) {
      try { localStorage.removeItem(activeSessionKey); } catch { /* Ignore unavailable storage. */ }
    }
    setCurrentQuiz(null);
    setQuizProgress(null);
    setQuizResult(null);
    setResultSaveState('idle');
    setFlowState('setup');
  }, [activeSessionKey]);

  const handleExitQuiz = useCallback((progress: QuizProgress) => {
    if (!activeSessionKey || !currentQuiz || !saveQuizSession(activeSessionKey, currentQuiz, progress)) {
      setError('Your quiz progress could not be saved. Keep this page open and try again.');
      return;
    }
    void navigate({ to: '/dashboard' });
  }, [activeSessionKey, currentQuiz, navigate]);

  const renderContent = () => {
    switch (flowState) {
      case 'restoring':
        return (
          <div className="flex h-96 flex-col items-center justify-center gap-4" role="status" aria-live="polite" aria-label="Restoring your quiz">
            <LoadingIndicator />
            <p className="quiz-restore-message" key={restoreMessageIndex}>
              {restoreLoadingMessages[restoreMessageIndex]}
            </p>
          </div>
        );
      case 'setup':
        return <QuizSetup onStartQuiz={handleStartQuiz} />;
      case 'loading':
        return (
          <div className="mx-auto flex h-96 w-full max-w-xl flex-col items-center justify-center px-5" role="status" aria-live="polite">
            <p className="mt-4 text-xl text-gray-700">{questionLoadingLabel}</p>
            <div className="mt-5 h-2 w-full overflow-hidden rounded-full bg-[#EAF2FC]" role="progressbar" aria-label={questionLoadingLabel} aria-valuetext="Working">
              <div className="indeterminate-progress-fill h-full rounded-full bg-[#2E69BF]" />
            </div>
            <p className="mt-2 text-sm text-slate-500">This can take a little while. Keep this page open.</p>
          </div>
        );
      case 'playing':
        return currentQuiz && quizProgress && <QuizPlayer quiz={currentQuiz} initialProgress={quizProgress} onProgressChange={handleProgressChange} onSubmit={handleSubmitQuiz} onExit={handleExitQuiz} />;
      case 'results':
        return currentQuiz && quizResult && <QuizResults quiz={currentQuiz} result={quizResult} onRestart={handleRestart} onNewQuiz={handleNewQuiz} />;
      default:
        return <QuizSetup onStartQuiz={handleStartQuiz} />;
    }
  };

  useEffect(() => {
  if (quizId) {
    handleLoadHistory(quizId);
  }
}, [quizId]);
  return (
    <div className="ui-page quiz-flow-page min-h-screen">
      <div className={`study-main ${flowState === 'setup' ? '' : 'min-h-screen px-4 pb-12 pt-6 sm:px-7 lg:px-8 lg:pt-8'}`}>
      {error && (
        <div className="mb-6 flex items-start justify-between gap-4 rounded-xl border border-[#E9D9B7] bg-[#FFF9ED] px-4 py-3 text-[15px] leading-6 text-[#6E501C]" role="alert">
          <p className="min-w-0 flex-1">{error}</p>
          <button type="button" onClick={() => setError(null)} className="shrink-0 rounded-lg px-2 py-1 text-[14px] font-semibold text-[#6E501C] underline underline-offset-2 hover:bg-[#F8EFD9]" aria-label="Dismiss message">Dismiss</button>
        </div>
      )}
      {flowState === 'results' && resultSaveState === 'saving' && <p className="mb-5 rounded-xl border border-[#DCE8F7] bg-[#F4F8FE] px-4 py-3 text-[15px] text-[#3A516F]" role="status" aria-live="polite">Saving your result to quiz history…</p>}
      {flowState === 'results' && resultSaveState === 'failed' && <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F0D9D5] bg-[#FFF8F7] px-4 py-3 text-[15px] leading-6 text-[#8C3D34]" role="alert"><div className="m-0 min-w-0 flex-1"><p className="m-0">Your score is ready, but it is not saved yet. Keep this page open and try again.</p>{import.meta.env.DEV && resultSaveError && <p className="mb-0 mt-1 break-words text-[12px] leading-5">Save detail: {resultSaveError}</p>}</div><button type="button" onClick={() => { if (quizResult) void handleSubmitQuiz(quizResult.answers); }} className="shrink-0 rounded-lg border border-[#E6BEB8] bg-white px-3 py-2 text-[14px] font-semibold text-[#8C3D34] hover:bg-[#FFF0EE]">Try saving again</button></div>}
      {renderContent()}
      </div>
    </div>
  );
};

export default QuizFlowPage;
