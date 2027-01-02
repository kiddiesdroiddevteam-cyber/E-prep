import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Quiz, QuizProgress, UserAnswer } from '../../types';
import QuestionImage from './QuestionImage';
import MathText from '../MathText';

interface QuizPlayerProps {
  quiz: Quiz;
  initialProgress: QuizProgress;
  onSubmit: (answers: UserAnswer[]) => void;
  onProgressChange: (progress: QuizProgress) => void;
  onExit: (progress: QuizProgress) => void;
}

const QuizPlayer: React.FC<QuizPlayerProps> = ({ quiz, initialProgress, onSubmit, onProgressChange, onExit }) => {
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(initialProgress.currentQuestionIndex);
  const [userAnswers, setUserAnswers] = useState<Map<string, number>>(() => new Map(Object.entries(initialProgress.answers)));
  const [timeLeft, setTimeLeft] = useState(() => Math.max(0, Math.ceil((initialProgress.expiresAt - Date.now()) / 1000)));
  const [showUnansweredReview, setShowUnansweredReview] = useState(false);
  const answerRef = useRef(userAnswers);
  const submittedRef = useRef(false);
  const preloadedImagesRef = useRef<HTMLImageElement[]>([]);
  answerRef.current = userAnswers;

  const handleSubmit = useCallback((timeExpired = false) => {
    if (submittedRef.current) return;
    if (!timeExpired && userAnswers.size < quiz.questions.length) {
      setShowUnansweredReview(true);
      return;
    }
    submittedRef.current = true;
    const finalAnswers: UserAnswer[] = quiz.questions
      .filter(question => Array.isArray(question.choices) && question.choices.length > 0)
      .map(question => {
        const answer = answerRef.current.get(question.id);
        return {
          questionId: question.id,
          question: question.prompt,
          answer: answer ?? -1,
          isCorrect: answer !== undefined && answer === question.answer,
        };
      });
    onSubmit(finalAnswers);
  }, [onSubmit, quiz.questions, userAnswers.size]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTimeLeft(Math.max(0, Math.ceil((initialProgress.expiresAt - Date.now()) / 1000)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [initialProgress.expiresAt]);

  useEffect(() => {
    onProgressChange({
      currentQuestionIndex,
      answers: Object.fromEntries(userAnswers),
      expiresAt: initialProgress.expiresAt,
    });
  }, [currentQuestionIndex, userAnswers, initialProgress.expiresAt, onProgressChange]);

  useEffect(() => {
    if (timeLeft === 0) handleSubmit(true);
  }, [timeLeft, handleSubmit]);

  const currentQuestion = quiz.questions[currentQuestionIndex];
  const sourceImage = currentQuestion.imageUrl ?? currentQuestion.image;
  const selectedAnswer = userAnswers.get(currentQuestion.id);
  const answeredCount = userAnswers.size;
  const unansweredQuestionIndex = quiz.questions.findIndex(question => !userAnswers.has(question.id));
  const unansweredCount = quiz.questions.length - answeredCount;
  const progress = ((currentQuestionIndex + 1) / quiz.questions.length) * 100;
  const isLastQuestion = currentQuestionIndex === quiz.questions.length - 1;

  useEffect(() => {
    const urls = [...new Set(quiz.questions
      .map(question => question.imageUrl ?? question.image)
      .filter((url): url is string => Boolean(url)))];
    const queued = [...urls];
    const active = new Set<HTMLImageElement>();
    let cancelled = false;

    const loadNext = () => {
      if (cancelled || !queued.length) return;
      const image = new Image();
      image.decoding = 'async';
      active.add(image);
      image.onload = image.onerror = () => {
        active.delete(image);
        if (image.complete && image.naturalWidth > 0) preloadedImagesRef.current.push(image);
        loadNext();
      };
      image.src = queued.shift()!;
    };

    for (let index = 0; index < Math.min(3, queued.length); index += 1) loadNext();
    return () => {
      cancelled = true;
      active.forEach(image => { image.onload = null; image.onerror = null; });
    };
  }, [quiz.questions]);

  const handleAnswerSelect = useCallback((choiceIndex: number) => {
    setUserAnswers(previous => new Map(previous).set(currentQuestion.id, choiceIndex));
  }, [currentQuestion.id]);

  const handleExit = () => onExit({
    currentQuestionIndex,
    answers: Object.fromEntries(userAnswers),
    expiresAt: initialProgress.expiresAt,
  });

  useEffect(() => {
    const selectAnswerByNumber = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.isContentEditable || target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return;
      if (!/^[1-4]$/.test(event.key)) return;
      const choiceIndex = Number(event.key) - 1;
      if (choiceIndex >= currentQuestion.choices.length) return;
      event.preventDefault();
      handleAnswerSelect(choiceIndex);
    };
    window.addEventListener('keydown', selectAnswerByNumber);
    return () => window.removeEventListener('keydown', selectAnswerByNumber);
  }, [currentQuestion.choices.length, handleAnswerSelect]);

  const goToQuestion = (index: number) => {
    setCurrentQuestionIndex(index);
  };

  const formatTime = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <section className="quiz-player mx-auto w-full max-w-6xl" aria-label="Quiz in progress">
      <header className="quiz-player-header">
        <div className="quiz-player-session">
          <p className="quiz-player-mode">{quiz.settings.mode}</p>
          <h2>
            {quiz.settings.sessionKind === 'mock'
              ? 'Mock Exam'
              : quiz.settings.mode === 'Past Questions' ? quiz.settings.selectedSubject : 'Practice session'}
          </h2>
        </div>
        <div className="quiz-player-header-actions">
          <div className="quiz-player-exit-group">
            <button type="button" onClick={handleExit} className="quiz-player-exit-button">Save &amp; exit</button>
            <p id="quiz-exit-hint" className="quiz-player-exit-note">Your timer keeps running while you’re away.</p>
          </div>
          <div className={`quiz-player-timer${timeLeft < 60 ? ' is-urgent' : ''}`} role="timer" aria-label={`Time left ${formatTime(timeLeft)}`}>
            <span className="quiz-player-timer-label">Time left</span>
            <span className="quiz-player-timer-value">{formatTime(timeLeft)}</span>
          </div>
        </div>
      </header>

      <div className="quiz-player-progress" role="group" aria-label={`Question ${currentQuestionIndex + 1} of ${quiz.questions.length}`}>
        <p className="quiz-player-progress-label">Question <strong>{currentQuestionIndex + 1}</strong> of {quiz.questions.length}</p>
        <div className="quiz-player-progress-track" role="progressbar" aria-label="Quiz position" aria-valuemin={1} aria-valuemax={quiz.questions.length} aria-valuenow={currentQuestionIndex + 1}>
          <span style={{ width: `${progress}%` }} />
        </div>
        <p className="quiz-player-answered-count">{answeredCount} answered</p>
      </div>

      <div className="quiz-player-layout">
        <main className="quiz-player-main">
          <div className="quiz-player-question-intro">Choose the best answer.</div>
          <h3 className="quiz-player-question"><MathText>{currentQuestion.prompt}</MathText></h3>

          <QuestionImage key={currentQuestion.id} src={sourceImage} loading="eager" />

          <div className="quiz-player-choices" role="group" aria-label="Answer choices">
            {currentQuestion.choices.map((choice, index) => {
              const chosen = selectedAnswer === index;
              return (
                <button
                  key={index}
                  type="button"
                  onClick={() => handleAnswerSelect(index)}
                  aria-pressed={chosen}
                  aria-keyshortcuts={index < 4 ? String(index + 1) : undefined}
                  className={`quiz-player-choice${chosen ? ' is-selected' : ''}`}
                >
                  <span className="quiz-player-choice-letter">{String.fromCharCode(65 + index)}</span>
                  <MathText className="quiz-player-choice-copy">{choice}</MathText>
                </button>
              );
            })}
          </div>

          <div className="quiz-player-controls">
            <button type="button" onClick={() => goToQuestion(Math.max(0, currentQuestionIndex - 1))} disabled={currentQuestionIndex === 0} className="quiz-player-button quiz-player-button--secondary">Previous</button>
            {isLastQuestion ? (
              <button type="button" onClick={() => handleSubmit()} className="quiz-player-button quiz-player-button--primary">Finish quiz</button>
            ) : (
              <button type="button" onClick={() => goToQuestion(currentQuestionIndex + 1)} className="quiz-player-button quiz-player-button--primary">Next question</button>
            )}
          </div>
          {showUnansweredReview && unansweredCount > 0 && <div className="quiz-submit-review" role="status" aria-live="polite">
            <p><strong>{unansweredCount} {unansweredCount === 1 ? 'question is' : 'questions are'} unanswered.</strong> Review them or finish anyway.</p>
            <div>
              <button type="button" className="quiz-player-button quiz-player-button--secondary" onClick={() => {
                setShowUnansweredReview(false);
                if (unansweredQuestionIndex >= 0) goToQuestion(unansweredQuestionIndex);
              }}>Review unanswered</button>
              <button type="button" className="quiz-player-button quiz-player-button--primary" onClick={() => handleSubmit(true)}>Finish anyway</button>
            </div>
          </div>}
        </main>

        <aside className="quiz-player-nav" aria-label="Question navigator">
          <div className="quiz-player-nav-heading">
            <h3>Questions</h3>
            <span>{answeredCount} of {quiz.questions.length}</span>
          </div>
          <div className="quiz-player-question-grid" role="group" aria-label="Jump to a question" onKeyDown={event => {
            if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            const nextIndex = event.key === 'Home' ? 0
              : event.key === 'End' ? quiz.questions.length - 1
                : Math.max(0, Math.min(quiz.questions.length - 1, currentQuestionIndex + (event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1)));
            goToQuestion(nextIndex);
            event.currentTarget.querySelector<HTMLButtonElement>(`button[data-question-index="${nextIndex}"]`)?.focus();
          }}>
            {quiz.questions.map((question, index) => {
              const isAnswered = userAnswers.has(question.id);
              const isCurrent = index === currentQuestionIndex;
              return (
                <button
                  key={question.id}
                  type="button"
                  data-question-index={index}
                  tabIndex={isCurrent ? 0 : -1}
                  onClick={() => goToQuestion(index)}
                  aria-label={`Go to question ${index + 1}${isAnswered ? ', answered' : ', not answered'}`}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={`quiz-player-question-number${isCurrent ? ' is-current' : ''}${isAnswered ? ' is-answered' : ''}`}
                >{index + 1}</button>
              );
            })}
          </div>
          <ul className="quiz-player-legend" aria-label="Question status">
            <li><span className="is-current" aria-hidden="true" />Current</li>
            <li><span className="is-answered" aria-hidden="true" />Answered</li>
            <li><span className="is-unanswered" aria-hidden="true" />Not answered</li>
          </ul>
          <p className="quiz-player-nav-help">Choose a question number to jump to it. Press 1–4 to select an answer.</p>
        </aside>
      </div>
    </section>
  );
};

export default QuizPlayer;
