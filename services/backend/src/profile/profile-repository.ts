import type { HydratedDocument, Types } from 'mongoose';
import { UserModel, type UserFields } from '../models/user.model.js';

export type UserProfileDocument = HydratedDocument<UserFields>;

export interface ProfileRepository {
  findById(userId: Types.ObjectId): Promise<UserProfileDocument | null>;
  save(profile: UserProfileDocument): Promise<UserProfileDocument>;
}

export const mongoProfileRepository: ProfileRepository = {
  findById: (userId) => UserModel.findById(userId).exec(),
  save: (profile) => profile.save(),
};
