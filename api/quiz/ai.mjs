import { GoogleGenAI, Type } from '@google/genai';
import { json, readJson, serverError } from '../../server/payments/http.mjs';
import { authenticatedUser, currentMembership } from '../../server/payments/store.mjs';

const questionSchema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      prompt: { type: Type.STRING },
      choices: { type: Type.ARRAY, items: { type: Type.STRING } },
      answer: { type: Type.INTEGER },
      explanation: { type: Type.STRING },
    },
    required: ['prompt', 'choices', 'answer', 'explanation'],
  },
};

const analysisSchema = {
  type: Type.OBJECT,
  properties: {
    weakTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
    summary: { type: Type.STRING },
  },
  required: ['weakTopics', 'summary'],
};

const recommendationSchema = {
  type: Type.OBJECT,
  properties: {
    videos: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { title: { type: Type.STRING }, url: { type: Type.STRING } }, required: ['title', 'url'] } },
    books: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { title: { type: Type.STRING }, author: { type: Type.STRING } }, required: ['title', 'author'] } },
  },
  required: ['videos', 'books'],
};

function youtubeVideoId(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return null;
    if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)) {
      if (url.pathname === '/watch') return url.searchParams.get('v')?.match(/^[A-Za-z0-9_-]{11}$/)?.[0] ?? null;
      const match = url.pathname.match(/^\/(?:shorts|live|embed)\/([A-Za-z0-9_-]{11})(?:\/|$)/);
      return match?.[1] ?? null;
    }
    if (url.hostname === 'youtu.be') return url.pathname.slice(1).match(/^[A-Za-z0-9_-]{11}$/)?.[0] ?? null;
    return null;
  } catch {
    return null;
  }
}

