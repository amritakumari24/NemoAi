import { z } from 'zod';
import { AppError } from '../errors/app-error.js';
import { UserModel } from '../models/user.model.js';
import type {
  AuthenticatedProfileResolver,
  AuthenticatedUser,
  VerifiedSupabaseIdentity,
} from './types.js';

const supabaseUserIdSchema = z.string().uuid();
const emailSchema = z.string().trim().email().max(254);

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 11000
  );
}

function toAuthenticatedUser(
  identity: VerifiedSupabaseIdentity,
  profile: Awaited<ReturnType<typeof UserModel.findOne>>,
): AuthenticatedUser {
  if (!profile || !profile.supabaseUserId || !profile.createdAt) {
    throw new Error('The MongoDB user profile is incomplete.');
  }

  return {
    userId: profile._id,
    supabaseUserId: identity.id,
    email: profile.email,
    displayName: profile.displayName,
    createdAt: profile.createdAt,
  };
}

function profileDisplayName(
  identity: VerifiedSupabaseIdentity,
  email: string,
): string {
  const metadataName = identity.userMetadata.display_name;
  const name =
    typeof metadataName === 'string' && metadataName.trim()
      ? metadataName.trim()
      : (email.split('@')[0] ?? 'Nemo user');

  return name.slice(0, 80) || 'Nemo user';
}

export const resolveMongoUserProfile: AuthenticatedProfileResolver = async (
  identity,
) => {
  const parsedId = supabaseUserIdSchema.safeParse(identity.id);
  if (!parsedId.success) {
    throw new AppError(
      401,
      'INVALID_TOKEN',
      'The authenticated identity is invalid.',
    );
  }

  const parsedEmail = emailSchema.safeParse(identity.email);
  if (!parsedEmail.success) {
    throw new AppError(
      403,
      'EMAIL_REQUIRED',
      'A valid email address is required to create a Nemo profile.',
    );
  }

  const email = parsedEmail.data.toLowerCase();
  const existingProfile = await UserModel.findOne({
    supabaseUserId: parsedId.data,
  }).exec();

  if (existingProfile) {
    return toAuthenticatedUser(identity, existingProfile);
  }

  const legacyProfile = await UserModel.findOne({ email }).exec();
  if (legacyProfile) {
    throw new AppError(
      409,
      'ACCOUNT_LINKING_REQUIRED',
      'A Nemo profile already exists for this email and must be securely linked before it can be used with Supabase Auth.',
    );
  }

  try {
    const profile = await UserModel.create({
      email,
      displayName: profileDisplayName(identity, email),
      supabaseUserId: parsedId.data,
    });

    return toAuthenticatedUser(identity, profile);
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }

    const concurrentlyCreatedProfile = await UserModel.findOne({
      supabaseUserId: parsedId.data,
    }).exec();

    if (concurrentlyCreatedProfile) {
      return toAuthenticatedUser(identity, concurrentlyCreatedProfile);
    }

    throw new AppError(
      409,
      'ACCOUNT_LINKING_REQUIRED',
      'A Nemo profile already exists for this email and must be securely linked before it can be used with Supabase Auth.',
    );
  }
};
