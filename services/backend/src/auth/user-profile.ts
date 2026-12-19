import { Types } from 'mongoose';
import { AppError } from '../errors/app-error.js';
import { UserModel } from '../models/user.model.js';
import type {
  AuthenticatedProfileResolver,
  AuthenticatedUser,
  VerifiedIdentity,
} from './types.js';

function toAuthenticatedUser(
  _identity: VerifiedIdentity,
  profile: Awaited<ReturnType<typeof UserModel.findOne>>,
): AuthenticatedUser {
  if (!profile || !profile.createdAt) {
    throw new Error('The MongoDB user profile is incomplete.');
  }

  return {
    userId: profile._id,
    email: profile.email,
    displayName: profile.displayName,
    createdAt: profile.createdAt,
  };
}

export const resolveMongoUserProfile: AuthenticatedProfileResolver = async (identity) => {
  if (!Types.ObjectId.isValid(identity.id)) {
    throw new AppError(401, 'INVALID_TOKEN', 'The authenticated identity is invalid.');
  }
  const profile = await UserModel.findById(identity.id).exec();
  if (!profile) throw new AppError(401, 'INVALID_TOKEN', 'The account no longer exists.');
  return toAuthenticatedUser(identity, profile);
};