function validVideoRecommendation(video) {
  const id = youtubeVideoId(video?.url);
  return id && validText(video?.title, 180)
    ? { title: video.title.trim(), url: video.url, thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` }
    : null;
}

function validText(value, max) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max;
}

class GeminiProviderError extends Error {
  constructor(code, message, status = 502) {
    super(message);
    this.name = 'GeminiProviderError';
    this.code = code;
    this.status = status;
  }
}

function getGeminiFailure(error) {
  const message = error instanceof Error ? error.message : String(error ?? '');
  const providerStatus = Number(error?.status ?? error?.statusCode);
  if (providerStatus === 429 || /RESOURCE_EXHAUSTED/i.test(message)) {
    return new GeminiProviderError(
      'AI_PROVIDER_QUOTA_EXCEEDED',
      'AI study tools are temporarily busy. Please try again later.',
      429,
    );
  }
  if (/GEMINI_API_KEY is not configured/i.test(message)) {
    return new GeminiProviderError(
      'AI_PROVIDER_NOT_CONFIGURED',
      'AI study tools are temporarily unavailable. Please try again later.',
      503,
    );
  }
  if (providerStatus === 403 || /PERMISSION_DENIED|ACCESS_DENIED/i.test(message)) {
    return new GeminiProviderError(
      'AI_PROVIDER_ACCESS_DENIED',
      'AI study tools are temporarily unavailable. Please try again later.',
    );
  }
  if (/fetch failed|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN/i.test(message)) {
    return new GeminiProviderError(
      'AI_PROVIDER_UNREACHABLE',
      'AI study tools are temporarily unavailable. Please try again later.',
    );
  }
  return new GeminiProviderError(
    'AI_PROVIDER_REQUEST_FAILED',
    'AI study tools are temporarily unavailable. Please try again later.',
  );
}

async function requestGemini(contents, schema, tools = []) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw getGeminiFailure(new Error('GEMINI_API_KEY is not configured'));
  const ai = new GoogleGenAI({ apiKey: key });
  try {
    const config = {
      ...(tools.length > 0 ? { tools } : {}),
      ...(schema ? { responseMimeType: 'application/json', responseSchema: schema } : {}),
    };
    return await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents,
      ...(Object.keys(config).length > 0 ? { config } : {}),
    });
  } catch (error) {
    const failure = getGeminiFailure(error);
    // Log only the classified failure. Provider errors can include request data.
    console.error(`[quiz-ai] ${failure.code}`);
    throw failure;
  }
}

async function generate(prompt, schema, tools = []) {
  const response = await requestGemini(prompt, schema, tools);
  return JSON.parse(response.text || 'null');
}

async function generateTutorResponse(conversation) {
  const recentConversation = conversation.slice(-16).map(({ role, content }) =>
    `${role === 'user' ? 'Student' : 'Tutor'}: ${content}`
  ).join('\n\n');
  const response = await requestGemini(
    `You are the iWanPass AI tutor, a patient and encouraging exam-preparation tutor. Help secondary-school students understand concepts clearly, show reasoning in small steps, and use examples when helpful. Keep answers focused and readable. Format maths with LaTeX delimiters: use \\(x^2\\) for inline maths and \\[\\frac{a}{b}\\] for displayed equations. If a question is ambiguous, ask one short clarifying question. Never invent exam facts or claim certainty when unsure.\n\nConversation so far:\n${recentConversation}\n\nTutor:`,
  );
  return response.text?.trim();
}

export async function POST(request) {
  try {
    const user = await authenticatedUser(request);
    if (!user) return json({ error: 'Log in to use AI study tools.' }, 401);
    let body;
    // Full mock exams can contain well over 100 answer records. Keep a firm
    // request bound while allowing the result screen to send every question.
    try { body = await readJson(request, 1_200_000); }
    catch { return json({ error: 'Invalid AI request.' }, 400); }
    const membership = await currentMembership(user);
    if (body?.action === 'tutor' && !membership.paidActive) {
      return json({ error: 'AI Tutor requires an active paid exam plan.', upgradeRequired: true }, 403);
    }
    if (!membership.active) return json({ error: 'Subscribe to use study tools.', upgradeRequired: true }, 403);

    if (body?.action === 'topic' || body?.action === 'pdf') {
      if (!membership.trialActive && !membership.paidActive) {
        return json({ error: 'AI-generated and PDF quizzes require an active trial or exam plan.', upgradeRequired: true }, 403);
      }
      const count = Number(body.numQuestions);
      if (!Number.isInteger(count) || count < 1 || count > 30) return json({ error: 'Choose 1 to 30 questions.' }, 400);
      const source = body.action === 'topic' ? body.topic : body.pdfContent;
      if (!validText(source, body.action === 'topic' ? 120 : 50_000)) return json({ error: 'Invalid quiz source.' }, 400);
      const prompt = body.action === 'topic'
        ? `Generate ${count} high-school exam-style multiple-choice questions about "${source}". Each question must have four choices, a zero-based correct answer index, and a brief explanation.`
        : `Generate ${count} high-school exam-style multiple-choice questions based only on the following PDF text. Each question must have four choices, a zero-based correct answer index, and a brief explanation.\n\n${source}`;
      const questionPrompt = prompt + ' Wrap maths in LaTeX delimiters such as \\(x^2\\) or \\[\\frac{a}{b}\\].';
      const questions = await generate(questionPrompt, questionSchema);
      if (!Array.isArray(questions) || questions.length === 0 || questions.some((q) => !validText(q.prompt, 2_000) || !Array.isArray(q.choices) || q.choices.length !== 4 || !Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3)) {
        throw new Error('AI returned invalid questions');
      }
      return json(questions);
    }

    if (body?.action === 'analysis') {
      // `incorrectAnswers` remains accepted for compatibility with older clients.
      const answers = Array.isArray(body.answers) ? body.answers : body.incorrectAnswers;
      if (!Array.isArray(answers) || answers.length > 240 || answers.some((item) =>
        !item || !validText(item.question, 2_000) || !validText(item.correctAnswer, 500)
        || !validText(item.studentAnswer, 500)
        || (item.explanation !== undefined && (typeof item.explanation !== 'string' || item.explanation.length > 1_000))
      )) {
        return json({ error: 'Invalid quiz answers.' }, 400);
      }
      if (answers.length === 0) return json({ weakTopics: [], summary: 'There are no saved answers to analyze for this session.' });
      const prompt = `You are an exam-preparation coach. Review every question and response below, including answers the student got right and questions they skipped. Use correct responses as evidence of strengths and to put mistakes in context. Identify no more than four specific concepts or skills the student should revisit, and only name areas supported by the supplied questions. Distinguish skipped questions from incorrect answers. Give a concise, constructive performance summary grounded in this attempt. If the student answered everything correctly, return an empty weakTopics array and describe what they did well. Do not invent curriculum topics.\n\n${answers.map((a, index) => `Question ${index + 1}: ${a.question}\nCorrect answer: ${a.correctAnswer}\nStudent answer: ${a.studentAnswer}\nExplanation: ${String(a.explanation || '').slice(0, 1_000)}`).join('\n\n')}`;
      const analysis = await generate(prompt, analysisSchema);
      if (!analysis || !Array.isArray(analysis.weakTopics) || typeof analysis.summary !== 'string') throw new Error('AI returned invalid analysis');
      return json(analysis);
    }

    if (body?.action === 'recommendations') {
      const topics = body.weakTopics;
      if (!Array.isArray(topics) || topics.length > 20 || topics.some((topic) => !validText(topic, 100))) {
        return json({ error: 'Invalid topics.' }, 400);
      }
      if (topics.length === 0) return json({ videos: [], books: [] });
      const prompt = `Search Google for 1 to 3 real YouTube videos that teach these topics to a high-school student: ${topics.join(', ')}. Search each topic and favor clear lessons, tutorials, explanations, and classroom teaching from educational creators. A video can qualify when its title, channel, or search description makes the instructional purpose clear; the exact word "lesson" does not need to appear in its title. Skip obvious pranks, reactions, entertainment, and unrelated videos, but do not reject a useful teaching video just because its title is informal. Return the real video title and its direct individual YouTube video URL in watch, shorts, or youtu.be form. Do not return YouTube search, channel, or playlist URLs, and do not invent video IDs. If Google Search finds fewer than three good matches, return the matches it did find. Also recommend 2-3 real books for these topics with their correct authors.`;
      const response = await requestGemini(prompt, recommendationSchema, [{ googleSearch: {} }]);
      const recommendations = JSON.parse(response.text || 'null');
      if (!recommendations || !Array.isArray(recommendations.videos) || !Array.isArray(recommendations.books)) throw new Error('AI returned invalid recommendations');
      const groundedVideos = (response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [])
        .map((chunk) => chunk?.web)
        .filter((web) => web && typeof web.uri === 'string')
        .map((web) => validVideoRecommendation({ title: web.title, url: web.uri }))
        .filter(Boolean);
      const videos = [...recommendations.videos, ...groundedVideos]
        .map(validVideoRecommendation)
        .filter(Boolean)
        .filter((video, index, all) => all.findIndex((item) => youtubeVideoId(item.url) === youtubeVideoId(video.url)) === index)
        .slice(0, 3);
      return json({
        videos,
        books: recommendations.books.slice(0, 3),
      });
    }

    if (body?.action === 'tutor') {
      const conversation = body.conversation;
      if (!Array.isArray(conversation) || conversation.length === 0 || conversation.length > 32
        || conversation.some((turn) => !turn || !['user', 'assistant'].includes(turn.role) || !validText(turn.content, 4_000))
        || conversation.reduce((total, turn) => total + turn.content.length, 0) > 16_000
        || conversation.at(-1)?.role !== 'user') {
        return json({ error: 'Invalid tutor conversation.' }, 400);
      }
      const response = await generateTutorResponse(conversation);
      if (!validText(response, 8_000)) throw new Error('AI returned an invalid tutor response');
      return json({ response });
    }

    return json({ error: 'Unknown AI action.' }, 400);
  } catch (error) {
    if (error instanceof GeminiProviderError) {
      return json({ error: error.message, code: error.code }, error.status);
    }
    return serverError(error);
  }
}
