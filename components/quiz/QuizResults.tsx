import React, { useMemo } from 'react';
import { Quiz, QuizResult, Question, UserAnswer } from '../../types';
import { ChartBarIcon, SparklesIcon } from './../icons/icons';
import QuestionImage from './QuestionImage';
import MathText from '../MathText';
import { useAuth } from '../../contexts/AuthContext';

interface QuizResultsProps {
  quiz: Quiz;
  result: QuizResult;
  onRestart: () => void;
  onNewQuiz: () => void;
}

const ResultCard = ({ title, icon, children }: React.PropsWithChildren<{ title: string; icon: React.ReactNode }>) => (
  <section className="quiz-result-card rounded-2xl border border-[#E2EAF5] bg-white p-5 sm:p-6">
    <div className="mb-4 flex items-center gap-3">
      <span className="quiz-result-icon flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF2FC] text-[#2E69BF]">{icon}</span>
      <h3 className="text-[17px] font-semibold text-[#172947]">{title}</h3>
    </div>
    {children}
  </section>
);

const QuizResults: React.FC<QuizResultsProps> = ({ quiz, result, onRestart, onNewQuiz }) => {
  const { user } = useAuth();
  const questions = Array.isArray(quiz?.questions)
    ? quiz.questions.filter((question): question is Question => Boolean(
      question && typeof question.id === 'string' && typeof question.prompt === 'string'
      && Array.isArray(question.choices) && question.choices.every(choice => typeof choice === 'string'),
    ))
    : [];
  const answers = Array.isArray(result?.answers)
    ? result.answers.filter((answer): answer is UserAnswer => Boolean(
      answer && typeof answer.questionId === 'string' && typeof answer.isCorrect === 'boolean',
    ))
    : [];
  const correctCount = answers.filter(answer => answer.isCorrect).length;
  const totalCount = Array.isArray(quiz?.questions) ? quiz.questions.length : 0;
  const hasAnswerDetails = totalCount > 0 && answers.length === totalCount;
  const rawScore = typeof result?.score === 'number' && Number.isFinite(result.score) ? result.score : null;
  const score = rawScore !== null
    ? Math.min(100, Math.max(0, Math.round(rawScore)))
    : hasAnswerDetails ? Math.round((correctCount / totalCount) * 100) : null;
  const scoreForDisplay = score ?? 0;
  const settings = quiz?.settings;
  const subject = settings?.mode === 'Past Questions'
    ? settings.selectedSubject || 'Past questions'
    : settings?.mode === 'AI-Generated'
      ? settings.topic?.name || settings.topicName || 'Practice session'
      : settings?.mode === 'Upload' ? 'PDF practice' : 'Practice session';

  const preferredSubjects = user?.user_metadata?.preferred_subjects;
  const suggestedSubject = useMemo(() => {
    const validSubjects = Array.isArray(preferredSubjects)
      ? [...new Set(preferredSubjects.filter((item): item is string => typeof item === 'string' && item.trim().length > 0))]
      : [];
    if (validSubjects.length === 0) return null;
    const seed = String(quiz?.id ?? '').split('').reduce((value, character) => (value * 31 + character.charCodeAt(0)) >>> 0, 0);
    return validSubjects[seed % validSubjects.length];
  }, [preferredSubjects, quiz?.id]);

  const fallbackPracticeSubject = subject === 'Practice session' || subject === 'PDF practice' ? null : subject;

  return (
    <div className="quiz-results mx-auto w-full max-w-5xl space-y-4">
      <section className="ui-panel ui-enter overflow-hidden">
        <div className="grid gap-6 p-5 sm:p-7 md:grid-cols-[1fr_auto] md:items-center md:p-8">
          <div>
            <h2 className="text-[25px] font-semibold leading-tight text-[#172947] sm:text-[30px]">Nice work finishing this set.</h2>
            <p className="mt-2 text-[16px] text-[#60718B]">{subject} · {hasAnswerDetails ? `${correctCount} of ${totalCount} correct` : score === null ? 'Score unavailable' : `${score}% score`}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" onClick={onRestart} className="min-h-11 rounded-xl border border-[#D9E4F1] px-4 text-[15px] font-semibold text-[#172947] transition hover:bg-[#F4F7FC]">Try this set again</button>
              <button type="button" onClick={onNewQuiz} className="min-h-11 rounded-xl bg-[#2E69BF] px-4 text-[15px] font-bold text-white transition hover:bg-[#1E4E90]">Choose another quiz</button>
            </div>
          </div>
          <div className="quiz-results-score flex items-center gap-4 rounded-2xl bg-[#F4F7FC] p-4 sm:px-6 sm:py-5">
            <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
              <svg className="absolute inset-0 -rotate-90" viewBox="0 0 100 100" role="img" aria-label={score === null ? 'Score unavailable' : `${score} percent score`}>
                <circle cx="50" cy="50" r="42" fill="none" stroke="#E4E1DB" strokeWidth="8" />
                <circle cx="50" cy="50" r="42" fill="none" stroke="#278064" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${scoreForDisplay * 2.64} 264`} />
              </svg>
              <span className="text-[25px] font-bold tabular-nums text-[#172947]">{score === null ? '—' : `${score}%`}</span>
            </div>
            <div>
              <p className="text-[15px] font-semibold text-[#172947]">Your score</p>
              <p className="mt-1 max-w-[180px] text-[14px] leading-5 text-[#60718B]">Each question you review is another chance to learn.</p>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <ResultCard title="How you did" icon={<ChartBarIcon className="h-5 w-5" />}>
          <p className="text-[15px] leading-6 text-[#5E5A64]">
            {hasAnswerDetails && totalCount > 0 && score !== null
              ? `You answered ${correctCount} of ${totalCount} questions correctly, earning a score of ${score}%.`
              : score === null ? 'Your score is unavailable for this quiz.' : `Your score on this quiz was ${score}%.`}
          </p>
        </ResultCard>

        <ResultCard title="Ideas for your next study session" icon={<SparklesIcon className="h-5 w-5" />}>
          <p className="text-[15px] leading-6 text-[#5E5A64]">
            {suggestedSubject || fallbackPracticeSubject
              ? `Practise ${suggestedSubject || fallbackPracticeSubject} in your next study session.`
              : 'Add focus subjects to your study plan to get a practice recommendation here.'}
          </p>
        </ResultCard>
      </div>

      <section className="rounded-2xl border border-[#E2EAF5] bg-white p-5 sm:p-6">
        <div className="mb-5">
          <h3 className="text-[20px] font-semibold text-[#172947]">Review your questions</h3>
        </div>
        <div className="space-y-3">
          {questions.length === 0 && <p className="text-[15px] leading-6 text-[#60718B]">Question review is unavailable for this quiz.</p>}
          {questions.map((question, index) => {
            const userAnswer = answers.find(answer => answer.questionId === question.id);
            const isCorrect = Boolean(userAnswer?.isCorrect);
            const selectedChoice = userAnswer && Number.isInteger(userAnswer.answer) && userAnswer.answer >= 0 ? question.choices[userAnswer.answer] : null;
            const correctChoice = question.choices[question.answer] ?? 'Answer unavailable';
            return (
              <details key={question.id} className="group rounded-2xl border border-[#E2EAF5] bg-white transition-colors open:bg-[#F2F8F4]">
                <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 [&::-webkit-details-marker]:hidden">
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[13px] font-bold ${isCorrect ? 'bg-[#E7F4EC] text-[#267348]' : 'bg-[#FFF0EE] text-[#B64235]'}`}>{isCorrect ? '✓' : '!'}</span>
                  <span className="min-w-0 flex-1 whitespace-pre-line text-[16px] font-semibold leading-6 text-[#172947]">{index + 1}. <MathText>{question.prompt}</MathText></span>
                  <span className="ml-2 text-[13px] font-semibold text-[#60718B]">{isCorrect ? 'Correct' : 'Review'}</span>
                  <span aria-hidden="true" className="text-[#96929A] transition-transform group-open:rotate-180">⌄</span>
                </summary>
                <div className="border-t border-[#E2EAF5] px-4 py-4 sm:pl-[60px]">
                  <QuestionImage src={question.imageUrl ?? question.image} alt="Question illustration" compact />
                  <div className="space-y-2 text-[15px] leading-6">
                    <p className={isCorrect ? 'text-[#267348]' : 'text-[#B64235]'}>Your answer: <strong>{selectedChoice ? <MathText>{selectedChoice}</MathText> : 'Not answered'}</strong></p>
                    {!isCorrect && <p className="text-[#267348]">Correct answer: <strong><MathText>{correctChoice}</MathText></strong></p>}
                    {typeof question.explanation === 'string' && question.explanation.length > 0 && <p className="whitespace-pre-line border-t border-[#E2EAF5] pt-3 text-[#60718B]"><MathText>{question.explanation}</MathText></p>}
                  </div>
                </div>
              </details>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export default QuizResults;
