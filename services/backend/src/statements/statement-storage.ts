import { createClient } from '@supabase/supabase-js';
import type { AppEnvironment } from '../config/env.js';
import { AppError } from '../errors/app-error.js';

export interface StatementStorage {
  uploadObject(key: string, content: Buffer): Promise<void>;
  removeObject(key: string): Promise<void>;
}

export function createSupabaseStatementStorage(
  environment: AppEnvironment,
): StatementStorage | null {
  const serviceRoleKey = environment.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    return null;
  }

  const supabase = createClient(environment.SUPABASE_URL, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
  const bucketName = environment.STATEMENT_STORAGE_BUCKET;

  return {
    async uploadObject(key, content) {
      const { data: bucket, error: bucketError } =
        await supabase.storage.getBucket(bucketName);
      if (bucketError || !bucket) {
        throw new AppError(
          503,
          'STATEMENT_STORAGE_UNAVAILABLE',
          'Private statement storage is unavailable. Check the backend storage configuration.',
        );
      }
      if (bucket.public) {
        throw new AppError(
          503,
          'STATEMENT_BUCKET_NOT_PRIVATE',
          'Statement storage must be configured as a private bucket.',
        );
      }

      const { error } = await supabase.storage
        .from(bucketName)
        .upload(key, content, {
          contentType: 'application/pdf',
          upsert: false,
        });
      if (error) {
        throw new AppError(
          503,
          'STATEMENT_STORAGE_UNAVAILABLE',
          'Nemo could not securely store this statement. Please try again.',
        );
      }
    },

    async removeObject(key) {
      const { error } = await supabase.storage
        .from(bucketName)
        .remove([key]);
      if (error) {
        throw new AppError(
          503,
          'STATEMENT_STORAGE_CLEANUP_FAILED',
          'Nemo could not clean up an unused statement file.',
        );
      }
    },
  };
}
