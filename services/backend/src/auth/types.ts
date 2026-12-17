import type { Types } from 'mongoose';

export interface VerifiedSupabaseIdentity {
  id: string;
  email: string | null;
  userMetadata: Record<string, unknown>;
}

export interface AuthenticatedUser {
  userId: Types.ObjectId;
  supabaseUserId: string;
  email: string;
  displayName: string;
  createdAt: Date;
}

export type SupabaseTokenVerifier = (
  accessToken: string,
) => Promise<VerifiedSupabaseIdentity>;

export type AuthenticatedProfileResolver = (
  identity: VerifiedSupabaseIdentity,
) => Promise<AuthenticatedUser>;
