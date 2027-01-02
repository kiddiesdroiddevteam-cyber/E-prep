import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded';
import LaunchRoundedIcon from '@mui/icons-material/LaunchRounded';
import { Analysis, Quiz, QuizResult, Question, Recommendation, UserAnswer } from '../../types';
import { BookOpenIcon, ChartBarIcon, SparklesIcon, VideoCameraIcon } from './../icons/icons';
import QuestionImage from './QuestionImage';
import MathText from '../MathText';
import LoadingIndicator from '../ui/LoadingIndicator';
import { analyzeQuizResults, getRecommendations } from '../../services/geminiService';
import { loadQuizAiInsight, readQuizAiInsights } from '../../services/quizAiInsightCache';
import { useAuth } from '../../contexts/AuthContext';

interface QuizResultsProps {
  quiz: Quiz;
  result: QuizResult;
  onRestart: () => void;
  onNewQuiz: () => void;
}

const QuizResults: React.FC<QuizResultsProps> = ({ quiz, result, onRestart, onNewQuiz }) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const reviewSectionRef = useRef<HTMLDetailsElement>(null);
  const insightQuizId = result.quizId ?? quiz.id;
  const initialInsights = readQuizAiInsights(user?.id, insightQuizId);
  const [analysis, setAnalysis] = useState<Analysis | null>(initialInsights?.analysis ?? result.aiAnalysis ?? null);
  const [recommendations, setRecommendations] = useState<Recommendation | null>(initialInsights?.recommendations ?? null);
  const [analysisStatus, setAnalysisStatus] = useState<'loading' | 'ready' | 'error' | 'empty'>(initialInsights?.analysis || result.aiAnalysis ? 'ready' : 'loading');
  const [recommendationsStatus, setRecommendationsStatus] = useState<'loading' | 'ready' | 'error'>(initialInsights?.recommendations ? 'ready' : 'loading');
  const [insightAttempt, setInsightAttempt] = useState(0);
  const questions = Array.isArray(quiz?.questions)
    ? quiz.questions.filter((question): question is Question => Boolean(
      question && typeof question.id === 'string' && typeof question.prompt === 'string'
      && Array.isArray(question.choices) && question.choices.every(choice => typeof choice === 'string'),
    ))
    : [];
  const answers = Array.isArray(result?.answers)
    ? result.answers.filter((answer): answer is UserAnswer => Boolean(
      answer && typeof answer.questionId === 'string' && typeof answer.isCorrect === 'boolean'
      && Number.isInteger(answer.answer),
    ))
    : [];
  const answerByQuestionId = new Map(answers.map(answer => [answer.questionId, answer]));
  const analysisAnswers = questions.map(question => {
    const userAnswer = answerByQuestionId.get(question.id);
    const selectedIndex = userAnswer && userAnswer.answer >= 0 && userAnswer.answer < question.choices.length
      ? userAnswer.answer
      : null;
    const correctIndex = Number.isInteger(question.answer)
      && question.answer >= 0 && question.answer < question.choices.length ? question.answer : null;
    return {
      question: question.prompt.slice(0, 2_000),
      correctAnswer: correctIndex === null ? 'Answer unavailable' : question.choices[correctIndex].slice(0, 500) || 'Answer unavailable',
      studentAnswer: selectedIndex === null ? 'Not answered' : question.choices[selectedIndex].slice(0, 500) || 'Blank option',
      explanation: typeof question.explanation === 'string' ? question.explanation.slice(0, 1_000) : '',
    };
  });
  const totalCount = Array.isArray(quiz?.questions) ? quiz.questions.length : 0;
  const answeredQuestions = questions.filter(question => {
    const answer = answerByQuestionId.get(question.id);
    return Boolean(answer && answer.answer >= 0 && answer.answer < question.choices.length);
  });
  const answeredCount = Math.min(totalCount, answeredQuestions.length);
  const correctCount = answeredQuestions.filter(question => answerByQuestionId.get(question.id)?.isCorrect).length;
  const incorrectCount = Math.max(0, answeredCount - correctCount);
  const unansweredCount = Math.max(0, totalCount - answeredCount);
  const missedCount = incorrectCount + unansweredCount;
  const hasAnswerDetails = totalCount > 0 && answeredCount === totalCount;
  const rawScore = typeof result?.score === 'number' && Number.isFinite(result.score) ? result.score : null;
  const score = rawScore !== null
    ? Math.min(100, Math.max(0, Math.round(rawScore)))
    : totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : null;
  const settings = quiz?.settings;
  const subject = settings?.mode === 'Past Questions'
    ? settings.sessionKind === 'mock'
      ? 'Mock Exam'
      : settings.selectedSubject || 'Past questions'
    : settings?.mode === 'Weakness Drill'
      ? 'Weakness drill'
      : settings?.mode === 'AI-Generated'
        ? settings.topic?.name || settings.topicName || 'Practice session'
        : settings?.mode === 'Upload' ? 'PDF practice' : 'Practice session';
  useEffect(() => {
    let cancelled = false;
    const cached = readQuizAiInsights(user?.id, insightQuizId);
    let availableAnalysis = cached?.analysis ?? result.aiAnalysis ?? null;
    setAnalysis(availableAnalysis);
    setRecommendations(cached?.recommendations ?? null);
    setAnalysisStatus(availableAnalysis ? 'ready' : analysisAnswers.length > 0 ? 'loading' : 'empty');
    setRecommendationsStatus(cached?.recommendations ? 'ready' : 'loading');

    const loadInsights = async () => {
      if (!availableAnalysis && analysisAnswers.length > 0) {
        try {
          const nextAnalysis = await loadQuizAiInsight(user?.id, insightQuizId, 'analysis', () => analyzeQuizResults(analysisAnswers));
          if (cancelled) return;
          availableAnalysis = nextAnalysis;
          setAnalysis(nextAnalysis);
          setAnalysisStatus('ready');
        } catch {
          if (cancelled) return;
          setAnalysisStatus('error');
        }
      }

      if (cancelled) return;
      try {
        const focusAreas = Array.isArray(availableAnalysis?.weakTopics)
          ? availableAnalysis.weakTopics.filter(topic => typeof topic === 'string' && topic.trim()).slice(0, 8)
          : [];
        const lowestScoringTopics = Array.isArray(result.topicPerformance)
          ? [...result.topicPerformance]
            .filter(topic => typeof topic?.topicName === 'string' && topic.topicName.trim() && topic.total > 0)
            .sort((left, right) => (left.correct / left.total) - (right.correct / right.total))
            .slice(0, 8)
            .map(topic => topic.topicName)
          : [];
        const recommendationTopics = focusAreas.length > 0
          ? focusAreas
          : lowestScoringTopics.length > 0 ? lowestScoringTopics : [subject.slice(0, 100)];
        const nextRecommendations = await loadQuizAiInsight(user?.id, insightQuizId, 'recommendations', () => getRecommendations(recommendationTopics));
        if (cancelled) return;
        setRecommendations(nextRecommendations);
        setRecommendationsStatus('ready');
      } catch {
        if (cancelled) return;
        setRecommendationsStatus('error');
      }
    };

    void loadInsights();
    return () => { cancelled = true; };
  }, [quiz, result, subject, insightAttempt, user?.id, insightQuizId]);

  const verifiedVideoSuggestions = Array.isArray(recommendations?.videos)
    ? recommendations.videos.filter(video => {
      if (!video || typeof video.title !== 'string' || typeof video.url !== 'string') return false;
      try {
        const url = new URL(video.url);
        const isShortLink = url.hostname === 'youtu.be' && /^\/[A-Za-z0-9_-]{11}\/?$/.test(url.pathname);
        const isYoutubeHost = ['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname);
        const validVideoPath = url.pathname === '/watch' && /^[A-Za-z0-9_-]{11}$/.test(url.searchParams.get('v') ?? '')
          || /^\/(?:shorts|live|embed)\/[A-Za-z0-9_-]{11}(?:\/|$)/.test(url.pathname);
        if (video.thumbnailUrl) {
          const thumbnail = new URL(video.thumbnailUrl);
          if (thumbnail.protocol !== 'https:' || !thumbnail.hostname.endsWith('.ytimg.com')) return false;
        }
        return url.protocol === 'https:' && (isShortLink || (isYoutubeHost && validVideoPath));
      }
      catch { return false; }
    })
    : [];
  const fallbackTopics = Array.isArray(analysis?.weakTopics)
    ? analysis.weakTopics.filter(topic => typeof topic === 'string' && topic.trim()).slice(0, 3)
    : [];
  const performanceFallbackTopics = Array.isArray(result.topicPerformance)
    ? [...result.topicPerformance]
      .filter(topic => typeof topic?.topicName === 'string' && topic.topicName.trim() && topic.total > 0)
      .sort((left, right) => (left.correct / left.total) - (right.correct / right.total))
      .slice(0, 3)
      .map(topic => topic.topicName)
    : [];
  const fallbackVideoTopics = fallbackTopics.length > 0
    ? fallbackTopics
    : performanceFallbackTopics.length > 0 ? performanceFallbackTopics : [subject];
  const fallbackVideoSuggestions = fallbackVideoTopics.map(topic => ({
    title: `${topic} lesson videos`,
    url: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${topic} lesson tutorial explained for students`)}`,
    isFallback: true,
  }));
  const videoSuggestions = verifiedVideoSuggestions.length > 0 ? verifiedVideoSuggestions : fallbackVideoSuggestions;
  const bookSuggestions = Array.isArray(recommendations?.books)
    ? recommendations.books.filter(book => book && typeof book.title === 'string' && typeof book.author === 'string')
    : [];
  const performanceSummary = totalCount === 0
    ? 'Question results are unavailable for this session.'
    : missedCount === 0
      ? `You answered all ${totalCount} questions correctly${score === null ? '.' : `, for ${score}% accuracy.`}`
      : `${correctCount} of ${totalCount} correct${score === null ? '' : ` (${score}%)`}. ${incorrectCount} incorrect and ${unansweredCount} unanswered.`;
  const reviewBreakdown = [
    incorrectCount > 0 ? `${incorrectCount} incorrect` : '',
    unansweredCount > 0 ? `${unansweredCount} unanswered` : '',
  ].filter(Boolean).join(' and ');
  const recommendationTitle = missedCount > 0
    ? `Review ${missedCount} question${missedCount === 1 ? '' : 's'}`
    : totalCount > 0 ? 'Keep building your momentum' : 'Review your answers';
  const recommendationCopy = missedCount > 0
    ? `You have ${reviewBreakdown} to check. Compare your choices with the correct answers, then ask the AI Tutor about anything that still feels unclear.`
    : totalCount > 0
      ? 'You got every question right. Try the set again later or move on to another quiz to keep the ideas fresh.'
      : 'Open the question review when it is available to compare your answers.';

  const openQuestionReview = () => {
    const reviewSection = reviewSectionRef.current;
    if (!reviewSection) return;
    reviewSection.open = true;
    reviewSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="quiz-results">
      <section className="quiz-results-overview ui-panel" aria-labelledby="quiz-results-heading">
        <div className="quiz-results-overview-copy">
          <p className="quiz-results-kicker">Session complete</p>
          <h2 id="quiz-results-heading">Nice work finishing this set.</h2>
          <p className="quiz-results-subtitle">
            {subject} · {hasAnswerDetails ? `${correctCount} of ${totalCount} correct` : score === null ? 'Score unavailable' : `${score}% score`}
          </p>
          <div className="quiz-results-actions">
            <button type="button" onClick={onRestart} className="quiz-results-button quiz-results-button--secondary">Try this set again</button>
            <button type="button" onClick={onNewQuiz} className="quiz-results-button quiz-results-button--primary">Choose another quiz</button>
          </div>
        </div>
        <div className="quiz-results-score-block" aria-label={score === null ? 'Score unavailable' : `Your score: ${score} percent`}>
          <span className="quiz-results-score-label">Your score</span>
          <strong>{score === null ? 'N/A' : `${score}%`}</strong>
          <span className="quiz-results-score-detail">{hasAnswerDetails ? `${correctCount} correct · ${missedCount} to review` : `${totalCount} questions`}</span>
        </div>
      </section>

      <div className="quiz-results-insights-grid">
        <section className="quiz-results-analysis ui-panel" aria-labelledby="quiz-analysis-heading">
          <header className="quiz-results-section-heading">
            <span className="quiz-results-section-icon" aria-hidden="true"><ChartBarIcon className="h-5 w-5" /></span>
            <div>
              <h3 id="quiz-analysis-heading">Performance analysis</h3>
              <p>AI reviews every item, including correct and unanswered answers.</p>
            </div>
          </header>
          <div className="quiz-results-stat-strip" aria-label="Answer breakdown">
            <div><strong>{correctCount}</strong><span>Correct</span></div>
            <div><strong>{incorrectCount}</strong><span>Incorrect</span></div>
            <div><strong>{unansweredCount}</strong><span>Skipped</span></div>
          </div>
          {analysisStatus === 'loading' ? (
            <div className="quiz-results-ai-loading" role="status">
              <LoadingIndicator size={28} speed={1.7} />
              <span>AI is reviewing all {analysisAnswers.length} questions and your answers.</span>
            </div>
          ) : analysisStatus === 'ready' && analysis ? (
            <p className="quiz-results-analysis-summary" aria-live="polite">{analysis.summary}</p>
          ) : (
            <div className="quiz-results-ai-fallback">
              <p className="quiz-results-analysis-summary">{performanceSummary}</p>
              {analysisStatus === 'error' && (
                <p className="quiz-results-ai-error" role="status">
                  We could not complete your performance analysis. Your score and answer breakdown are still available.
                  <button type="button" onClick={() => setInsightAttempt(attempt => attempt + 1)}>Try again</button>
                </p>
              )}
            </div>
          )}
          {analysisStatus === 'ready' && analysis?.weakTopics?.length > 0 && (
            <div className="quiz-results-focus-areas">
              <span>Areas to revisit</span>
              <ul>{analysis.weakTopics.slice(0, 4).map((topic, index) => <li key={`${topic}-${index}`}>{topic}</li>)}</ul>
            </div>
          )}
          {analysisStatus === 'ready' && analysis?.weakTopics?.length === 0 && (
            <p className="quiz-results-topic-empty">No recurring gaps stood out in this set. Keep your understanding fresh with a short review.</p>
          )}
        </section>

        <section className="quiz-results-recommendation ui-panel" aria-labelledby="quiz-recommendations-heading">
          <header className="quiz-results-section-heading">
            <span className="quiz-results-section-icon quiz-results-section-icon--recommendation" aria-hidden="true"><SparklesIcon className="h-5 w-5" /></span>
            <div>
              <h3 id="quiz-recommendations-heading">Study recommendations</h3>
              <p>Turn this result into your next useful study step.</p>
            </div>
          </header>
          <div className="quiz-results-focus">
            <span>Recommended focus</span>
            <strong>{recommendationTitle}</strong>
            <p>{recommendationCopy}</p>
          </div>
          <ul className="quiz-results-study-steps">
            <li><span aria-hidden="true"><CheckRoundedIcon /></span>Compare each missed answer with the correct option and explanation.</li>
            <li><span aria-hidden="true"><CheckRoundedIcon /></span>{analysis?.weakTopics?.[0] ? `Revisit ${analysis.weakTopics[0]} with a lesson, then practise it.` : 'Use a short lesson or reading to keep the ideas fresh.'}</li>
          </ul>
          {missedCount > 0 && (
            <button type="button" className="quiz-results-review-link" onClick={openQuestionReview}>
              Review {missedCount} missed question{missedCount === 1 ? '' : 's'}
            </button>
          )}
        </section>
      </div>

      <section className="quiz-results-resources-section ui-panel" aria-labelledby="quiz-resources-heading">
        <header className="quiz-results-section-heading">
          <span className="quiz-results-section-icon quiz-results-section-icon--recommendation" aria-hidden="true"><VideoCameraIcon className="h-5 w-5" /></span>
          <div>
            <h3 id="quiz-resources-heading">Video lessons and books to explore</h3>
            <p>Suggested videos and helpful reading for your next study session.</p>
          </div>
        </header>
        <div className="quiz-results-resources" aria-live="polite">
          {recommendationsStatus === 'loading' && (
            <div className="quiz-results-resource-loading" role="status"><LoadingIndicator size={25} speed={1.7} /><span>Finding videos and books for your next study session…</span></div>
          )}
          {recommendationsStatus === 'error' && (
            <p className="quiz-results-ai-error" role="status">
              Personalized suggestions could not load. Topic-based lesson searches are shown below.
              <button type="button" onClick={() => setInsightAttempt(attempt => attempt + 1)}>Try again</button>
            </p>
          )}
          {recommendationsStatus === 'ready' && verifiedVideoSuggestions.length === 0 && (
            <p className="quiz-results-ai-error" role="status">
              We could not find direct video links for these topics. Browse the lesson searches below or try again.
              <button type="button" onClick={() => setInsightAttempt(attempt => attempt + 1)}>Try again</button>
            </p>
          )}
          <div className="quiz-results-resources-grid">
            <section className="quiz-results-resource-group quiz-results-video-group" aria-labelledby="quiz-video-heading">
              <h4 id="quiz-video-heading"><VideoCameraIcon className="h-5 w-5" />Video lessons</h4>
              {videoSuggestions.length > 0 ? (
                <ul className="quiz-results-video-grid">{videoSuggestions.slice(0, 3).map((video, index) => (
                  <li key={`${video.title}-${index}`}>
                    <a className="quiz-results-video-link" href={video.url} target="_blank" rel="noopener noreferrer">
                      <span className="quiz-results-video-thumbnail">
                        <VideoCameraIcon className="quiz-results-video-fallback" aria-hidden="true" />
                        {video.thumbnailUrl && <img src={video.thumbnailUrl} alt="" loading="lazy" decoding="async" onError={event => { event.currentTarget.hidden = true; }} />}
                      </span>
                      <span className="quiz-results-video-copy"><strong>{video.title}</strong><small>{'isFallback' in video && video.isFallback ? 'Browse lessons' : 'Watch video'} <LaunchRoundedIcon aria-hidden="true" /></small></span>
                    </a>
                  </li>
                ))}</ul>
              ) : <p className="quiz-results-resource-empty">No video suggestions are available for this result.</p>}
            </section>
            <section className="quiz-results-resource-group" aria-labelledby="quiz-book-heading">
              <h4 id="quiz-book-heading"><BookOpenIcon className="h-5 w-5" />Books to explore</h4>
              {bookSuggestions.length > 0 ? (
                <ul>{bookSuggestions.slice(0, 3).map((book, index) => (
                  <li key={`${book.title}-${book.author}-${index}`}>
                    <a href={`https://books.google.com/books?q=${encodeURIComponent(`${book.title} ${book.author}`)}`} target="_blank" rel="noopener noreferrer">
                      <span><strong>{book.title}</strong><small>{book.author} · Find this book <LaunchRoundedIcon aria-hidden="true" /></small></span>
                    </a>
                  </li>
                ))}</ul>
              ) : <p className="quiz-results-resource-empty">No book suggestions are available for this result.</p>}
            </section>
          </div>
        </div>
      </section>

      <details ref={reviewSectionRef} className="quiz-review-section ui-panel">
        <summary className="quiz-review-section-summary">
          <span className="quiz-review-section-copy">
            <strong>Review your answers</strong>
          </span>
          <span className="quiz-review-section-action">
            <span className="quiz-review-action-open">Expand review</span>
            <span className="quiz-review-action-close">Collapse review</span>
          </span>
          <ExpandMoreRoundedIcon className="quiz-review-chevron" aria-hidden="true" />
        </summary>
        <div className="quiz-review-section-content">
          {questions.length === 0 && <p className="quiz-review-empty">Question review is unavailable for this quiz.</p>}
          {questions.map((question, index) => {
            const userAnswer = answerByQuestionId.get(question.id);
            const hasSelectedAnswer = userAnswer && Number.isInteger(userAnswer.answer)
              && userAnswer.answer >= 0 && userAnswer.answer < question.choices.length;
            const selectedAnswerIndex = hasSelectedAnswer ? userAnswer.answer : null;
            const selectedChoice = selectedAnswerIndex === null ? null : question.choices[selectedAnswerIndex];
            const isCorrect = Boolean(hasSelectedAnswer && userAnswer?.isCorrect);
            const correctAnswerIndex = Number.isInteger(question.answer)
              && question.answer >= 0 && question.answer < question.choices.length ? question.answer : null;
            const correctChoice = correctAnswerIndex === null ? null : question.choices[correctAnswerIndex];
            const selectedLabel = selectedAnswerIndex !== null ? `${String.fromCharCode(65 + selectedAnswerIndex)}. ` : '';
            const correctLabel = correctAnswerIndex !== null ? `${String.fromCharCode(65 + correctAnswerIndex)}. ` : '';
            const tutorPrompt = [
              'Please explain this quiz question step by step in clear, simple language. Explain why the correct answer is right and, when I chose a different option, why my answer is incorrect. Finish with one short tip to remember the idea.',
              `Question: ${question.prompt}`,
              `Answer options:\n${question.choices.map((choice, choiceIndex) => `${String.fromCharCode(65 + choiceIndex)}. ${choice}`).join('\n')}`,
              `My answer: ${selectedAnswerIndex === null ? 'I did not answer this question.' : `${selectedLabel}${selectedChoice ?? ''}`}`,
              `Correct answer: ${correctChoice === null ? 'Unavailable' : `${correctLabel}${correctChoice}`}`,
              question.explanation ? `Quiz explanation: ${question.explanation}` : '',
            ].filter(Boolean).join('\n\n');

            return (
              <details key={question.id} className={`quiz-review-item${isCorrect ? ' is-correct' : ' is-incorrect'}`}>
                <summary className="quiz-review-item-summary">
                  <span className={`quiz-review-item-status${isCorrect ? ' is-correct' : ' is-incorrect'}`} aria-hidden="true">
                    {isCorrect ? <CheckRoundedIcon /> : <CloseRoundedIcon />}
                  </span>
                  <span className="quiz-review-item-title">
                    <strong>Question {index + 1}</strong>
                    <span>{isCorrect ? 'Correct' : hasSelectedAnswer ? 'Needs review' : 'Not answered'}</span>
                  </span>
                  <span className="quiz-review-item-action">
                    <span className="quiz-review-action-open">Show answer</span>
                    <span className="quiz-review-action-close">Hide answer</span>
                  </span>
                  <ExpandMoreRoundedIcon className="quiz-review-chevron" aria-hidden="true" />
                </summary>
                <div className="quiz-review-item-content">
                  <p className="quiz-review-question-prompt"><MathText>{question.prompt}</MathText></p>
                  <QuestionImage src={question.imageUrl ?? question.image} alt="Question illustration" compact />
                  <div className="quiz-review-answer-list">
                    <div className={`quiz-review-answer${isCorrect ? ' quiz-review-answer--correct' : hasSelectedAnswer ? ' quiz-review-answer--incorrect' : ' quiz-review-answer--unanswered'}`}>
                      <span>Your answer{isCorrect ? ' · correct' : ''}</span>
                      <strong>{hasSelectedAnswer ? <>{selectedLabel}<MathText>{selectedChoice || ''}</MathText></> : 'Not answered'}</strong>
                    </div>
                    <div className="quiz-review-answer quiz-review-answer--correct">
                      <span>Correct answer</span>
                      <strong>{correctChoice === null ? 'Answer unavailable' : <>{correctLabel}<MathText>{correctChoice}</MathText></>}</strong>
                    </div>
                  </div>
                  <div className="quiz-review-tutor-cta">
                    <p>Want a step-by-step explanation?</p>
                    <button
                      type="button"
                      className="quiz-review-tutor-button"
                      onClick={() => void navigate({ to: '/ai-tutor', search: { prompt: tutorPrompt } })}
                    >
                      <AutoAwesomeRoundedIcon aria-hidden="true" />
                      Ask AI Tutor
                    </button>
                  </div>
                </div>
              </details>
            );
          })}
        </div>
      </details>
    </div>
  );
};

export default QuizResults;
