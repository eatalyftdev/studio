'use client';

/**
 * @fileOverview EataLyft — useVoiceRecorder
 *
 * Handles microphone capture, 60-second hard limit, S3 presigned upload,
 * and returns the public URL for the voice message.
 *
 * States: idle → recording → uploading → done | error
 */

import { useState, useRef, useCallback, useEffect } from 'react';

export type RecorderState = 'idle' | 'recording' | 'uploading' | 'done' | 'error';

interface UseVoiceRecorderOptions {
  maxDurationMs?: number;
  getIdToken: () => Promise<string | undefined>;
}

interface UseVoiceRecorderResult {
  state: RecorderState;
  durationMs: number;
  voiceUrl: string | null;
  error: string | null;
  startRecording: () => Promise<void>;
  stopAndUpload: () => Promise<string | null>;
  cancelRecording: () => void;
  reset: () => void;
}

export function useVoiceRecorder({
  maxDurationMs = 60_000,
  getIdToken,
}: UseVoiceRecorderOptions): UseVoiceRecorderResult {
  const [state, setState] = useState<RecorderState>('idle');
  const [durationMs, setDurationMs] = useState(0);
  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef<number>(0);
  const autoStopRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cleanup = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (autoStopRef.current) clearTimeout(autoStopRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
    chunksRef.current = [];
    timerRef.current = null;
    autoStopRef.current = null;
  }, []);

  useEffect(() => () => cleanup(), [cleanup]);

  const startRecording = useCallback(async () => {
    if (state === 'recording') return;
    setError(null);
    setVoiceUrl(null);
    setDurationMs(0);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // Prefer webm/opus; fallback to whatever the browser supports
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/ogg')
        ? 'audio/ogg'
        : '';

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.start(250); // collect chunks every 250ms
      startTimeRef.current = Date.now();
      setState('recording');

      // Tick timer every 100ms for smooth progress
      timerRef.current = setInterval(() => {
        setDurationMs(Date.now() - startTimeRef.current);
      }, 100);

      // Hard limit
      autoStopRef.current = setTimeout(() => {
        if (mediaRecorderRef.current?.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
      }, maxDurationMs);
    } catch (err: any) {
      setError(err?.message === 'Permission denied' ? 'Microphone access denied.' : 'Could not start recording.');
      setState('error');
      cleanup();
    }
  }, [state, maxDurationMs, cleanup]);

  const stopAndUpload = useCallback((): Promise<string | null> => {
    return new Promise((resolve) => {
      const recorder = mediaRecorderRef.current;
      if (!recorder || recorder.state === 'inactive') {
        resolve(null);
        return;
      }

      recorder.onstop = async () => {
        if (timerRef.current) clearInterval(timerRef.current);
        if (autoStopRef.current) clearTimeout(autoStopRef.current);
        if (streamRef.current) {
          streamRef.current.getTracks().forEach(t => t.stop());
          streamRef.current = null;
        }

        const mimeType = recorder.mimeType || 'audio/webm';
        const ext = mimeType.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        chunksRef.current = [];

        if (blob.size === 0) {
          setError('Recording is empty.');
          setState('error');
          resolve(null);
          return;
        }

        setState('uploading');
        try {
          const token = await getIdToken();
          if (!token) throw new Error('Not authenticated');

          const fileName = `voice_${Date.now()}.${ext}`;

          // 1. Get presigned URL
          const presignRes = await fetch('/api/s3/upload-url', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ fileName, fileType: mimeType, folder: 'chat' }),
          });

          if (!presignRes.ok) {
            const d = await presignRes.json().catch(() => ({}));
            throw new Error(d.message || 'Upload URL request failed');
          }

          const { signedUrl, publicUrl } = await presignRes.json();

          // 2. Upload directly to S3
          const uploadRes = await fetch(signedUrl, {
            method: 'PUT',
            headers: { 'Content-Type': mimeType },
            body: blob,
          });

          if (!uploadRes.ok) throw new Error('S3 upload failed');

          setVoiceUrl(publicUrl);
          setState('done');
          resolve(publicUrl);
        } catch (err: any) {
          setError(err.message || 'Upload failed. Try again.');
          setState('error');
          resolve(null);
        }
      };

      recorder.stop();
    });
  }, [getIdToken]);

  const cancelRecording = useCallback(() => {
    if (mediaRecorderRef.current?.state === 'recording') {
      mediaRecorderRef.current.onstop = null; // suppress upload
      mediaRecorderRef.current.stop();
    }
    cleanup();
    setState('idle');
    setDurationMs(0);
    setError(null);
  }, [cleanup]);

  const reset = useCallback(() => {
    cancelRecording();
    setVoiceUrl(null);
  }, [cancelRecording]);

  return { state, durationMs, voiceUrl, error, startRecording, stopAndUpload, cancelRecording, reset };
}
