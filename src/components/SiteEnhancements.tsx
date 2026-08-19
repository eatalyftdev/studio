'use client';

import * as React from 'react';
import { ArrowUp } from 'lucide-react';


export default function SiteEnhancements() {
  const [progress, setProgress] = React.useState(0);
  const [showTop, setShowTop] = React.useState(false);

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const utm: Record<string, string> = {};
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].forEach((key) => {
      const value = params.get(key);
      if (value) utm[key] = value;
    });
    if (Object.keys(utm).length) window.localStorage.setItem('eatalyft-utm', JSON.stringify(utm));

    const onPasswordClick = (event: Event) => {
      const target = (event.target as HTMLElement).closest<HTMLElement>('[data-password-toggle]');
      if (!target) return;
      const selector = target.dataset.passwordToggle;
      const input = selector ? document.querySelector<HTMLInputElement>(selector) : target.parentElement?.querySelector<HTMLInputElement>('input[type="password"], input[type="text"]');
      if (!input) return;
      input.type = input.type === 'password' ? 'text' : 'password';
      target.setAttribute('aria-pressed', String(input.type === 'text'));
    };
    const onFormSubmit = (event: Event) => {
      const form = event.target as HTMLFormElement;
      if (!(form instanceof HTMLFormElement) || form.dataset.enhancedForm !== 'true') return;
      form.dataset.formStatus = 'loading';
      form.querySelectorAll<HTMLButtonElement>('button[type="submit"]').forEach((button) => { button.disabled = true; button.dataset.loading = 'true'; });
      window.setTimeout(() => form.querySelectorAll<HTMLButtonElement>('button[type="submit"]').forEach((button) => { button.disabled = false; delete button.dataset.loading; }), 1200);
    };
    document.addEventListener('click', onPasswordClick);
    document.addEventListener('submit', onFormSubmit);

    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0);
      setShowTop(window.scrollY > 500);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => {
      document.removeEventListener('click', onPasswordClick);
      document.removeEventListener('submit', onFormSubmit);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);


  return (
    <>
      <a className="skip-to-content" href="#main-content">Skip to content</a>
      <div className="scroll-progress" style={{ width: `${progress}%` }} aria-hidden="true" />
      {showTop && <button type="button" className="back-to-top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Back to top"><ArrowUp size={19} /></button>}
    </>
  );
}
