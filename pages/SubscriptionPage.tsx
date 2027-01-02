import React from 'react';
import { Link } from '@tanstack/react-router';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ExamLogo, { examOptions } from '@/components/ExamLogo';
import { useAuth } from '@/contexts/AuthContext';
import { BillingAccess, EXAM_LABELS, EXAMS, getBillingAccess, PLAN_FEATURES, PLAN_OPTIONS } from '@/services/billingService';

type Period = 'monthly' | 'yearly';
type Membership = BillingAccess;

const yearlyDiscount = (plan: (typeof PLAN_OPTIONS)[number]) => {
  const standardYearlyPrice = plan.monthly * 12;
  const saved = Math.max(0, standardYearlyPrice - plan.yearly);
  return { saved };
};

const money = (amount: number) => `₦${amount.toLocaleString('en-NG')}`;

async function paymentResponse(response: Response) {
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Payment service is temporarily unavailable. Please try again later.');
  }
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Could not check your payment. Please try again.');
  return result;
}

const SubscriptionPage: React.FC = () => {
  const { user, session, loading } = useAuth();
  const [period, setPeriod] = React.useState<Period>('monthly');
  const [membership, setMembership] = React.useState<Membership | null>(null);
  const [accessStatus, setAccessStatus] = React.useState<'loading' | 'ready' | 'error' | 'payment-pending' | 'auth-required'>('loading');
  const [accessAttempt, setAccessAttempt] = React.useState(0);
  const [message, setMessage] = React.useState('');
  const reference = new URLSearchParams(window.location.search).get('payment_ref');

  const renderPlanCard = (plan: (typeof PLAN_OPTIONS)[number]) => {
    const isBundle = plan.exams.length > 1;
    const coveredExams = plan.exams
      .map(id => ({ id, expiresAt: membership?.activeExams?.[id] }))
      .filter(item => item.expiresAt && new Date(item.expiresAt).getTime() > Date.now());
    const isActive = coveredExams.length === plan.exams.length;
    const expiresAt = isActive ? coveredExams.map(item => item.expiresAt!).sort()[0] : null;
    const features = [
      `${plan.exams.map(id => EXAM_LABELS[id]).join(' + ')} past questions`,
      'AI-generated quizzes and PDF upload quizzes',
      'AI Tutor, study recommendations and quiz analytics',
    ];
    const logos = plan.exams.map(id => examOptions.find(item => item.id === id)).filter(Boolean);
    return <article key={plan.id} className={`subscription-plan-card ${isActive ? 'subscription-plan-card--active' : isBundle ? 'subscription-plan-card--bundle' : ''}`}>
      <header className="subscription-plan-card__header">
        <div className="subscription-plan-card__identity">
          <div className="subscription-plan-card__logos">
            {logos.map(logo => logo && <ExamLogo key={logo.id} exam={logo} className="exam-logo--compact" />)}
          </div>
          <div className="subscription-plan-card__title-wrap">
            <h2>{plan.name}</h2>
            <p>{isActive ? `Active until ${new Date(expiresAt!).toLocaleDateString('en-NG')}` : isBundle ? 'Bundle · access to both exams' : 'Individual exam access'}</p>
          </div>
        </div>
        {isActive
          ? <span className="subscription-plan-active-badge">Already active</span>
          : isBundle && <span className="subscription-plan-savings-badge">Save 30% vs separate plans</span>}
      </header>

      {coveredExams.length > 0 && !isActive && <p className="subscription-plan-covered-note">Already active: {coveredExams.map(item => `${EXAM_LABELS[item.id]} until ${new Date(item.expiresAt!).toLocaleDateString('en-NG')}`).join(' · ')}. The bundle also includes your remaining exam.</p>}

      <p className="subscription-plan-card__price">{money(plan[period])}<span>/{period === 'monthly' ? 'month' : 'year'}</span></p>
      {period === 'yearly' && <p className="subscription-plan-card__saving">Save {money(yearlyDiscount(plan).saved)} over monthly billing · no automatic renewal</p>}

      <ul className="subscription-plan-card__features">
        {features.map(feature => <li key={feature}><CheckCircleIcon aria-hidden="true" fontSize="small" /><span>{feature}</span></li>)}
      </ul>

      {accessStatus === 'loading'
        ? <button type="button" disabled aria-busy="true" className="subscription-plan-cta subscription-plan-cta--loading">Checking active access…</button>
        : accessStatus === 'error'
          ? <button type="button" onClick={() => setAccessAttempt(value => value + 1)} className="subscription-plan-cta subscription-plan-cta--retry">Retry access check</button>
          : accessStatus === 'payment-pending'
            ? <button type="button" disabled className="subscription-plan-cta subscription-plan-cta--loading">Payment confirmation pending</button>
            : accessStatus === 'auth-required'
              ? <Link to="/auth" search={{ redirect: `/subscription?payment_ref=${encodeURIComponent(reference ?? '')}` }} className="subscription-plan-cta">Log in to confirm payment</Link>
              : <Link to="/payment" search={{ plan: plan.id, period }} className={`subscription-plan-cta ${isActive ? 'subscription-plan-cta--extend' : ''}`}>
                  {isActive ? `Extend · ${money(plan[period])}/${period === 'monthly' ? 'month' : 'year'}` : coveredExams.length ? `Add bundle · ${money(plan[period])}/${period === 'monthly' ? 'month' : 'year'}` : `Choose ${plan.name}`}
                </Link>}
    </article>;
  };

  React.useEffect(() => {
    if (loading) return;
    if (!user) {
      setAccessStatus(reference ? 'auth-required' : 'ready');
      if (reference) setMessage('Log in to confirm this payment and refresh your exam access.');
      return;
    }
    let active = true;
    setAccessStatus('loading');
    setMessage('');
    if (reference && session?.access_token) {
      fetch(`/api/payments/status?reference=${encodeURIComponent(reference)}`, { headers: { Authorization: `Bearer ${session.access_token}` } })
        .then(paymentResponse)
        .then(result => {
          if (!active) return;
          if (result.membership) setMembership({ ...result.membership, hasPaidAccess: result.membership.paidActive });
          setAccessStatus(result.status === 'pending' ? 'payment-pending' : 'ready');
          setMessage(result.status === 'paid'
            ? 'Payment confirmed. Your exam access is ready.'
            : result.status === 'pending'
              ? 'Your payment is still being confirmed. Check again shortly.'
              : 'Payment was not completed. You can try again.');
        })
        .catch(() => {
          if (!active) return;
          setAccessStatus('error');
          setMessage('We could not check your payment yet. Please try again.');
        });
    } else if (reference) {
      setAccessStatus('error');
      setMessage('Your session is not ready to check this payment. Please log in again and retry.');
    } else {
      getBillingAccess(user.id, user.created_at)
        .then(result => {
          if (!active) return;
          setMembership(result);
          setAccessStatus('ready');
        })
        .catch(() => {
          if (!active) return;
          setMembership(null);
          setAccessStatus('error');
          setMessage('We could not load your exam access. Retry the check to continue safely.');
        });
    }
    return () => { active = false; };
  }, [loading, session?.access_token, user?.id, user?.created_at, reference, accessAttempt]);

  return (
    <main className="ui-page study-main subscription-page w-full px-4 py-8 sm:px-7 md:px-8 md:py-10">
      <div className="mx-auto max-w-[1080px]">
        <header className="mb-5 max-w-2xl">
          <h1 className="mb-2 text-[34px] font-semibold leading-tight tracking-[-.035em] text-[#172947] sm:text-[42px]">Choose your exam access</h1>
          <p className="text-[15px] leading-6 text-slate-600">Compare monthly and yearly access for the exams you’re preparing for.</p>
        </header>

        {membership?.trialActive && membership.trialEndsAt && <p className="mb-5 rounded-xl border border-[#D9E5F2] bg-[#F4F8FD] p-4 text-[15px] leading-6 text-[#405775]">Your three-day trial ends {new Date(membership.trialEndsAt).toLocaleString('en-NG')}. It includes past questions for every exam, AI-generated quizzes, and PDF quizzes. AI Tutor requires an active paid exam plan.</p>}
        {membership?.paidActive && <section className="mb-5 rounded-xl border border-[#D6E9DC] bg-[#F0F7F2] p-4 text-[15px] text-[#285D48]">
          <h2 className="font-semibold">Your active exam access</h2>
          <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5">
            {Object.entries(membership.activeExams || {}).map(([id, expiry]) => {
              const exam = EXAMS.find(item => item.id === id);
              return exam && expiry && <li key={id}>{exam.name} · until {new Date(expiry).toLocaleDateString('en-NG')}</li>;
            })}
          </ul>
        </section>}
        {membership && !membership.active && <p className="mb-5 rounded-xl border border-[#E2EAF5] bg-[#F4F7FC] p-4 text-[15px] text-[#405775]">{membership.trialEligible ? 'Your trial has ended.' : 'Choose an exam plan to unlock past questions.'} Select an exam below to continue.</p>}
        {message && <p role={accessStatus === 'error' ? 'alert' : 'status'} className="mb-5 rounded-xl border border-[#D9E5F2] bg-[#F4F8FD] p-4 text-[15px] text-[#405775]">{message}</p>}
        {reference && user && accessStatus !== 'loading' && <button type="button" onClick={() => setAccessAttempt(value => value + 1)} className="mb-5 text-[14px] font-semibold text-[#2E69BF] underline">Check payment again</button>}
        {reference && !user && accessStatus === 'auth-required' && <Link to="/auth" search={{ redirect: `/subscription?payment_ref=${encodeURIComponent(reference)}` }} className="mb-5 inline-block text-[14px] font-semibold text-[#2E69BF] underline">Log in to confirm payment</Link>}

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[15px] font-semibold text-[#172947]">Select access period</p>
          <div className="inline-flex rounded-xl border border-[#E2EAF5] bg-white p-1" role="group" aria-label="Access period">
            {(['monthly', 'yearly'] as const).map(option => <button key={option} type="button" aria-pressed={period === option} onClick={() => setPeriod(option)} className={`min-h-10 rounded-lg px-4 text-[14px] font-bold transition ${period === option ? 'bg-[#2E69BF] text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{option === 'monthly' ? 'Monthly' : 'Yearly'}</button>)}
          </div>
        </div>

        <section className="subscription-plans-grid" aria-label="Exam plans">
          {PLAN_OPTIONS.map(renderPlanCard)}
        </section>

        <p className="mt-5 text-[14px] leading-5 text-slate-500">A three-day Starter trial includes past questions for every exam, AI-generated quizzes, and PDF quizzes. AI Tutor requires an active paid exam plan. Each plan includes every feature listed on its card. Payments renew manually.</p>
        {!user && <p className="mt-3 text-[14px] text-slate-600"><Link to="/auth" className="font-semibold text-[#2E69BF] underline">Sign in</Link> or create an account to complete checkout.</p>}
      </div>
    </main>
  );
};

export default SubscriptionPage;
