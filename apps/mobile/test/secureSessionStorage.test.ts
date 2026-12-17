import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createSecureSessionStorage,
  type SecureKeyValueStore,
} from '../src/services/secureSessionStorage.js';

class MemorySecureStore implements SecureKeyValueStore {
  readonly values = new Map<string, string>();

  async getItemAsync(key: string): Promise<string | null> {
    return this.values.get(key) ?? null;
  }

  async setItemAsync(key: string, value: string): Promise<void> {
    this.values.set(key, value);
  }

  async deleteItemAsync(key: string): Promise<void> {
    this.values.delete(key);
  }
}

test('secure session storage chunks and restores large Unicode values, then clears them', async () => {
  const secureStore = new MemorySecureStore();
  const storage = createSecureSessionStorage(secureStore);
  const sessionKey = 'nemo-auth-session';
  const session = JSON.stringify({
    access_token: 'a'.repeat(6000),
    user: { display_name: 'Némo 🌱' },
  });

  await storage.setItem(sessionKey, session);

  const manifestKey = `${sessionKey}.session.manifest`;
  for (const [key, value] of secureStore.values) {
    if (key !== manifestKey) {
      assert.ok(value.length <= 1500);
    }
  }
  assert.equal(await storage.getItem(sessionKey), session);

  await storage.setItem(sessionKey, 'replacement-session');
  assert.equal(await storage.getItem(sessionKey), 'replacement-session');
  assert.equal(secureStore.values.size, 2);

  await storage.removeItem(sessionKey);
  assert.equal(secureStore.values.size, 0);
  assert.equal(await storage.getItem(sessionKey), null);
});

test('secure session storage reports missing fragments rather than returning a partial session', async () => {
  const secureStore = new MemorySecureStore();
  const storage = createSecureSessionStorage(secureStore);
  const sessionKey = 'nemo-auth-session';

  await storage.setItem(sessionKey, 'session-content');
  const manifestKey = `${sessionKey}.session.manifest`;
  const rawManifest = secureStore.values.get(manifestKey);
  assert.ok(rawManifest);
  const manifest: unknown = JSON.parse(rawManifest);
  assert.ok(
    typeof manifest === 'object' &&
      manifest !== null &&
      'generation' in manifest &&
      typeof manifest.generation === 'string',
  );
  secureStore.values.delete(
    `${sessionKey}.session.${manifest.generation}.0`,
  );

  await assert.rejects(storage.getItem(sessionKey), /session data is incomplete/i);
});
