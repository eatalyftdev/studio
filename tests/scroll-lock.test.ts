import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import {
  acquireScrollLock,
  isScrollLocked,
  releaseAllScrollLocks,
  releaseScrollLock,
} from '../src/lib/scroll-lock';

interface Stub {
  doc: Document;
  win: Window;
  body: HTMLElement;
  removedStyles: string[];
  scrolls: Array<[number, number]>;
}

/** Minimal Document/Window stubs — enough for the lock/unlock paths only. */
function makeStub(scrollY = 0): Stub {
  const removedStyles: string[] = [];
  const scrolls: Array<[number, number]> = [];

  const body = {
    style: { overflow: '', position: '', top: '', width: '' },
    removeAttribute() {},
  } as unknown as HTMLElement;

  const documentElement = {
    classList: { remove() {} },
  } as unknown as HTMLElement;

  const doc = {
    body,
    documentElement,
    querySelectorAll: (_selector: string) => [
      {
        remove() {
          removedStyles.push('radix');
        },
      },
    ],
  } as unknown as Document;

  const win = {
    scrollY,
    scrollTo(x: number, y: number) {
      scrolls.push([x, y]);
      (win as { scrollY: number }).scrollY = y;
    },
  } as unknown as Window;

  return { doc, win, body, removedStyles, scrolls };
}

/**
 * The lock registry is module-level state, so a test that leaves a lock held
 * would poison the next one (the snapshot is captured once, on the first
 * acquire, and would be restored against a different stub body). Reset with a
 * null document: that clears the owner set and snapshot without touching any
 * stub.
 */
beforeEach(() => {
  releaseAllScrollLocks(null, null);
});

test('acquiring a lock pins the body so the page cannot scroll', () => {
  const { doc, win, body } = makeStub(120);

  acquireScrollLock('nav-drawer', doc, win);

  assert.equal(isScrollLocked(), true);
  assert.equal(body.style.overflow, 'hidden');
  assert.equal(body.style.position, 'fixed');
  assert.equal(body.style.top, '-120px');
  assert.equal(body.style.width, '100%');
});

test('releasing restores the exact pre-lock body state and scroll offset', () => {
  const { doc, win, body, scrolls } = makeStub(300);
  body.style.overflow = 'auto';

  acquireScrollLock('nav-drawer', doc, win);
  releaseScrollLock('nav-drawer', doc, win);

  assert.equal(isScrollLocked(), false);
  assert.equal(body.style.overflow, 'auto');
  assert.equal(body.style.position, '');
  assert.equal(body.style.top, '');
  assert.equal(body.style.width, '');
  assert.deepEqual(scrolls, [[0, 300]]);
});

test('re-acquiring with the same key does not clobber the snapshot', () => {
  const { doc, win, body } = makeStub(50);
  body.style.overflow = 'scroll';

  acquireScrollLock('nav-drawer', doc, win);
  acquireScrollLock('nav-drawer', doc, win);
  releaseScrollLock('nav-drawer', doc, win);

  assert.equal(body.style.overflow, 'scroll', 'original value must survive');
});

test('REGRESSION: an unhandled error releases a lock whose cleanup never ran', () => {
  // This is the production failure: the component holding the lock is torn
  // down by React without running its effect cleanup, so the only remaining
  // escape hatch is the global handler. Before the registry existed the
  // snapshot lived in the dead closure and the body stayed `position: fixed`
  // — the page could not be scrolled or clicked.
  const { doc, win, body } = makeStub(80);

  acquireScrollLock('nav-drawer', doc, win);
  assert.equal(body.style.position, 'fixed');

  // Simulate the global unhandledrejection handler firing.
  releaseAllScrollLocks(doc, win);

  assert.equal(body.style.position, '');
  assert.equal(body.style.overflow, '');
  assert.equal(isScrollLocked(), false);
});

test('releaseAll clears every owner, not just the first', () => {
  const { doc, win, body } = makeStub();

  acquireScrollLock('nav-drawer', doc, win);
  acquireScrollLock('dialog', doc, win);
  assert.equal(body.style.position, 'fixed');

  releaseAllScrollLocks(doc, win);

  assert.equal(body.style.position, '');
  assert.equal(isScrollLocked(), false);
});

test('releaseAll strips the Radix scroll-lock stylesheet', () => {
  const { doc, win, removedStyles } = makeStub();

  acquireScrollLock('dialog', doc, win);
  releaseAllScrollLocks(doc, win);

  assert.deepEqual(removedStyles, ['radix']);
});

test('releaseAll is safe to call when nothing is locked', () => {
  const { doc, win, body } = makeStub();

  assert.doesNotThrow(() => releaseAllScrollLocks(doc, win));
  assert.doesNotThrow(() => releaseAllScrollLocks(doc, win));
  assert.equal(body.style.overflow, '');
});

test('releasing a key that never locked is a no-op', () => {
  const { doc, win, body } = makeStub();

  acquireScrollLock('nav-drawer', doc, win);
  releaseScrollLock('never-locked', doc, win);

  assert.equal(isScrollLocked(), true, 'unrelated release must not unlock');
  releaseScrollLock('nav-drawer', doc, win);
  assert.equal(isScrollLocked(), false);
});

test('acquiring without a document does not throw (SSR safety)', () => {
  assert.doesNotThrow(() => acquireScrollLock('x', null, null));
  assert.doesNotThrow(() => releaseScrollLock('x', null, null));
  assert.doesNotThrow(() => releaseAllScrollLocks(null, null));
});