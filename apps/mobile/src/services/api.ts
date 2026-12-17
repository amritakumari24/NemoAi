import { Platform } from 'react-native';
import {
  authProfileResponseSchema,
  type AuthProfile,
} from '@nemo/shared';
import { z } from 'zod';

const defaultApiUrl = Platform.select({
  android: 'http://10.0.2.2:4000/api',
  default: 'http://localhost:4000/api',
});

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || defaultApiUrl;

const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

export async function fetchAuthenticatedProfile(
  accessToken: string,
): Promise<AuthProfile> {
  const response = await fetch(`${API_BASE_URL}/auth/me`, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  const result: unknown = await response.json();

  if (!response.ok) {
    const parsedError = apiErrorSchema.safeParse(result);
    throw new ApiRequestError(
      parsedError.success
        ? parsedError.data.error.message
        : `The API returned HTTP ${response.status}.`,
      response.status,
      parsedError.success ? parsedError.data.error.code : undefined,
    );
  }

  return authProfileResponseSchema.parse(result).user;
}

export function authErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.code === 'ACCOUNT_LINKING_REQUIRED') {
      return 'A profile already exists for this email. Contact support to securely link it before signing in.';
    }
    if (error.status === 503) {
      return 'Authentication is temporarily unavailable. Please try again.';
    }
    return error.message;
  }

  const message =
    error instanceof Error ? error.message : 'Something went wrong.';
  const normalized = message.toLowerCase();

  if (normalized.includes('invalid login credentials')) {
    return 'Email or password is incorrect.';
  }
  if (
    normalized.includes('user already registered') ||
    normalized.includes('already been registered')
  ) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (normalized.includes('password should be at least')) {
    return 'Choose a longer password and try again.';
  }
  if (normalized.includes('failed to fetch') || normalized.includes('network')) {
    return 'Could not reach the authentication service. Check your connection and try again.';
  }

  return message;
}
