/**
 * mobile/shared/signup.ts — OTP signup state (Phase 5).
 * Tokens live in memory only (never URLs, never disk). Steps advance
 * exclusively via server-issued single-use tokens.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

const LS_DEVICE = 'eatalyft.device';

export async function deviceId(): Promise<string> {
  try {
    let id = await AsyncStorage.getItem(LS_DEVICE);
    if (!id) {
      id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      await AsyncStorage.setItem(LS_DEVICE, id);
    }
    return id;
  } catch {
    return '';
  }
}

interface SignupState {
  phone: string;
  country: string;
  masked: string;
  cooldownSec: number;
  signupToken: string | null;
  setPhoneStep: (phone: string, country: string, masked: string, cooldownSec: number) => void;
  setToken: (token: string) => void;
  reset: () => void;
}

export const useSignupStore = create<SignupState>((set) => ({
  phone: '',
  country: 'CM',
  masked: '',
  cooldownSec: 0,
  signupToken: null,
  setPhoneStep: (phone, country, masked, cooldownSec) => set({ phone, country, masked, cooldownSec }),
  setToken: (signupToken) => set({ signupToken }),
  reset: () => set({ phone: '', country: 'CM', masked: '', cooldownSec: 0, signupToken: null }),
}));
