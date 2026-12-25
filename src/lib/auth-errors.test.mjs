// Run: node --test src/lib/auth-errors.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { AuthApiError, AuthRetryableFetchError, AuthWeakPasswordError } from '@supabase/supabase-js';

import { authErrorMessage, SignUpWithoutSessionError } from './auth-errors.ts';

const api = (code, status = 400) => new AuthApiError('English text', status, code);

test('known errors get their own text', () => {
  assert.match(authErrorMessage(api('invalid_credentials')), /yanlış/);
  assert.match(authErrorMessage(api('user_already_exists', 422)), /zaten kayıtlı/);
  assert.match(authErrorMessage(api('email_address_invalid')), /Geçerli bir e-posta/);
  assert.match(authErrorMessage(api('over_request_rate_limit', 429)), /Çok fazla deneme/);
  assert.match(authErrorMessage(new AuthWeakPasswordError('weak', 422, ['length'])), /zayıf/);
});

test('no connection is said plainly', () => {
  assert.match(
    authErrorMessage(new AuthRetryableFetchError('Network request failed', 0)),
    /Bağlantı kurulamadı/,
  );
});

test('an account created without a session points to the sign-in tab', () => {
  assert.match(authErrorMessage(new SignUpWithoutSessionError()), /Hesabın oluşturuldu/);
});

test('a rate limit without a code is still recognised', () => {
  assert.match(authErrorMessage(api(undefined, 429)), /Çok fazla deneme/);
});

test('anything else never leaks the original text', () => {
  for (const error of [api('brand_new_code'), api('toString'), new Error('Boom'), 'Boom', null]) {
    assert.equal(authErrorMessage(error), 'Bir sorun oluştu. Yeniden dene.');
  }
});
