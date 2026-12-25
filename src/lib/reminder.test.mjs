// Run: node --test src/lib/reminder.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createReminder, parseReminderTime, REMINDER_TEXT } from './reminder.ts';

const A = { userId: 'a', time: '08:00:00' };

function phone({ permission = 'granted', enabled = {} } = {}) {
  const state = { permission, enabled, scheduled: [], mostAtOnce: 0, fail: false };
  const tick = () => new Promise((resolve) => setTimeout(resolve, 1));
  const reminder = createReminder({
    readPermission: async () => {
      await tick();
      return state.permission;
    },
    readEnabled: async (userId) => state.enabled[userId] ?? null,
    writeEnabled: async (userId, on) => {
      state.enabled[userId] = on;
    },
    cancel: async () => {
      await tick();
      state.scheduled = [];
    },
    schedule: async ({ hour, minute }) => {
      await tick();
      if (state.fail) throw new Error('no');
      state.scheduled.push(`${hour}:${minute}`);
      state.mostAtOnce = Math.max(state.mostAtOnce, state.scheduled.length);
    },
  });
  return { state, reminder };
}

test('the text is exactly the agreed one', () => {
  assert.equal(REMINDER_TEXT, 'Günaydın. Rüyan aklındayken anlat.');
});

test('on by default, once the permission is there', async () => {
  const { state, reminder } = phone();
  await reminder.setTarget(A);
  assert.deepEqual(state.scheduled, ['8:0']);
  assert.deepEqual(reminder.getSnapshot(), { enabled: true, permission: 'granted' });
});

test('nothing without the permission', async () => {
  for (const permission of ['denied', 'undetermined']) {
    const { state, reminder } = phone({ permission });
    await reminder.setTarget(A);
    assert.deepEqual(state.scheduled, []);
  }
});

test('a new time replaces the old one, also when changes overlap', async () => {
  const { state, reminder } = phone();
  await Promise.all([
    reminder.setTarget(A),
    reminder.setTarget({ ...A, time: '07:15:00' }),
    reminder.sync(),
    reminder.setTarget({ ...A, time: '06:30:00' }),
  ]);
  assert.deepEqual(state.scheduled, ['6:30']);
  assert.equal(state.mostAtOnce, 1);
});

test('signing out removes it, even right after it was set', async () => {
  const { state, reminder } = phone();
  void reminder.setTarget(A);
  await reminder.setTarget(null);
  assert.deepEqual(state.scheduled, []);
});

test('an unknown account leaves an earlier reminder alone', async () => {
  const { state, reminder } = phone();
  state.scheduled = ['8:0'];
  await reminder.sync();
  assert.deepEqual(state.scheduled, ['8:0']);
});

test('the switch turns it off and on, separately for each account', async () => {
  const { state, reminder } = phone();
  await reminder.setTarget(A);
  await reminder.setEnabled('a', false);
  assert.deepEqual(state.scheduled, []);
  assert.equal(reminder.getSnapshot().enabled, false);

  await reminder.setTarget({ userId: 'b', time: '09:00:00' });
  assert.deepEqual(state.scheduled, ['9:0']);
  await reminder.setTarget(A);
  assert.deepEqual(state.scheduled, []);
  await reminder.setEnabled('a', true);
  assert.deepEqual(state.scheduled, ['8:0']);
});

test('a permission changed in Settings is picked up by the next sync', async () => {
  const { state, reminder } = phone({ permission: 'denied' });
  await reminder.setTarget(A);
  state.permission = 'granted';
  await reminder.sync();
  assert.deepEqual(state.scheduled, ['8:0']);
  state.permission = 'denied';
  await reminder.sync();
  assert.deepEqual(state.scheduled, []);
});

test('a failure is reported and does not block the next try', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { state, reminder } = phone();
  state.fail = true;
  assert.equal(await reminder.setTarget(A), false);
  state.fail = false;
  assert.equal(await reminder.sync(), true);
  assert.deepEqual(state.scheduled, ['8:0']);
});

test('times from the database', () => {
  assert.deepEqual(parseReminderTime('07:05:00'), { hour: 7, minute: 5 });
  assert.deepEqual(parseReminderTime('00:00:00'), { hour: 0, minute: 0 });
  assert.equal(parseReminderTime('24:00:00'), null);
  assert.equal(parseReminderTime(''), null);
});
