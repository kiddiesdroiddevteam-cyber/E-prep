import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import { useAuth } from '../contexts/AuthContext';
import { fieldErrors, resetRequestSchema, signInSchema, signUpSchema } from '../authValidation';
import { safeAuthRedirect } from '../authRedirect';
import { setSessionPersistence, supabase } from '@/integrations/supabase/client';
import Button from '../components/ui/Button';
import LoadingIndicator from '@/components/ui/LoadingIndicator';
import { authErrorMessage } from '@/services/authMessages';

type AuthView = 'signin' | 'signup' | 'forgot' | 'check-email' | 'reset-sent';
type TextFieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  className?: string;
  type?: 'text' | 'email' | 'password';
  autoComplete?: string;
  disabled?: boolean;
};

const studentSlides = [
  {
    image: 'https://images.unsplash.com/photo-1744809482817-9a9d4fc280af?auto=format&fit=crop&w=1100&q=82',
    alt: 'Students learning in a classroom in Accra, Ghana',
  },
  {
    image: 'https://images.unsplash.com/photo-1753892208880-7032f44ad6ea?auto=format&fit=crop&w=1100&q=82',
    alt: 'Students focused on their schoolwork in a classroom',
  },
  {
    image: 'https://images.unsplash.com/photo-1721468184185-214871ec4411?auto=format&fit=crop&w=1100&q=82',
    alt: 'A student writing at a desk in Accra, Ghana',
  },
];

function StudentPhotoPanel() {
  const [activeSlide, setActiveSlide] = useState(0);

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reducedMotion.matches) return;
    const timer = window.setInterval(() => setActiveSlide(current => (current + 1) % studentSlides.length), 4000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <aside className="learning-auth-visual" aria-label="Students learning across Africa">
      <div className="learning-auth-visual-frame">
        {studentSlides.map((slide, index) => (
          <img
            key={slide.image}
            src={slide.image}
            alt={index === activeSlide ? slide.alt : ''}
            aria-hidden={index !== activeSlide}
            className={`learning-auth-visual-image${index === activeSlide ? ' is-active' : ''}`}
            loading={index === 0 ? 'eager' : 'lazy'}
            decoding="async"
          />
        ))}
        <div className="learning-auth-visual-dots" role="group" aria-label="Choose a student photo">
          {studentSlides.map((slide, index) => (
            <button
              key={slide.image}
              type="button"
              aria-label={`Show photo ${index + 1} of ${studentSlides.length}`}
              aria-pressed={index === activeSlide}
              onClick={() => setActiveSlide(index)}
              className={`learning-auth-visual-dot${index === activeSlide ? ' is-active' : ''}`}
            />
          ))}
        </div>
      </div>
    </aside>
  );
}

