const MAX_SECURE_ITEM_LENGTH = 1500;

export interface SecureKeyValueStore {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

interface SecureStorageManifest {
  generation: string;
  count: number;
}

let storageGeneration = 0;

function parseManifest(rawManifest: string | null): SecureStorageManifest | null {
  if (rawManifest === null) {
    return null;
  }

  let value: unknown;
  try {
    value = JSON.parse(rawManifest);
  } catch {
    throw new Error('Secure session storage metadata is invalid.');
  }

  if (
    typeof value !== 'object' ||
    value === null ||
    !('generation' in value) ||
    typeof value.generation !== 'string' ||
    !('count' in value) ||
    typeof value.count !== 'number' ||
    !Number.isInteger(value.count) ||
    value.count < 1 ||
    value.count > 1024
  ) {
    throw new Error('Secure session storage metadata is invalid.');
  }

  return { generation: value.generation, count: value.count };
}

function sessionChunkKey(
  key: string,
  generation: string,
  index: number,
): string {
  return `${key}.session.${generation}.${index}`;
}

async function removeSessionGeneration(
  store: SecureKeyValueStore,
  key: string,
  manifest: SecureStorageManifest,
): Promise<boolean> {
  const results = await Promise.allSettled(
    Array.from({ length: manifest.count }, (_, index) =>
      store.deleteItemAsync(
        sessionChunkKey(key, manifest.generation, index),
      ),
    ),
  );
  return results.some((result) => result.status === 'rejected');
}

export function createSecureSessionStorage(store: SecureKeyValueStore) {
  const manifestKey = (key: string) => `${key}.session.manifest`;

  return {
    async getItem(key: string): Promise<string | null> {
      const manifest = parseManifest(
        await store.getItemAsync(manifestKey(key)),
      );
      if (!manifest) {
        return null;
      }

      const chunks: string[] = [];
      for (let index = 0; index < manifest.count; index += 1) {
        const chunk = await store.getItemAsync(
          sessionChunkKey(key, manifest.generation, index),
        );
        if (chunk === null) {
          throw new Error('Secure session data is incomplete.');
        }
        chunks.push(chunk);
      }

      try {
        return decodeURIComponent(chunks.join(''));
      } catch {
        throw new Error('Secure session data could not be decoded.');
      }
    },
    async setItem(key: string, value: string): Promise<void> {
      const previousManifest = parseManifest(
        await store.getItemAsync(manifestKey(key)),
      );
      const encodedValue = encodeURIComponent(value);
      const chunks =
        encodedValue.match(new RegExp(`.{1,${MAX_SECURE_ITEM_LENGTH}}`, 'g')) ??
        [''];
      if (chunks.length > 1024) {
        throw new Error('Secure session data exceeds the supported size.');
      }
      const generation = `${Date.now().toString(36)}-${storageGeneration++}`;
      const writtenIndices: number[] = [];

      try {
        for (const [index, chunk] of chunks.entries()) {
          await store.setItemAsync(
            sessionChunkKey(key, generation, index),
            chunk,
          );
          writtenIndices.push(index);
        }
        await store.setItemAsync(
          manifestKey(key),
          JSON.stringify({ generation, count: chunks.length }),
        );
      } catch (error) {
        await Promise.allSettled(
          writtenIndices.map((index) =>
            store.deleteItemAsync(
              sessionChunkKey(key, generation, index),
            ),
          ),
        );
        throw error;
      }

      if (
        previousManifest &&
        (await removeSessionGeneration(store, key, previousManifest))
      ) {
        console.warn('Previous secure session fragments could not be removed.');
      }
    },
    async removeItem(key: string): Promise<void> {
      const manifest = parseManifest(
        await store.getItemAsync(manifestKey(key)),
      );
      await store.deleteItemAsync(manifestKey(key));
      if (
        manifest &&
        (await removeSessionGeneration(store, key, manifest))
      ) {
        throw new Error('Secure session data could not be fully removed.');
      }
    },
  };
}
