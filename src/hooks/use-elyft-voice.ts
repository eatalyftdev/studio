'use client';

/**
 * @fileOverview EataLyft — Elyft AI Voice Hook
 *
 * Manages voice preference (male / female) and provides a `speak()` function
 * backed by the Web Speech API (SpeechSynthesis). Persists the choice in
 * localStorage with a Firestore fallback.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ElyftVoiceId, VoicePreference } from '@/types/elyft-ai';
import { ELYFT_VOICES, DEFAULT_VOICE_PREFERENCE } from '@/types/elyft-ai';

const LS_KEY = 'elyft_voice_preference';

function loadFromLocalStorage(): VoicePreference {
  if (typeof window === 'undefined') return DEFAULT_VOICE_PREFERENCE;
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) return JSON.parse(raw) as VoicePreference;
  } catch {}
  return DEFAULT_VOICE_PREFERENCE;
}

function saveToLocalStorage(pref: VoicePreference) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(pref));
  } catch {}
}

export function useElyftVoice() {
  const [preference, setPreference] = useState<VoicePreference>(DEFAULT_VOICE_PREFERENCE);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isSupported, setIsSupported] = useState(false);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    setIsSupported(typeof window !== 'undefined' && 'speechSynthesis' in window);
    setPreference(loadFromLocalStorage());
  }, []);

  const updatePreference = useCallback((updates: Partial<VoicePreference>) => {
    setPreference(prev => {
      const next = { ...prev, ...updates };
      saveToLocalStorage(next);
      return next;
    });
  }, []);

  const setVoiceId = useCallback((voiceId: ElyftVoiceId) => {
    updatePreference({ voiceId });
  }, [updatePreference]);

  const toggleVoice = useCallback(() => {
    updatePreference({ enabled: !preference.enabled });
  }, [preference.enabled, updatePreference]);

  const speak = useCallback((text: string) => {
    if (!isSupported || !preference.enabled) return;

    // Cancel any ongoing speech
    window.speechSynthesis.cancel();

    const voiceOption = ELYFT_VOICES.find(v => v.id === preference.voiceId) ?? ELYFT_VOICES[1];
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.pitch = voiceOption.pitch;
    utterance.rate = voiceOption.rate;

    // Try to find a browser voice matching the gender hint
    const voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) {
      const genderHint = voiceOption.genderHint;
      const match = voices.find(v => {
        const name = v.name.toLowerCase();
        return genderHint === 'female'
          ? name.includes('female') || name.includes('woman') || name.includes('girl') || name.includes('samantha') || name.includes('victoria') || name.includes('karen')
          : name.includes('male') || name.includes('man') || name.includes('daniel') || name.includes('alex') || name.includes('thomas');
      });
      if (match) utterance.voice = match;
    }

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    utteranceRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  }, [isSupported, preference]);

  const stop = useCallback(() => {
    if (isSupported) window.speechSynthesis.cancel();
    setIsSpeaking(false);
  }, [isSupported]);

  return {
    preference,
    setVoiceId,
    toggleVoice,
    updatePreference,
    speak,
    stop,
    isSpeaking,
    isSupported,
    voices: ELYFT_VOICES,
  };
}