function TextField({ id, label, value, onChange, error, hint, className = '', type = 'text', autoComplete, disabled }: TextFieldProps) {
  const [visible, setVisible] = useState(false);
  const isPassword = type === 'password';
  const describedBy = [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`learning-auth-field ${className}`}>
      <label htmlFor={id} className="learning-auth-label">{label}</label>
      <div className={`learning-auth-input-wrap${error ? ' is-invalid' : ''}`}>
        <input
          id={id} name={id} type={isPassword && visible ? 'text' : type} value={value}
          onChange={event => onChange(event.target.value)} autoComplete={autoComplete}
          disabled={disabled} required aria-invalid={Boolean(error)} aria-describedby={describedBy}
          spellCheck={type !== 'email' && !isPassword} autoCapitalize={type === 'email' ? 'none' : undefined}
          className="learning-auth-input"
        />
        {isPassword && <button type="button" onClick={() => setVisible(value => !value)} aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`} aria-pressed={visible} className="learning-auth-password-toggle">
          {visible ? <VisibilityOffOutlinedIcon aria-hidden="true" /> : <VisibilityOutlinedIcon aria-hidden="true" />}
        </button>}
      </div>
      {hint && <p id={`${id}-hint`} className="learning-auth-hint">{hint}</p>}
      {error && <p id={`${id}-error`} className="learning-auth-field-error">{error}</p>}
    </div>
  );
}

const AuthPage: React.FC = () => {
  const [view, setView] = useState<AuthView>(() => {
    const mode = new URLSearchParams(window.location.search).get('mode');
    return mode === 'signup' ? 'signup' : mode === 'forgot' ? 'forgot' : 'signin';
  });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [category, setCategory] = useState('');
  const [confirmationStatus, setConfirmationStatus] = useState('');
  const [isResendingConfirmation, setIsResendingConfirmation] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const isRedirecting = useRef(false);
  const shouldFocusFirstInvalidField = useRef(false);
  const { signUp, signIn, resendSignupConfirmation, sendPasswordReset, user, loading } = useAuth();

  useEffect(() => {
    if (!shouldFocusFirstInvalidField.current) return;
    shouldFocusFirstInvalidField.current = false;
    const fieldIds: Partial<Record<AuthView, Record<string, string>>> = {
      signin: { email: 'signin-email', password: 'signin-password' },
      signup: { fullName: 'signup-name', email: 'signup-email', password: 'signup-password', confirmPassword: 'signup-confirm-password', category: 'signup-category' },
      forgot: { email: 'reset-email' },
    };
    const firstInvalidField = Object.keys(errors).find(field => Boolean(errors[field]) && fieldIds[view]?.[field]);
    const inputId = firstInvalidField ? fieldIds[view]?.[firstInvalidField] : undefined;
    if (inputId) document.getElementById(inputId)?.focus();
  }, [errors, view]);

  const goToDestination = useCallback(() => {
    if (isRedirecting.current) return;
    isRedirecting.current = true;
    const requested = new URLSearchParams(window.location.search).get('redirect');
    window.location.replace(safeAuthRedirect(requested, window.location.origin));
  }, []);

  useEffect(() => {
    if (!loading && user) goToDestination();
  }, [loading, user, goToDestination]);

  if (loading || user) {
    return <main className="route-loading-shell" role="status" aria-live="polite" aria-label="Opening your study space"><LoadingIndicator /></main>;
  }

  const switchView = (next: AuthView) => {
    setView(next);
    setErrors({});
    setFormError('');
    setPassword('');
    setConfirmPassword('');
  };

  const updateField = (field: string, value: string, setter: (value: string) => void) => {
    setter(value);
    setErrors(previous => ({ ...previous, [field]: '' }));
    setFormError('');
  };

  const handleSignIn = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isLoading) return;
    const parsed = signInSchema.safeParse({ email, password });
    if (!parsed.success) { setFormError(''); shouldFocusFirstInvalidField.current = true; setErrors(fieldErrors(parsed.error)); return; }
    setIsLoading(true);
    setErrors({});
    setFormError('');
    try {
      const { error } = rememberMe
        ? await signIn(parsed.data.email, parsed.data.password, true)
        : await signIn(parsed.data.email, parsed.data.password);
      if (error) setFormError(authErrorMessage(error, 'signIn'));
    } catch (error) {
      setFormError(authErrorMessage(error, 'signIn'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (isLoading) return;
    setIsLoading(true);
    setFormError('');
    setErrors({});
    setSessionPersistence(false);
    const requested = new URLSearchParams(window.location.search).get('redirect');
    const destination = safeAuthRedirect(requested, window.location.origin);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/auth?redirect=${encodeURIComponent(destination)}`,
        },
      });
      if (error) setFormError(authErrorMessage(error, 'signIn'));
    } catch (error) {
      setFormError(authErrorMessage(error, 'signIn'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignUp = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isLoading) return;
    const parsed = signUpSchema.safeParse({ fullName, email, password, confirmPassword, category });
    if (!parsed.success) { setFormError(''); shouldFocusFirstInvalidField.current = true; setErrors(fieldErrors(parsed.error)); return; }
    setIsLoading(true);
    setErrors({});
    setFormError('');
    try {
      const { error, session } = await signUp(parsed.data.email, parsed.data.password, parsed.data.fullName, parsed.data.category, '/dashboard');
      if (error) setFormError(authErrorMessage(error, 'signUp'));
      else if (session) goToDestination();
      else {
        setPassword('');
        setConfirmPassword('');
        setConfirmationStatus('');
        setView('check-email');
      }
    } catch (error) {
      setFormError(authErrorMessage(error, 'signUp'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!email || isResendingConfirmation) return;
    setIsResendingConfirmation(true);
    setFormError('');
    setConfirmationStatus('');
    try {
      const { error } = await resendSignupConfirmation(email, '/dashboard');
      if (error) setFormError(authErrorMessage(error, 'signUp'));
      else setConfirmationStatus('A fresh confirmation link has been sent to ' + email + '.');
    } catch {
      setFormError(authErrorMessage(null, 'signUp'));
    } finally {
      setIsResendingConfirmation(false);
    }
  };

  const handleResetRequest = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isLoading) return;
    const parsed = resetRequestSchema.safeParse({ email });
    if (!parsed.success) { setFormError(''); shouldFocusFirstInvalidField.current = true; setErrors(fieldErrors(parsed.error)); return; }
    setIsLoading(true);
    setErrors({});
    setFormError('');
    try {
      const { error } = await sendPasswordReset(parsed.data.email);
      if (error) setFormError(authErrorMessage(error, 'resetPassword'));
      else setView('reset-sent');
    } catch {
      setFormError(authErrorMessage(null, 'resetPassword'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className={`learning-auth learning-auth--${view}`}>
      <header className="learning-auth-topbar">
        <div className="learning-auth-topbar-actions">
          <Link to="/" className="auth-back-link">
            <ArrowBackRoundedIcon sx={{ fontSize: 18 }} aria-hidden="true" />
            <span>Back to home</span>
          </Link>
        </div>
      </header>
      <div className="learning-auth-card">
        <section className="learning-auth-form-panel" aria-labelledby="auth-title">
        <div className="learning-auth-form-heading">
          <h1 id="auth-title">
            {view === 'signin' && 'Log in'}
            {view === 'signup' && 'Create your account'}
            {view === 'forgot' && 'Reset your password'}
            {view === 'check-email' && 'Confirm your email'}
            {view === 'reset-sent' && 'Check your email'}
          </h1>
          <p className="learning-auth-description">
            {view === 'signin' && 'Log in to continue studying'}
            {view === 'signup' && 'Create your account and start your three-day trial.'}
            {view === 'forgot' && 'Reset your password'}
            {view === 'check-email' && 'One step left to finish creating your account.'}
            {view === 'reset-sent' && 'Password reset instructions'}
          </p>
        </div>

        {(view === 'signin' || view === 'signup') && <div className="learning-auth-switch" role="group" aria-label="Account access">
          <button type="button" aria-pressed={view === 'signin'} onClick={() => switchView('signin')} disabled={isLoading} className={`learning-auth-switch-button${view === 'signin' ? ' is-active' : ''}`}>Log in</button>
          <button type="button" aria-pressed={view === 'signup'} onClick={() => switchView('signup')} disabled={isLoading} className={`learning-auth-switch-button${view === 'signup' ? ' is-active' : ''}`}>Sign up</button>
        </div>}

        {formError && <p role="alert" className="learning-auth-form-error">{formError}</p>}

        {view === 'signin' && <form noValidate onSubmit={handleSignIn} className="learning-auth-signin-form">
          <TextField id="signin-email" label="Email" type="email" autoComplete="email" value={email} onChange={value => updateField('email', value, setEmail)} error={errors.email} disabled={isLoading} />
          <TextField id="signin-password" label="Password" type="password" autoComplete="current-password" value={password} onChange={value => updateField('password', value, setPassword)} error={errors.password} disabled={isLoading} />
          <div className="learning-auth-options-row">
            <label htmlFor="remember-me" className="learning-auth-remember">
              <input
                id="remember-me"
                type="checkbox"
                checked={rememberMe}
                onChange={event => setRememberMe(event.target.checked)}
                disabled={isLoading}
                className="learning-auth-checkbox"
              />
              Remember me
            </label>
            <button type="button" onClick={() => switchView('forgot')} className="learning-auth-text-button">Forgot password?</button>
          </div>
          <Button type="submit" className="learning-auth-primary w-full" isLoading={isLoading}>Log in</Button>
          <div className="learning-auth-divider" aria-hidden="true"><span>or</span></div>
          <button type="button" className="learning-auth-google" onClick={handleGoogleSignIn} disabled={isLoading}>
            <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
              <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.7h11a9.4 9.4 0 0 1-4.1 6.2v5h6.6c3.9-3.6 6.1-8.8 6.1-14.8Z" />
              <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.6-5c-1.8 1.2-4.1 1.9-6.9 1.9-5.3 0-9.8-3.6-11.4-8.5H5.8v5.2A20 20 0 0 0 24 44Z" />
              <path fill="#FBBC05" d="M12.6 27.6a12 12 0 0 1 0-7.2v-5.2H5.8a20 20 0 0 0 0 17.6l6.8-5.2Z" />
              <path fill="#EA4335" d="M24 12c3 0 5.7 1 7.8 3.1l5.8-5.8A19.4 19.4 0 0 0 24 4 20 20 0 0 0 5.8 15.2l6.8 5.2C14.2 15.6 18.7 12 24 12Z" />
            </svg>
            Continue with Google
          </button>
        </form>}

        {view === 'signup' && <form noValidate onSubmit={handleSignUp} className="learning-auth-signup-form">
          <div className="learning-auth-fields learning-auth-fields--signup">
          <TextField id="signup-name" label="Full name" autoComplete="name" value={fullName} onChange={value => updateField('fullName', value, setFullName)} error={errors.fullName} disabled={isLoading} />
          <TextField id="signup-email" label="Email" type="email" autoComplete="email" value={email} onChange={value => updateField('email', value, setEmail)} error={errors.email} disabled={isLoading} />
          <TextField id="signup-password" label="Password" type="password" autoComplete="new-password" value={password} onChange={value => updateField('password', value, setPassword)} error={errors.password} hint="Use at least 8 characters." disabled={isLoading} />
          <TextField id="signup-confirm-password" label="Confirm password" type="password" autoComplete="new-password" value={confirmPassword} onChange={value => updateField('confirmPassword', value, setConfirmPassword)} error={errors.confirmPassword} disabled={isLoading} />
          </div>
          <div>
            <label htmlFor="signup-category" className="learning-auth-label">Category</label>
            <select id="signup-category" name="category" value={category} onChange={event => updateField('category', event.target.value, setCategory)} disabled={isLoading} required aria-invalid={Boolean(errors.category)} aria-describedby={errors.category ? 'category-error' : undefined} className="learning-auth-select">
              <option value="">Select your category</option>
              <option value="Junior_Secondary_School">Junior Secondary School</option>
              <option value="Senior_Secondary_School">Senior Secondary School</option>
              <option value="University">University</option>
            </select>
            {errors.category && <p id="category-error" className="learning-auth-field-error">{errors.category}</p>}
          </div>
          <Button type="submit" className="learning-auth-primary w-full" isLoading={isLoading}>Create account</Button>
        </form>}

        {view === 'forgot' && <form noValidate onSubmit={handleResetRequest} className="space-y-5">
          <p className="text-base text-slate-600">Enter your email and we will send you a password reset link.</p>
          <TextField id="reset-email" label="Email" type="email" autoComplete="email" value={email} onChange={value => updateField('email', value, setEmail)} error={errors.email} disabled={isLoading} />
          <Button type="submit" className="learning-auth-primary w-full" isLoading={isLoading}>Send reset link</Button>
          <button type="button" onClick={() => switchView('signin')} className="learning-auth-text-button learning-auth-text-button--center">Back to log in</button>
        </form>}

        {(view === 'check-email' || view === 'reset-sent') && <div className="space-y-5 text-center text-slate-600">
          <p>{view === 'check-email' ? 'Check for a confirmation link at' : 'If an account exists, a password reset link was sent to'} <strong className="break-all text-slate-900">{email}</strong>.</p>
          <p className="text-base">{view === 'check-email' ? 'Open the link to confirm your email. It will return you here and continue to your account.' : 'Open the link to choose a new password.'} Check your spam folder if it is not in your inbox.</p>
          {view === 'check-email' && confirmationStatus && <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-left text-[14px] text-emerald-800" role="status">{confirmationStatus}</p>}
          {view === 'check-email' && <Button type="button" onClick={handleResendConfirmation} isLoading={isResendingConfirmation} className="w-full">Resend confirmation link</Button>}
          <Button type="button" onClick={() => switchView('signin')} className="w-full">Back to log in</Button>
        </div>}
        </section>
        <StudentPhotoPanel />
      </div>
    </main>
  );
};

export default AuthPage;
