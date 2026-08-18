'use client';

import * as React from 'react';
import { Moon, Sun, Search, ArrowUp, MessageCircle, X, Menu, Copy, Check } from 'lucide-react';

const SEARCHABLE_ROUTES = [
  { label: 'Home', href: '/' },
  { label: 'Rides', href: '/ride' },
  { label: 'Food delivery', href: '/food' },
  { label: 'Parcel delivery', href: '/parcel' },
  { label: 'Bus tickets', href: '/bus-tickets' },
  { label: 'Become a partner', href: '/partners' },
  { label: 'Help and support', href: '/support' },
];

function getInitialDarkMode() {
  if (typeof window === 'undefined') return false;
  const stored = window.localStorage.getItem('eatalyft-theme');
  return stored ? stored === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export default function SiteEnhancements() {
  const [dark, setDark] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [progress, setProgress] = React.useState(0);
  const [showTop, setShowTop] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    const initial = getInitialDarkMode();
    setDark(initial);
    document.documentElement.classList.toggle('dark', initial);

    const params = new URLSearchParams(window.location.search);
    const utm: Record<string, string> = {};
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].forEach((key) => {
      const value = params.get(key);
      if (value) utm[key] = value;
    });
    if (Object.keys(utm).length) window.localStorage.setItem('eatalyft-utm', JSON.stringify(utm));

    const onCopyClick = async (event: Event) => {
      const target = (event.target as HTMLElement).closest<HTMLElement>('[data-copy]');
      if (!target) return;
      const value = target.dataset.copy || '';
      if (value) {
        await navigator.clipboard?.writeText(value);
        target.setAttribute('data-copied', 'true');
        window.setTimeout(() => target.removeAttribute('data-copied'), 1600);
      }
    };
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
    document.addEventListener('click', onCopyClick);
    document.addEventListener('click', onPasswordClick);
    document.addEventListener('submit', onFormSubmit);

    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0);
      setShowTop(window.scrollY > 500);
    };
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
      }
      if (event.key === 'Escape') {
        setSearchOpen(false);
        setMenuOpen(false);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('keydown', onKey);
    onScroll();
    return () => {
      document.removeEventListener('click', onCopyClick);
      document.removeEventListener('click', onPasswordClick);
      document.removeEventListener('submit', onFormSubmit);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  React.useEffect(() => {
    document.body.classList.toggle('mobile-menu-open', menuOpen);
  }, [menuOpen]);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
    window.localStorage.setItem('eatalyft-theme', next ? 'dark' : 'light');
  };

  const copyPageUrl = async () => {
    await navigator.clipboard?.writeText(window.location.href);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const matches = SEARCHABLE_ROUTES.filter((route) => route.label.toLowerCase().includes(query.toLowerCase().trim()));

  return (
    <>
      <a className="skip-to-content" href="#main-content">Skip to content</a>
      <div className="scroll-progress" style={{ width: `${progress}%` }} aria-hidden="true" />
      <div className="site-enhancement-toolbar" aria-label="Site tools">
        <button type="button" className="site-tool-button" onClick={() => setSearchOpen(true)} aria-label="Search site" title="Search site (Ctrl/Cmd+K)"><Search size={18} /></button>
        <button type="button" className="site-tool-button" onClick={toggleTheme} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Light mode' : 'Dark mode'}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button>
        <button type="button" className="site-tool-button mobile-menu-trigger" onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen} aria-label={menuOpen ? 'Close menu' : 'Open menu'}>{menuOpen ? <X size={18} /> : <Menu size={18} />}</button>
      </div>

      {menuOpen && <nav className="global-mobile-menu" aria-label="Mobile navigation">
        {SEARCHABLE_ROUTES.map((route) => <a key={route.href} href={route.href} onClick={() => setMenuOpen(false)}>{route.label}</a>)}
      </nav>}

      {searchOpen && <div className="search-overlay" role="dialog" aria-modal="true" aria-label="Site search">
        <div className="search-panel">
          <div className="search-panel-header"><h2>Search EataLyft</h2><button type="button" onClick={() => setSearchOpen(false)} aria-label="Close search"><X size={20} /></button></div>
          <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search services, support, and partners…" aria-label="Search query" />
          <div className="search-results">{matches.map((route) => <a key={route.href} href={route.href} onClick={() => setSearchOpen(false)}>{route.label}<span>→</span></a>)}{!matches.length && <p>No matching pages found.</p>}</div>
        </div>
      </div>}

      <div className="site-utility-actions">
        <button type="button" onClick={copyPageUrl} aria-label="Copy page link" title="Copy page link">{copied ? <Check size={17} /> : <Copy size={17} />}</button>
        <button type="button" onClick={() => window.print()} aria-label="Print this page" title="Print this page">Print</button>
      </div>

      {showTop && <button type="button" className="back-to-top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Back to top"><ArrowUp size={19} /></button>}
      <a className="floating-contact" href="/support" aria-label="Contact EataLyft support"><MessageCircle size={21} /><span>Contact</span></a>
    </>
  );
}
