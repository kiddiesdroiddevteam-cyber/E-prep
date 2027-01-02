import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import RestartAltRoundedIcon from '@mui/icons-material/RestartAltRounded';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import { generateTutorResponse, type TutorTurn } from '@/services/geminiService';
import { useAuth } from '@/contexts/AuthContext';
import { getBillingAccess, type BillingAccess } from '@/services/billingService';
import MathText from '@/components/MathText';
import LoadingIndicator from '@/components/ui/LoadingIndicator';

type TutorMessage = TutorTurn & {
  id: string;
  pending?: boolean;
};

const suggestions = [
  'Explain quadratic equations simply',
  'How do I balance chemical equations?',
  'Give me a JAMB-style question on motion',
  'Help me remember the parts of a cell',
];

const AITutorPage = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const { prompt: initialPrompt } = useSearch({ strict: false }) as { prompt?: string };
  const [billingAccess, setBillingAccess] = useState<BillingAccess | null>(null);
  const [accessError, setAccessError] = useState(false);
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const handledPromptRef = useRef<string | null>(null);

  useEffect(() => {
    const originalTitle = document.title;
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    const originalDescription = description?.content;
    document.title = 'AI Tutor for WAEC and JAMB Exam Prep | iWanPass';
    if (description) description.content = 'Get clear, step-by-step help with WAEC, JAMB, NECO and Common Entrance topics from the iWanPass AI tutor. Practise maths, science and more.';
    return () => {
      document.title = originalTitle;
      if (description && originalDescription !== undefined) description.content = originalDescription;
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isSending]);

  const sendMessage = async (value: string) => {
    const content = value.trim();
    if (!content || isSending) return;

    setIsSending(true);
    setAccessError(false);

    let access = billingAccess;
    if (!access) {
      if (!user) {
        setInput(content);
        setAccessError(true);
        setIsSending(false);
        return;
      }

      try {
        access = await getBillingAccess(user.id, user.created_at);
        setBillingAccess(access);
      } catch {
        setInput(content);
        setAccessError(true);
        setIsSending(false);
        return;
      }
    }

    if (!access.paidActive) {
      setInput(content);
      setIsSending(false);
      return;
    }

    const userMessage: TutorMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content,
    };
    const pendingMessage: TutorMessage = {
      id: `tutor-${Date.now()}`,
      role: 'assistant',
      content: '',
      pending: true,
    };
    const conversation = [...messages, userMessage];
    setMessages([...conversation, pendingMessage]);
    setInput('');

    try {
      const response = await generateTutorResponse(conversation.map(({ role, content: turnContent }) => ({
        role,
        content: turnContent,
      })));
      setMessages(current => current.map(message => message.id === pendingMessage.id
        ? { ...message, content: response, pending: false }
        : message));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The tutor could not respond just now. Please try again.';
      setMessages(current => current.map(item => item.id === pendingMessage.id
        ? { ...item, content: message, pending: false }
        : item));
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void sendMessage(input);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendMessage(input);
    }
  };

  useEffect(() => {
    if (!initialPrompt || authLoading || handledPromptRef.current === initialPrompt) return;
    handledPromptRef.current = initialPrompt;
    setInput(initialPrompt);
    void sendMessage(initialPrompt);
    void navigate({ to: '/ai-tutor', search: { prompt: undefined }, replace: true });
  }, [authLoading, initialPrompt, navigate, sendMessage]);

  const startNewChat = () => {
    if (!isSending) setMessages([]);
  };

  if (authLoading) {
    return <main className="route-loading-shell" role="status" aria-live="polite" aria-label="Loading AI Tutor"><LoadingIndicator /></main>;
  }

  if (accessError) {
    return (
      <div className="ui-page">
        <main className="study-main ai-tutor-main min-h-screen">
          <div className="ai-tutor-state-layout">
            <section className="ui-panel ai-tutor-access-card">
              <span className="ai-tutor-state-icon ai-tutor-state-icon--error"><LockOutlinedIcon aria-hidden="true" /></span>
              <h1>We couldn’t check your access</h1>
              <p>Try again to check whether your paid exam plan includes the AI Tutor.</p>
              <div className="ai-tutor-state-actions">
                <button
                  type="button"
                  onClick={() => { if (input.trim()) void sendMessage(input); }}
                  disabled={!input.trim() || isSending}
                  className="ai-tutor-action-button"
                >
                  {isSending ? <><LoadingIndicator size="24" color="currentColor" /> Checking…</> : 'Check again'}
                </button>
                <Link to="/subscription" className="ai-tutor-secondary-button">
                  View exam plans
                </Link>
              </div>
            </section>
          </div>
        </main>
      </div>
    );
  }

  if (billingAccess && !billingAccess.paidActive) {
    return (
      <div className="ui-page">
        <main className="study-main ai-tutor-main min-h-screen">
          <div className="ai-tutor-state-layout">
            <section className="ui-panel ai-tutor-access-card">
              <span className="ai-tutor-state-icon"><LockOutlinedIcon aria-hidden="true" /></span>
              <h1>Unlock the AI Tutor</h1>
              <p>AI Tutor access is included with any active paid exam plan.</p>
              {billingAccess?.trialActive && (
                <p className="ai-tutor-trial-note">
                  Your three-day trial includes past questions for every exam, AI-generated quizzes, and PDF quizzes. Choose a paid exam plan to unlock the AI Tutor.
                </p>
              )}
              <Link to="/subscription" className="ai-tutor-action-button ai-tutor-plan-link">
                View exam plans
              </Link>
            </section>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="ui-page">
      <main className="study-main ai-tutor-main min-h-screen">
        <div className="ai-tutor-layout">
          <header className="ai-tutor-heading">
            <h1>AI tutor</h1>
            <button
              type="button"
              onClick={startNewChat}
              disabled={!messages.length || isSending}
              className="ai-tutor-new-chat"
            >
              <RestartAltRoundedIcon sx={{ fontSize: 18 }} /> New chat
            </button>
          </header>

          <section aria-label="AI tutor conversation" className="ai-tutor-shell">
            <div className={`ai-tutor-messages${messages.length ? ' has-conversation' : ''}`} aria-live="polite">
              {!messages.length ? (
                <div className="ai-tutor-empty">
                  <div className="ai-tutor-empty-copy">
                    <h3>What are you working on?</h3>
                    <p>Ask for an explanation, a worked example, or a practice question for your next exam.</p>
                    <h4>Try a prompt</h4>
                    <div className="ai-tutor-suggestions">
                    {suggestions.map(prompt => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendMessage(prompt)}
                        className="ai-tutor-suggestion"
                      >
                        {prompt}
                      </button>
                    ))}
                    </div>
                  </div>
                  <figure className="ai-tutor-art">
                    {/* Source: SketchValley AI Learning & Education Robot with Teacher (https://sketchvalley.com/illustration/ai-learning-education-robot-with-teacher/); commercial use allowed, no attribution required. */}
                    <img src="/ai-learning-robot-teacher.webp" width={900} height={640} alt="A teacher with a book and pencil beside a friendly AI learning assistant" />
                  </figure>
                </div>
              ) : (
                <div className="ai-tutor-transcript">
                  {messages.map(message => (
                    <div key={message.id} className={`ai-tutor-message-row ${message.role === 'user' ? 'is-user' : 'is-assistant'}`}>
                      <div className={`ai-tutor-message ${message.role === 'user' ? 'is-user' : 'is-assistant'}`}>
                        <p className="ai-tutor-message-label">
                          {message.role === 'user' ? 'You' : 'iWanPass tutor'}
                        </p>
                        {message.pending ? (
                          <p className="ai-tutor-message-content is-pending"><span>Thinking through this…</span></p>
                        ) : (
                          <p className="ai-tutor-message-content"><MathText>{message.content}</MathText></p>
                        )}
                      </div>
                    </div>
                  ))}
                  <div ref={bottomRef} />
                </div>
              )}
            </div>

            <form onSubmit={handleSubmit} className="ai-tutor-composer">
              <div className="ai-tutor-composer-field">
                <label className="sr-only" htmlFor="tutor-message">Your question</label>
                <textarea
                  id="tutor-message"
                  rows={2}
                  value={input}
                  onChange={event => setInput(event.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask your tutor a question…"
                  className="ai-tutor-input"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || isSending}
                  aria-label="Send question"
                  className="ai-tutor-send"
                >
                  {isSending ? <LoadingIndicator size="26" color="currentColor" /> : <SendRoundedIcon sx={{ fontSize: 19 }} />}
                </button>
              </div>
              <p className="ai-tutor-composer-hint">Press Enter to send · Shift + Enter for a new line</p>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
};

export default AITutorPage;
