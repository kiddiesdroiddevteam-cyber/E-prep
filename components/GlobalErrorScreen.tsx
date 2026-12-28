import React from 'react';
import BrandLogo from './BrandLogo';

type GlobalErrorScreenProps = {
  title: string;
  message: string;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
  secondaryActionLabel?: string;
  secondaryActionHref?: string;
};

const GlobalErrorScreen: React.FC<GlobalErrorScreenProps> = ({
  title,
  message,
  primaryActionLabel,
  onPrimaryAction,
  secondaryActionLabel,
  secondaryActionHref,
}) => (
  <main className="ui-page flex min-h-screen items-center justify-center px-4 py-10">
    <section className="ui-panel w-full max-w-xl p-6 sm:p-9" role="alert" aria-labelledby="global-error-title">
      <BrandLogo className="mb-8" />
      <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF4DF] text-[#785214]" aria-hidden="true">
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3.5 2.9 19.2a1.5 1.5 0 0 0 1.3 2.3h15.6a1.5 1.5 0 0 0 1.3-2.3L12 3.5Z" />
          <path d="M12 9v5m0 3h.01" />
        </svg>
      </div>
      <h1 id="global-error-title" className="text-[26px] leading-tight sm:text-[30px]">{title}</h1>
      <p className="mt-3 max-w-prose text-[16px] leading-7 text-[#60718B]">{message}</p>
      {(primaryActionLabel && onPrimaryAction) || (secondaryActionLabel && secondaryActionHref) ? (
        <div className="mt-7 flex flex-wrap items-center gap-3">
          {primaryActionLabel && onPrimaryAction && (
            <button type="button" onClick={onPrimaryAction} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#2E69BF] px-5 text-[15px] font-bold text-white transition hover:bg-[#1E4E90]">
              {primaryActionLabel}
            </button>
          )}
          {secondaryActionLabel && secondaryActionHref && (
            <a href={secondaryActionHref} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#D9E4F1] px-5 text-[15px] font-semibold text-[#172947] transition hover:bg-[#F4F7FC]">
              {secondaryActionLabel}
            </a>
          )}
        </div>
      ) : null}
    </section>
  </main>
);

export default GlobalErrorScreen;
