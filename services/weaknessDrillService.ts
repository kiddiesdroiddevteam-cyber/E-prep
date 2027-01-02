import type { Question } from '@/types';
import { supabase } from '@/integrations/supabase/client';

type SavedQuestionAttempt = {
  quiz_id?: unknown;
  questions?: unknown;
  subject?: unknown;
  created_at?: unknown;
};

type SavedQuestionResult = {
  quiz_id?: unknown;
  answers?: unknown;
};

export const getMissedQuestions = async (): Promise<Question[]> => {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) throw new Error('Log in again to review your missed questions.');

  const userId = userData.user.id;
  const [attemptResponse, resultResponse] = await Promise.all([
    supabase.from<any, any>('quiz_attempts')
      .select('quiz_id,questions,subject,created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase.from<any, any>('quiz_results')
      .select('quiz_id,answers')
      .eq('user_id', userId),
  ]);
  if (attemptResponse.error || resultResponse.error) {
    throw new Error('We could not read your quiz history. Please try again.');
  }

  const resultsByQuizId = new Map<string, SavedQuestionResult>();
  for (const result of (resultResponse.data ?? []) as SavedQuestionResult[]) {
    if (typeof result.quiz_id === 'string') resultsByQuizId.set(result.quiz_id, result);
  }

  const uniqueMissedQuestions = new Map<string, Question>();
  for (const attempt of (attemptResponse.data ?? []) as SavedQuestionAttempt[]) {
    if (typeof attempt.quiz_id !== 'string' || !Array.isArray(attempt.questions)) continue;
    const savedAnswers = resultsByQuizId.get(attempt.quiz_id)?.answers;
    if (!Array.isArray(savedAnswers)) continue;

    const questionsById = new Map<string, Record<string, unknown>>();
    for (const item of attempt.questions) {
      if (item && typeof item === 'object' && typeof (item as Record<string, unknown>).id === 'string') {
        const rawQuestion = item as Record<string, unknown>;
        questionsById.set(rawQuestion.id as string, rawQuestion);
      }
    }

    for (const savedAnswer of savedAnswers) {
      if (!savedAnswer || typeof savedAnswer !== 'object') continue;
      const answer = savedAnswer as Record<string, unknown>;
      if (typeof answer.questionId !== 'string') continue;
      const rawQuestion = questionsById.get(answer.questionId);
      if (!rawQuestion) continue;

      const prompt = typeof rawQuestion.prompt === 'string' ? rawQuestion.prompt : rawQuestion.question;
      const rawChoices = Array.isArray(rawQuestion.choices) ? rawQuestion.choices : rawQuestion.options;
      const choices = Array.isArray(rawChoices) ? rawChoices.filter((choice): choice is string => typeof choice === 'string') : [];
      const correctAnswer = rawQuestion.answer;
      if (typeof prompt !== 'string' || !prompt.trim() || choices.length < 2 || !Number.isInteger(correctAnswer) || Number(correctAnswer) < 0 || Number(correctAnswer) >= choices.length) continue;

      const isIncorrect = typeof answer.isCorrect === 'boolean'
        ? !answer.isCorrect
        : !Number.isInteger(answer.answer) || answer.answer !== correctAnswer;
      if (!isIncorrect) continue;

      const normalizedQuestion: Question = {
        ...rawQuestion,
        id: answer.questionId,
        prompt,
        question: typeof rawQuestion.question === 'string' ? rawQuestion.question : prompt,
        choices,
        options: choices,
        answer: correctAnswer as number,
        explanation: typeof rawQuestion.explanation === 'string' ? rawQuestion.explanation : '',
        topicId: typeof rawQuestion.topicId === 'string'
          ? rawQuestion.topicId
          : typeof attempt.subject === 'string' ? attempt.subject : 'weakness-drill',
      } as Question;
      const imageKey = typeof rawQuestion.image === 'string' ? rawQuestion.image : typeof rawQuestion.imageUrl === 'string' ? rawQuestion.imageUrl : '';
      const contentKey = [prompt.trim().toLowerCase(), choices.map(choice => choice.trim().toLowerCase()).join('|'), correctAnswer, imageKey].join('::');
      if (!uniqueMissedQuestions.has(contentKey)) uniqueMissedQuestions.set(contentKey, normalizedQuestion);
    }
  }

  return [...uniqueMissedQuestions.values()];
};
