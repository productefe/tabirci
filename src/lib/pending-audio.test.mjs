// Run: node --test src/lib/pending-audio.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createPendingAudio, SIGN_OUT_WAIT_MS } from './pending-audio.ts';
import { RECORDING_GONE, sendRecording } from './send-recording.ts';

const never = () => new Promise(() => {});
const later = (ms, value) => new Promise((resolve) => setTimeout(() => resolve(value), ms));

function setup(remove = async () => true) {
  const removed = [];
  const audio = createPendingAudio((path) => {
    removed.push(path);
    return remove(path);
  });
  return { audio, removed };
}

test('signing out waits three seconds at most', () => {
  assert.equal(SIGN_OUT_WAIT_MS, 3000);
});

test('signing out deletes what is still on the server, and only that', async () => {
  const { audio, removed } = setup();
  await audio.hold('u/waiting', async () => {});
  await audio.hold('u/done', async () => {});
  audio.forget('u/done');
  await audio.close();
  assert.deepEqual(removed, ['u/waiting']);
  await audio.close();
  assert.deepEqual(removed, ['u/waiting']);
});

test('an upload that ends in time is deleted afterwards', async () => {
  const { audio, removed } = setup();
  const upload = audio.hold('u/a', () => later(20));
  await audio.close(1000);
  await upload;
  assert.deepEqual(removed, ['u/a']);
});

test('a transcription that ends in time is left to the server', async () => {
  const { audio, removed } = setup();
  const work = audio.hold('u/a', () => later(20)).then(() => audio.forget('u/a'));
  await audio.close(1000);
  await work;
  assert.deepEqual(removed, []);
});

test('work or deletion that hangs does not hold up signing out', async () => {
  const busy = setup();
  void busy.audio.hold('u/a', never);
  let started = Date.now();
  await busy.audio.close(50);
  assert.ok(Date.now() - started < 500);
  assert.deepEqual(busy.removed, []);

  const stuck = setup(never);
  await stuck.audio.hold('u/a', async () => {});
  started = Date.now();
  await stuck.audio.close(50);
  assert.ok(Date.now() - started < 500);
});

test('a failed deletion never throws and is tried again', async () => {
  let online = false;
  const { audio, removed } = setup(async () => {
    if (!online) throw new Error('offline');
    return true;
  });
  await audio.hold('u/a', async () => {});
  await audio.discard('u/a');
  await audio.close();
  online = true;
  await audio.close();
  await audio.close();
  assert.equal(removed.length, 3);
});

test('a failed upload is still tracked, since the file may have arrived', async () => {
  const { audio, removed } = setup();
  await assert.rejects(audio.hold('u/a', async () => { throw new Error('network'); }), /network/);
  await audio.close();
  assert.deepEqual(removed, ['u/a']);
});

test('nothing new is sent while signing out', async () => {
  const { audio } = setup();
  let sent = 0;
  const send = async () => { sent += 1; };
  await audio.close();
  await assert.rejects(audio.hold('u/a', send), /Yeniden dene/);
  audio.reopen();
  await audio.hold('u/a', send);
  assert.equal(sent, 1);
});

/** `answers` are the server's replies in order: a text, or the code of an error. */
function sending(answers, { local = true, current = () => true } = {}) {
  const log = [];
  let uploads = 0;
  const steps = {
    hasLocalCopy: async () => local,
    upload: async () => {
      uploads += 1;
      log.push(`upload ${uploads}`);
      return { path: `new${uploads}`, error: null };
    },
    transcribe: async (path) => {
      log.push(`transcribe ${path}`);
      const answer = answers.shift();
      return answer.text === undefined
        ? { transcript: null, error: new Error(answer.code), code: answer.code }
        : { transcript: answer.text, error: null, code: null };
    },
    discard: (path) => log.push(`discard ${path}`),
    isCurrent: () => current(log),
  };
  return { steps, log };
}

test('a first recording is uploaded once and transcribed', async () => {
  const take = { path: null };
  const { steps, log } = sending([{ text: 'rüya' }]);
  assert.equal(await sendRecording(take, steps), 'rüya');
  assert.deepEqual(log, ['upload 1', 'transcribe new1']);
  assert.equal(take.path, null);
});

test('a copy the server has lost is uploaded again in the same tap', async () => {
  const take = { path: 'old' };
  const { steps, log } = sending([{ code: 'audio_missing' }, { text: 'rüya' }]);
  assert.equal(await sendRecording(take, steps), 'rüya');
  assert.deepEqual(log, ['transcribe old', 'upload 1', 'transcribe new1']);
});

test('gone from the phone too: a clear message', async () => {
  const { steps, log } = sending([{ code: 'audio_missing' }], { local: false });
  await assert.rejects(sendRecording({ path: 'old' }, steps), { message: RECORDING_GONE });
  assert.deepEqual(log, ['transcribe old']);
});

test('it is uploaded again only once', async () => {
  const { steps, log } = sending([{ code: 'audio_missing' }, { code: 'audio_missing' }]);
  await assert.rejects(sendRecording({ path: 'old' }, steps), /audio_missing/);
  assert.equal(log.length, 3);
});

test('other failures keep the uploaded copy for the next try', async () => {
  const take = { path: null };
  const { steps } = sending([{ code: 'transcription_failed' }]);
  await assert.rejects(sendRecording(take, steps), /transcription_failed/);
  assert.equal(take.path, 'new1');
});

test('a recording that is too long is not sent again by itself', async () => {
  const take = { path: null };
  const { steps, log } = sending([{ code: 'audio_too_long' }]);
  await assert.rejects(sendRecording(take, steps), /audio_too_long/);
  assert.equal(take.path, null);
  assert.equal(log.length, 2);
});

test('thrown away meanwhile: the uploaded copy is deleted', async () => {
  const during = (step) => ({ current: (log) => !log.some((line) => line.startsWith(step)) });
  const upload = sending([], during('upload'));
  assert.equal(await sendRecording({ path: null }, upload.steps), null);
  assert.deepEqual(upload.log, ['upload 1', 'discard new1']);

  const failed = sending([{ code: 'transcription_failed' }], during('transcribe'));
  assert.equal(await sendRecording({ path: null }, failed.steps), null);
  assert.equal(failed.log.at(-1), 'discard new1');

  const done = sending([{ text: 'rüya' }], during('transcribe'));
  assert.equal(await sendRecording({ path: null }, done.steps), null);
  assert.equal(done.log.at(-1), 'transcribe new1');
});
