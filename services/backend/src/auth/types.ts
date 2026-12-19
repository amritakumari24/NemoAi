import type { Types } from 'mongoose';

export interface VerifiedIdentity {
  id: string;
  email?: string;
  userMetadata?: Record<string, unknown>;
}

export interface AuthenticatedUser {
  userId: Types.ObjectId;
  email: string;
  displayName: string;
  createdAt: Date;
}

export type AccessTokenVerifier = (
  accessToken: string,
) => Promise<VerifiedIdentity>;

export type AuthenticatedProfileResolver = (
  identity: VerifiedIdentity,
) => Promise<AuthenticatedUser>;
