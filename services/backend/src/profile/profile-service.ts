import type { Types } from 'mongoose';
import {
  onboardingCompletionSchema,
  onboardingDataSchema,
  onboardingProgressRequestSchema,
  profilePatchSchema,
  profileResponseSchema,
  type OnboardingData,
  type OnboardingDraftData,
  type OnboardingProgressRequest,
  type ProfilePatch,
  type ProfileResponse,
} from '@nemo/shared';
import { AppError } from '../errors/app-error.js';
import type {
  ProfileRepository,
  UserProfileDocument,
} from './profile-repository.js';

function profileNotFoundError(): AppError {
  return new AppError(404, 'PROFILE_NOT_FOUND', 'The user profile was not found.');
}

function mergeSection(current: unknown, patch: unknown): unknown {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return current;
  }

  const merged: Record<string, unknown> = {};
  if (current && typeof current === 'object' && !Array.isArray(current)) {
    for (const [key, value] of Object.entries(current)) {
      merged[key] = value;
    }
  }

  for (const [key, value] of Object.entries(patch)) {
    if (value === null) {
      delete merged[key];
    } else {
      merged[key] = value;
    }
  }

  return Object.keys(merged).length > 0 ? merged : undefined;
}

function mergeOnboardingData(
  current: OnboardingData | undefined,
  patch: OnboardingDraftData,
): OnboardingData {
  return onboardingDataSchema.parse({
    personal: mergeSection(current?.personal, patch.personal),
    income: mergeSection(current?.income, patch.income),
    expenses: mergeSection(current?.expenses, patch.expenses),
    commitments: mergeSection(current?.commitments, patch.commitments),
    goals: patch.goals ?? current?.goals,
  });
}

function toProfileResponse(profile: UserProfileDocument): ProfileResponse {
  const plainProfile = profile.toObject({
    depopulate: true,
    versionKey: false,
  });
  const onboarding = plainProfile.onboarding;
  return profileResponseSchema.parse({
    profile: {
      id: plainProfile._id.toString(),
      email: plainProfile.email,
      displayName: plainProfile.displayName,
      onboarding: {
        status: onboarding?.status ?? 'not_started',
        currentStep: onboarding?.currentStep ?? 'personal',
        data: onboarding?.data ?? {},
        completedAt: onboarding?.completedAt?.toISOString() ?? null,
      },
    },
  }).profile;
}

export interface ProfileService {
  get(userId: Types.ObjectId): Promise<ProfileResponse>;
  patch(
    userId: Types.ObjectId,
    input: ProfilePatch,
  ): Promise<ProfileResponse>;
  saveOnboarding(
    userId: Types.ObjectId,
    input: OnboardingProgressRequest,
  ): Promise<ProfileResponse>;
}

export function createProfileService(
  repository: ProfileRepository,
): ProfileService {
  return {
    async get(userId) {
      const profile = await repository.findById(userId);
      if (!profile) {
        throw profileNotFoundError();
      }
      return toProfileResponse(profile);
    },

    async patch(userId, input) {
      const validatedInput = profilePatchSchema.parse(input);
      const profile = await repository.findById(userId);
      if (!profile) {
        throw profileNotFoundError();
      }

      profile.displayName = validatedInput.displayName;
      if (profile.onboarding) {
        const plainOnboarding = profile.toObject({
          depopulate: true,
          versionKey: false,
        }).onboarding;
        if (plainOnboarding) {
          profile.onboarding = {
            ...plainOnboarding,
            data: {
              ...plainOnboarding.data,
              personal: {
                ...plainOnboarding.data.personal,
                fullName: validatedInput.displayName,
              },
            },
          }
        };
      }

      await repository.save(profile);
      return toProfileResponse(profile);
    },

    async saveOnboarding(userId, input) {
      const profile = await repository.findById(userId);
      if (!profile) {
        throw profileNotFoundError();
      }

      const validatedInput = onboardingProgressRequestSchema.parse(input);
      const currentData = profile.toObject({
        depopulate: true,
        versionKey: false,
      }).onboarding?.data;
      const data = mergeOnboardingData(
        currentData,
        validatedInput.data,
      );
      const wasCompleted = profile.onboarding?.status === 'completed';

      if (validatedInput.complete || wasCompleted) {
        onboardingCompletionSchema.parse(data);
      }

      const status = validatedInput.complete || wasCompleted
        ? 'completed'
        : 'in_progress';
      const completedAt =
        status === 'completed'
          ? (profile.onboarding?.completedAt ?? new Date())
          : undefined;

      if (data.personal?.fullName) {
        profile.displayName = data.personal.fullName;
      }

      profile.onboarding = {
        status,
        currentStep: validatedInput.currentStep,
        data,
        ...(completedAt ? { completedAt } : {}),
      };

      await repository.save(profile);
      return toProfileResponse(profile);
    },
  };
}
