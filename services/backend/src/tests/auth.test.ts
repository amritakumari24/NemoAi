import assert from 'node:assert/strict';
import test from 'node:test';
import { signInSchema, signUpSchema } from '@nemo/shared';
import { createSupabaseTokenVerifier } from '../auth/supabase-token.js';
import { AppError } from '../errors/app-error.js';

test('shared auth schemas normalize email and validate signup without rejecting existing passwords', () => {
  const signup = signUpSchema.parse({
    displayName: 'Test User',
    email: '  PERSON@example.com ',
    password: 'a-long-test-password',
  });

  assert.equal(signup.email, 'person@example.com');
  assert.throws(() =>
    signUpSchema.parse({
      displayName: 'Test User',
      email: 'person@example.com',
      password: 'short',
    }),
  );
  assert.equal(
    signInSchema.parse({
      email: 'person@example.com',
      password: 'short',
    }).password,
    'short',
  );
});

test('Supabase token verification passes the bearer token to Auth and returns its identity', async () => {
  let receivedToken: string | undefined;
  const verify = createSupabaseTokenVerifier(async (accessToken) => {
    receivedToken = accessToken;
    return {
      data: {
        user: {
          id: '98be0f66-f20e-4e16-a4cf-019e66e91fda',
          email: 'person@example.com',
          user_metadata: { display_name: 'Test User' },
        },
      },
      error: null,
    };
  });

  const identity = await verify('valid-access-token');

  assert.equal(receivedToken, 'valid-access-token');
  assert.deepEqual(identity, {
    id: '98be0f66-f20e-4e16-a4cf-019e66e91fda',
    email: 'person@example.com',
    userMetadata: { display_name: 'Test User' },
  });
});

test('invalid Supabase tokens are rejected and provider outages stay distinguishable', async () => {
  const invalidTokenVerifier = createSupabaseTokenVerifier(async () => ({
    data: { user: null },
    error: { status: 401, message: 'invalid token' },
  }));
  const unavailableVerifier = createSupabaseTokenVerifier(async () => ({
    data: { user: null },
    error: { status: 503, message: 'upstream unavailable' },
  }));

  await assert.rejects(
    invalidTokenVerifier('expired'),
    (error: unknown) =>
      error instanceof AppError && error.statusCode === 401,
  );
  await assert.rejects(
    unavailableVerifier('valid-token'),
    (error: unknown) => {
      return error instanceof AppError && error.statusCode === 503;
    },
  );
});
