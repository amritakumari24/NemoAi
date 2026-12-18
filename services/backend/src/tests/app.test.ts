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
import { UserModel } from '../models/user.model.js';
import type { ProfileRepository } from '../profile/profile-repository.js';

const environment: AppEnvironment = {
  NODE_ENV: 'test',
  PORT: 4000,
  MONGODB_URI: 'mongodb://127.0.0.1:27017/nemoai-test',
  SUPABASE_URL: 'https://nemo-test.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  STATEMENT_STORAGE_BUCKET: 'bank-statements',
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

async function startProfileTestServer() {
  const document = new UserModel({
    _id: authenticatedProfile.userId,
    email: authenticatedProfile.email,
    displayName: authenticatedProfile.displayName,
    supabaseUserId: authenticatedProfile.supabaseUserId,
  });
  const repository: ProfileRepository = {
    findById: async (userId) =>
      userId.equals(document._id) ? document : null,
    save: async (profile) => profile,
  };
  const server = createApp(environment, {
    verifySupabaseToken: async (token) => {
      if (token !== 'valid-supabase-token') {
        throw new AppError(401, 'INVALID_TOKEN', 'The access token is invalid.');
      }
      return identity;
    },
    resolveProfile: async () => authenticatedProfile,
    profileRepository: repository,
  }).listen(0);
  await once(server, 'listening');

  const address = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}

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

test('profile reads are scoped to the authenticated MongoDB user', async () => {
  const server = await startProfileTestServer();

  try {
    const response = await fetch(`${server.baseUrl}/api/profile`, {
      headers: { authorization: 'Bearer valid-supabase-token' },
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      profile: {
        id: authenticatedProfile.userId.toString(),
        email: authenticatedProfile.email,
        displayName: authenticatedProfile.displayName,
        onboarding: {
          status: 'not_started',
          currentStep: 'personal',
          data: {},
          completedAt: null,
        },
      },
    });

    const unauthenticatedResponse = await fetch(
      `${server.baseUrl}/api/profile`,
    );
    assert.equal(unauthenticatedResponse.status, 401);
  } finally {
    await server.close();
  }
});

test('profile updates accept only fields for the authenticated account', async () => {
  const server = await startProfileTestServer();

  try {
    const headers = {
      authorization: 'Bearer valid-supabase-token',
      'content-type': 'application/json',
    };
    const spoofedOwnerResponse = await fetch(`${server.baseUrl}/api/profile`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        displayName: 'Nemo User',
        userId: 'aaaaaaaaaaaaaaaaaaaaaaaa',
      }),
    });
    assert.equal(spoofedOwnerResponse.status, 400);

    const response = await fetch(`${server.baseUrl}/api/profile`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ displayName: 'Nemo User' }),
    });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.profile.displayName, 'Nemo User');
  } finally {
    await server.close();
  }
});

test('onboarding saves drafts and rejects client-supplied ownership fields', async () => {
  const server = await startProfileTestServer();

  try {
    const headers = {
      authorization: 'Bearer valid-supabase-token',
      'content-type': 'application/json',
    };
    const spoofedOwnerResponse = await fetch(
      `${server.baseUrl}/api/profile/onboarding`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          currentStep: 'income',
          data: { personal: { fullName: 'Another User' } },
          userId: 'aaaaaaaaaaaaaaaaaaaaaaaa',
        }),
      },
    );
    assert.equal(spoofedOwnerResponse.status, 400);

    const draftResponse = await fetch(
      `${server.baseUrl}/api/profile/onboarding`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          currentStep: 'income',
          data: { personal: { fullName: 'Nemo User' } },
        }),
      },
    );
    const result = await draftResponse.json();
    assert.equal(draftResponse.status, 200, JSON.stringify(result));
    assert.equal(result.profile.onboarding.status, 'in_progress');
    assert.equal(result.profile.onboarding.currentStep, 'income');
    assert.equal(result.profile.onboarding.data.personal.fullName, 'Nemo User');

    const nameUpdate = await fetch(`${server.baseUrl}/api/profile`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ displayName: 'Updated User' }),
    });
    assert.equal(nameUpdate.status, 200);

    const incomeDraftResponse = await fetch(
      `${server.baseUrl}/api/profile/onboarding`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          currentStep: 'expenses',
          data: {
            income: {
              monthlyIncomePaise: 8500000,
              source: 'Salary',
              paymentFrequency: 'monthly',
            },
          },
        }),
      },
    );
    assert.equal(incomeDraftResponse.status, 200);
    const incomeDraft = await incomeDraftResponse.json();
    assert.equal(
      incomeDraft.profile.onboarding.data.personal.fullName,
      'Updated User',
    );
    assert.equal(
      incomeDraft.profile.onboarding.data.income.monthlyIncomePaise,
      8500000,
    );

    const resumedResponse = await fetch(`${server.baseUrl}/api/profile`, {
      headers,
    });
    assert.equal(resumedResponse.status, 200);
    const resumed = await resumedResponse.json();
    assert.equal(resumed.profile.onboarding.currentStep, 'expenses');
    assert.equal(
      resumed.profile.onboarding.data.personal.fullName,
      'Updated User',
    );
    assert.equal(resumed.profile.onboarding.data.income.source, 'Salary');
  } finally {
    await server.close();
  }
});

test('onboarding completion requires the minimum validated fields and at least one goal', async () => {
  const server = await startProfileTestServer();

  try {
    const headers = {
      authorization: 'Bearer valid-supabase-token',
      'content-type': 'application/json',
    };
    const incompleteResponse = await fetch(
      `${server.baseUrl}/api/profile/onboarding`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          currentStep: 'goals',
          complete: true,
          data: { goals: ['build_savings'] },
        }),
      },
    );
    assert.equal(incompleteResponse.status, 400);

    const completeResponse = await fetch(
      `${server.baseUrl}/api/profile/onboarding`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          currentStep: 'goals',
          complete: true,
          data: {
            personal: {
              fullName: 'Nemo User',
              ageRange: '25_34',
              occupation: 'Designer',
              employmentStatus: 'employed',
            },
            income: {
              monthlyIncomePaise: 8500000,
              source: 'Salary',
              paymentFrequency: 'monthly',
            },
            goals: ['build_savings'],
          },
        }),
      },
    );
    const result = await completeResponse.json();
    assert.equal(completeResponse.status, 200, JSON.stringify(result));
    assert.equal(result.profile.onboarding.status, 'completed');
    assert.ok(result.profile.onboarding.completedAt);
    assert.equal(result.profile.displayName, 'Nemo User');
  } finally {
    await server.close();
  }
});
