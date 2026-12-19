import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import type { AddressInfo } from 'node:net';
import { Types } from 'mongoose';
import { createApp } from '../app.js';
import type {
  AuthenticatedUser,
  VerifiedIdentity,
} from '../auth/types.js';
import type { AppEnvironment } from '../config/env.js';
import { NotificationPreferenceModel } from '../models/notification-preference.model.js';
import type {
  NotificationPreferenceDocument,
  NotificationPreferencePatch,
  NotificationPreferenceRepository,
} from '../notifications/notification-preference-repository.js';

const environment: AppEnvironment = {
  NODE_ENV: 'test',
  PORT: 4000,
  MONGODB_URI: 'mongodb://127.0.0.1:27017/nemoai-test',
  AUTH_JWT_SECRET: 'test-secret-with-at-least-thirty-two-characters',
  SMTP_PORT: 587,
  PASSWORD_RESET_URL: 'nemoai://reset-password',
  CORS_ORIGIN: 'http://localhost:8081',
};

const identities: Record<string, VerifiedIdentity> = {
  tokenA: {
    id: '98be0f66-f20e-4e16-a4cf-019e66e91fda',
    email: 'person-a@example.com',
    userMetadata: {},
  },
  tokenB: {
    id: 'fe2f218c-ed6d-437c-a32a-3ca4a0560a0c',
    email: 'person-b@example.com',
    userMetadata: {},
  },
};

const profiles = new Map<string, AuthenticatedUser>(
  Object.values(identities).map((identity, index) => [
    identity.id,
    {
      userId: new Types.ObjectId(
        index === 0
          ? '0123456789abcdef01234567'
          : 'fedcba987654321001234567',
      ),
      email: identity.email ?? 'person@example.com',
      displayName: `Person ${index + 1}`,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    },
  ]),
);

class MemoryNotificationPreferenceRepository
  implements NotificationPreferenceRepository
{
  private readonly preferences = new Map<
    string,
    NotificationPreferenceDocument
  >();

  async getOrCreate(
    userId: Types.ObjectId,
  ): Promise<NotificationPreferenceDocument> {
    const key = userId.toString();
    let preference = this.preferences.get(key);
    if (!preference) {
      preference = new NotificationPreferenceModel({ userId });
      this.preferences.set(key, preference);
    }
    return preference;
  }

  async update(
    userId: Types.ObjectId,
    patch: NotificationPreferencePatch,
  ): Promise<NotificationPreferenceDocument> {
    const preference = await this.getOrCreate(userId);
    Object.assign(preference, patch);
    return preference;
  }
}

test('notification preferences are authenticated, validated, and isolated per owner', async () => {
  const server = createApp(environment, {
    verifyAccessToken: async (token) => {
      const identity = identities[token];
      if (!identity) {
        throw new Error('Invalid test token.');
      }
      return identity;
    },
    resolveProfile: async (identity) => {
      const profile = profiles.get(identity.id);
      if (!profile) {
        throw new Error('Unknown test identity.');
      }
      return profile;
    },
    notificationPreferenceRepository:
      new MemoryNotificationPreferenceRepository(),
  }).listen(0);
  await once(server, 'listening');
  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const unauthenticated = await fetch(
      `${baseUrl}/api/notifications/preferences`,
    );
    assert.equal(unauthenticated.status, 401);

    const initialAResponse = await fetch(
      `${baseUrl}/api/notifications/preferences`,
      { headers: { authorization: 'Bearer tokenA' } },
    );
    assert.equal(initialAResponse.status, 200);
    const initialA = await initialAResponse.json();
    assert.equal(initialA.preferences.localNotificationsEnabled, false);

    const updatedAResponse = await fetch(
      `${baseUrl}/api/notifications/preferences`,
      {
        method: 'PATCH',
        headers: {
          authorization: 'Bearer tokenA',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          localNotificationsEnabled: true,
          spendingAlerts: false,
        }),
      },
    );
    assert.equal(updatedAResponse.status, 200);
    const updatedA = await updatedAResponse.json();
    assert.equal(updatedA.preferences.localNotificationsEnabled, true);
    assert.equal(updatedA.preferences.spendingAlerts, false);

    const preferencesBResponse = await fetch(
      `${baseUrl}/api/notifications/preferences`,
      { headers: { authorization: 'Bearer tokenB' } },
    );
    const preferencesB = await preferencesBResponse.json();
    assert.equal(preferencesB.preferences.localNotificationsEnabled, false);
    assert.equal(preferencesB.preferences.spendingAlerts, true);

    const attemptedOwnerOverride = await fetch(
      `${baseUrl}/api/notifications/preferences`,
      {
        method: 'PATCH',
        headers: {
          authorization: 'Bearer tokenA',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          localNotificationsEnabled: true,
          userId: 'fedcba987654321001234567',
        }),
      },
    );
    assert.equal(attemptedOwnerOverride.status, 400);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
