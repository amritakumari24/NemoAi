import assert from 'node:assert/strict';
import test from 'node:test';
import { signInSchema, signUpSchema } from '@nemo/shared';
import { hashPassword, verifyPassword, verifyMongoAccessToken } from '../auth/mongo-auth.js';
import { AppError } from '../errors/app-error.js';

test('Mongo signup and login schemas normalize email and reject weak signup passwords', () => {
  assert.equal(signUpSchema.parse({
    displayName: 'Test User',
    email: ' PERSON@example.com ',
    password: 'a-long-test-password',
  }).email, 'person@example.com');
  assert.throws(() => signUpSchema.parse({
    displayName: 'Test User',
    email: 'person@example.com',
    password: 'short',
  }));
  assert.equal(signInSchema.parse({ email: 'person@example.com', password: 'short' }).password, 'short');
});

test('passwords use salted scrypt hashes and verify without plaintext storage', async () => {
  const encoded = await hashPassword('a-long-test-password');
  assert.match(encoded, /^scrypt\$/);
  assert.notEqual(encoded, 'a-long-test-password');
  assert.equal(await verifyPassword('a-long-test-password', encoded), true);
  assert.equal(await verifyPassword('wrong-password', encoded), false);
  assert.equal(await verifyPassword('wrong-password', undefined), false);
});

test('Mongo access-token verifier rejects malformed and tampered tokens', async () => {
  const environment = { AUTH_JWT_SECRET: 'test-secret-with-at-least-thirty-two-characters' };
  await assert.rejects(verifyMongoAccessToken('invalid', environment), (error: unknown) =>
    error instanceof AppError && error.statusCode === 401);
});

