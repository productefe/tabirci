// Run: node --test src/lib/connection.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  launchView,
  profileStatus,
  settleProfile,
  TimeoutError,
  withTimeout,
} from './connection.ts';

const PROFILE = { onboarding_completed: true };

test('a profile that cannot be read is a failure, not an empty profile', () => {
  const state = settleProfile(null, 'a', null);
  assert.equal(profileStatus(state, 'a'), 'failed');
});

test('a failed refresh keeps the profile already on screen', () => {
  const ready = settleProfile(null, 'a', PROFILE);
  assert.equal(settleProfile(ready, 'a', null), ready);
});

test('another account never sees the previous profile', () => {
  const ready = settleProfile(null, 'a', PROFILE);
  assert.equal(profileStatus(ready, 'b'), 'loading');
  assert.equal(settleProfile(ready, 'b', null).status, 'failed');
});

test('a retry that succeeds replaces the failure', () => {
  const failed = settleProfile(null, 'a', null);
  assert.equal(settleProfile(failed, 'a', PROFILE).status, 'ready');
});

test('onboarding opens only for a profile that was read and is unfinished', () => {
  for (const auth of ['loading', 'ready', 'unreachable']) {
    for (const signedIn of [true, false]) {
      for (const profile of ['loading', 'ready', 'failed']) {
        for (const onboarded of [true, false]) {
          const view = launchView({ auth, signedIn, profile, onboarded });
          const expected = auth === 'ready' && signedIn && profile === 'ready' && !onboarded;
          assert.equal(view === 'onboarding', expected, JSON.stringify({ auth, signedIn, profile }));
        }
      }
    }
  }
});

test('no connection shows the retry page instead of sign-in or onboarding', () => {
  const base = { auth: 'ready', signedIn: true, profile: 'ready', onboarded: true };
  assert.equal(launchView(base), 'app');
  assert.equal(launchView({ ...base, profile: 'failed', onboarded: false }), 'offline');
  assert.equal(launchView({ ...base, auth: 'unreachable', signedIn: false }), 'offline');
  assert.equal(launchView({ ...base, signedIn: false, profile: 'loading' }), 'sign-in');
});

test('withTimeout passes answers through and gives up on silence', async () => {
  assert.equal(await withTimeout(Promise.resolve(1), 50), 1);
  await assert.rejects(withTimeout(Promise.reject(new Error('x')), 50), /x/);
  await assert.rejects(withTimeout(new Promise(() => {}), 5), TimeoutError);
});
