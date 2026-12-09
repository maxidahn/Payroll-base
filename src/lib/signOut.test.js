import { expect, test } from 'bun:test';
import { finishSignOut } from './signOut.ts';

test('clears local session when remote logout returns an error', async () => {
  let cleared = false;
  await finishSignOut(async () => ({ error: { status: 503 } }), async () => { cleared = true; });
  expect(cleared).toBe(true);
});

test('clears local session when a revoked session throws', async () => {
  let cleared = false;
  await finishSignOut(async () => { throw new Error('Session not found'); }, async () => { cleared = true; });
  expect(cleared).toBe(true);
});

test('does not wait indefinitely for the server', async () => {
  let cleared = false;
  await finishSignOut(() => new Promise(() => {}), async () => { cleared = true; }, 10);
  expect(cleared).toBe(true);
});