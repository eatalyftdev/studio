import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import {
  readFeedbackPreference,
  readThemePreference,
  writeFeedbackPreference,
  writeThemePreference,
} from '../src/lib/user-preferences';

type MemoryStorage = Storage & { store: Map<string, string> };

function createStorage(): MemoryStorage {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
    clear: () => { store.clear(); },
    key: (index) => Array.from(store.keys())[index] ?? null,
    get length() { return store.size; },
  } as MemoryStorage;
}

const storage = createStorage();
(globalThis as any).window = { localStorage: storage };

afterEach(() => storage.clear());

test('theme preference defaults to light and persists dark mode', () => {
  assert.equal(readThemePreference(), 'light');
  writeThemePreference('dark');
  assert.equal(storage.getItem('theme'), 'dark');
  assert.equal(readThemePreference(), 'dark');
});

test('theme preference rejects unsupported values and respects fallback', () => {
  storage.setItem('theme', 'system');
  assert.equal(readThemePreference(), 'light');
  assert.equal(readThemePreference('dark'), 'dark');
});

test('sound and vibration preferences default to enabled', () => {
  assert.equal(readFeedbackPreference('sound'), true);
  assert.equal(readFeedbackPreference('vibration'), true);
});

test('sound and vibration preferences persist independently', () => {
  writeFeedbackPreference('sound', false);
  writeFeedbackPreference('vibration', true);
  assert.equal(storage.getItem('eatalyft_alert_sound'), 'off');
  assert.equal(storage.getItem('eatalyft_alert_vibration'), 'on');
  assert.equal(readFeedbackPreference('sound'), false);
  assert.equal(readFeedbackPreference('vibration'), true);
});

