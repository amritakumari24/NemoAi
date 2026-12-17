import { createClient } from '@supabase/supabase-js';
import type { AppEnvironment } from '../config/env.js';
import { AppError } from '../errors/app-error.js';
import type {
  SupabaseTokenVerifier,
  VerifiedSupabaseIdentity,
} from './types.js';

interface SupabaseAuthUser {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
}

interface SupabaseAuthError {
  status: number | undefined;
  message: string;
}

interface SupabaseGetUserResponse {
  data: { user: SupabaseAuthUser | null };
  error: SupabaseAuthError | null;
}

export type SupabaseGetUser = (
  accessToken: string,
) => Promise<SupabaseGetUserResponse>;

export function createSupabaseTokenVerifier(
  getUser: SupabaseGetUser,
): SupabaseTokenVerifier {
  return async (accessToken) => {
    const { data, error } = await getUser(accessToken);

    if (error) {
      const providerUnavailable =
        error.status === undefined ||
        error.status === 429 ||
        error.status >= 500;
      throw new AppError(
        providerUnavailable ? 503 : 401,
        providerUnavailable
          ? 'AUTH_PROVIDER_UNAVAILABLE'
          : 'INVALID_TOKEN',
        providerUnavailable
          ? 'Authentication service is temporarily unavailable.'
          : 'The access token is invalid or expired.',
      );
    }

    if (!data.user) {
      throw new AppError(
        401,
        'INVALID_TOKEN',
        'The access token is invalid or expired.',
      );
    }

    const identity: VerifiedSupabaseIdentity = {
      id: data.user.id,
      email: data.user.email ?? null,
      userMetadata: data.user.user_metadata ?? {},
    };

    return identity;
  };
}

export function createSupabaseAccessTokenVerifier(
  environment: AppEnvironment,
): SupabaseTokenVerifier {
  const supabase = createClient(
    environment.SUPABASE_URL,
    environment.SUPABASE_PUBLISHABLE_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    },
  );

  return createSupabaseTokenVerifier((accessToken) =>
    supabase.auth.getUser(accessToken),
  );
}
