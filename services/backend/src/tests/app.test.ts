import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import test from 'node:test';
import type { AddressInfo } from 'node:net';
import { Types } from 'mongoose';
import { AppError } from '../errors/app-error.js';
import { requireAuthentication, authenticatedUser } from '../middleware/authenticate.js';
import { createApp } from '../app.js';
import type { AppEnvironment } from '../config/env.js';

const environment: AppEnvironment = {
  NODE_ENV: 'test',
  PORT: 4000,
  MONGODB_URI: 'mongodb://127.0.0.1:27017/nemoai-test',
  SUPABASE_URL: 'https://nemo-test.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  CORS_ORIGIN: 'http://localhost:8081',
};

const identity = {
  id: '98be0f66-f20e-4e16-a4cf-019e66e91fda',
  email: 'person@example.com',
  userMetadata: { display_name: 'Test User' },
};

const authenticatedProfile = {
  userId: new Types.ObjectId('0123456789abcdef01234567'),
  supabaseUserId: identity.id,
  email: identity.email,
  displayName: 'Test User',
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
};

test('health remains public and /me returns the profile mapped from the verified token', async () => {
  const server = createApp(environment, {
    verifySupabaseToken: async (token) => {
      if (token !== 'valid-supabase-token') {
        throw new AppError(401, 'INVALID_TOKEN', 'The access token is invalid.');
      }
      return identity;
    },
    resolveProfile: async () => authenticatedProfile,
  }).listen(0);
  await once(server, 'listening');

  try {
    const address = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const healthResponse = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthResponse.status, 200);
    assert.deepEqual(await healthResponse.json(), {
      status: 'ok',
      service: 'nemo-ai-backend',
    });

    const profileResponse = await fetch(`${baseUrl}/api/auth/me`);
    assert.equal(profileResponse.status, 401);

    const invalidTokenResponse = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { authorization: 'Bearer invalid-token' },
    });
    assert.equal(invalidTokenResponse.status, 401);

    const authenticatedResponse = await fetch(
      `${baseUrl}/api/auth/me?userId=aaaaaaaaaaaaaaaaaaaaaaaa`,
      { headers: { authorization: 'Bearer valid-supabase-token' } },
    );
    assert.equal(authenticatedResponse.status, 200);
    assert.deepEqual(await authenticatedResponse.json(), {
      user: {
        id: '0123456789abcdef01234567',
        email: 'person@example.com',
        displayName: 'Test User',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    });
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

test('protected handlers ignore client-supplied user IDs and derive identity from the token', async () => {
  const app = express();
  app.use(express.json());
  app.post(
    '/protected',
    requireAuthentication(
      async () => identity,
      async () => authenticatedProfile,
    ),
    (request, response) => {
      response.json({ userId: authenticatedUser(request).userId.toString() });
    },
  );
  const server = app.listen(0);
  await once(server, 'listening');

  try {
    const address = server.address() as AddressInfo;
    const authenticatedResponse = await fetch(
      `http://127.0.0.1:${address.port}/protected`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer valid-supabase-token',
        },
        body: JSON.stringify({ userId: 'aaaaaaaaaaaaaaaaaaaaaaaa' }),
      },
    );
    assert.equal(authenticatedResponse.status, 200);
    assert.deepEqual(await authenticatedResponse.json(), {
      userId: '0123456789abcdef01234567',
    });
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
