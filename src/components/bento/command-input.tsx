'use client';

import { memo, useEffect, useState } from 'react';
import { Search, Sparkles } from 'lucide-react';
import { SEARCH_PROMPTS } from './bento-data';

/**
 * The Command Input — a dispatch search bar that types out realistic prompts,
 * then shows a shimmering "processing" state, then moves on. Isolated + memoized.
 */
function CommandInputCard() {
  const [promptIdx, setPromptIdx] = useState(0);
  const [chars, setChars] = useState(0);
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    const full = SEARCH_PROMPTS[promptIdx];
    if (processing) return;

    if (chars < full.length) {
      const t = setTimeout(() => setChars((c) => c + 1), 55);
      return () => clearTimeout(t);
    }

    const t = setTimeout(() => {
      setProcessing(true);
      setTimeout(() => {
        setPromptIdx((i) => (i + 1) % SEARCH_PROMPTS.length);
        setChars(0);
        setProcessing(false);
      }, 1300);
    }, 700);
    return () => clearTimeout(t);
  }, [chars, promptIdx, processing]);

  const shown = processing ? SEARCH_PROMPTS[promptIdx] : SEARCH_PROMPTS[promptIdx].slice(0, chars);

  return (
    <div className="b-card flex h-full flex-col p-8">
      <div>
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--b-faint)]">
          Command input
        </p>
        <h3 className="mt-2 text-lg font-semibold tracking-tight">Dispatch search</h3>
      </div>

      <div className="mt-7 flex-1">
        <div className="flex items-center gap-3 rounded-2xl border border-[var(--b-line)] bg-[#f8fafc] px-4 py-4">
          <Search size={17} strokeWidth={1.75} className="shrink-0 text-[var(--b-faint)]" />
          <p className="truncate font-mono text-sm text-[var(--b-ink)]">
            {shown}
            {!processing && <span className="b-caret" />}
          </p>
        </div>

        <div className="mt-6 min-h-12">
          {processing ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Sparkles size={14} strokeWidth={1.75} className="text-[var(--b-accent)]" />
                <span className="font-mono text-[11px] uppercase tracking-widest text-[var(--b-muted)]">
                  Processing query…
                </span>
              </div>
              <div className="b-shimmer-bar" />
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-[var(--b-accent-soft)] px-3 py-1 font-mono text-[10px] uppercase tracking-widest text-[var(--b-accent)]">
                ready
              </span>
              <span className="font-mono text-[11px] text-[var(--b-faint)]">
                {String(promptIdx + 1).padStart(2, '0')} / {String(SEARCH_PROMPTS.length).padStart(2, '0')}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default memo(CommandInputCard);
