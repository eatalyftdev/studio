'use client';

/**
 * @fileOverview EataLyft — VoiceMessage
 *
 * WhatsApp-style audio player:
 *  - Play / Pause toggle
 *  - Scrubable progress bar
 *  - Live current time + total duration
 *  - Animated waveform bars while playing
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Play, Pause, Mic } from 'lucide-react';
import { cn } from '@/lib/utils';

interface VoiceMessageProps {
  url: string;
  isMine: boolean;
  durationHint?: number; // seconds, optional pre-computed hint
}

function formatTime(sec: number): string {
  if (!isFinite(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

const BAR_COUNT = 24;

export function VoiceMessage({ url, isMine, durationHint }: VoiceMessageProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(durationHint ?? 0);
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const rafRef = useRef<number | null>(null);

  // Animated waveform — randomized but stable per component
  const bars = useRef(
    Array.from({ length: BAR_COUNT }, () => 0.15 + Math.random() * 0.85)
  ).current;

  const tick = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    setCurrentTime(audio.currentTime);
    if (!audio.paused) rafRef.current = requestAnimationFrame(tick);
  }, []);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audioRef.current = audio;

    audio.onloadedmetadata = () => {
      if (isFinite(audio.duration)) setDuration(audio.duration);
    };
    audio.onended = () => {
      setIsPlaying(false);
      setCurrentTime(0);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
    audio.onerror = () => setHasError(true);
    audio.src = url;

    return () => {
      audio.pause();
      audio.src = '';
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [url]);

  const toggle = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || hasError) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    } else {
      setIsLoading(true);
      try {
        await audio.play();
        setIsPlaying(true);
        rafRef.current = requestAnimationFrame(tick);
      } catch {
        setHasError(true);
      } finally {
        setIsLoading(false);
      }
    }
  }, [isPlaying, hasError, tick]);

  const seek = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * duration;
    setCurrentTime(audio.currentTime);
  }, [duration]);

  const progress = duration > 0 ? currentTime / duration : 0;

  return (
    <div className={cn(
      'flex items-center gap-3 py-2 px-3 rounded-2xl min-w-[200px] max-w-[280px]',
      isMine ? 'bg-primary/90' : 'bg-secondary/70 border border-border/40'
    )}>
      {/* Play/Pause */}
      <button
        onClick={toggle}
        disabled={hasError || isLoading}
        className={cn(
          'shrink-0 size-9 rounded-full flex items-center justify-center transition-all',
          isMine ? 'bg-white/20 hover:bg-white/30 text-white' : 'bg-primary/10 hover:bg-primary/20 text-primary',
          (hasError || isLoading) && 'opacity-40'
        )}
      >
        {isLoading ? (
          <span className="size-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
        ) : isPlaying ? (
          <Pause size={16} />
        ) : (
          <Play size={16} className="ml-0.5" />
        )}
      </button>

      {/* Waveform + progress */}
      <div className="flex-1 flex flex-col gap-1.5">
        {/* Waveform bars */}
        <div
          className="flex items-center gap-[2px] h-7 cursor-pointer select-none"
          onClick={seek}
        >
          {bars.map((h, i) => {
            const filled = i / BAR_COUNT <= progress;
            const isActive = isPlaying && filled;
            return (
              <div
                key={i}
                className={cn(
                  'flex-1 rounded-full transition-all duration-75',
                  filled
                    ? (isMine ? 'bg-white' : 'bg-primary')
                    : (isMine ? 'bg-white/30' : 'bg-muted-foreground/30'),
                  isActive && 'animate-pulse'
                )}
                style={{ height: `${Math.round(h * 100)}%` }}
              />
            );
          })}
        </div>

        {/* Time row */}
        <div className={cn(
          'flex justify-between text-[9px] font-black uppercase tracking-widest',
          isMine ? 'text-white/70' : 'text-muted-foreground opacity-60'
        )}>
          <span>{hasError ? 'Error' : formatTime(currentTime)}</span>
          <div className="flex items-center gap-1">
            <Mic size={8} />
            <span>{formatTime(duration)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
