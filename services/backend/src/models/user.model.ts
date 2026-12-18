import { Schema } from 'mongoose';
import {
  ageRanges,
  employmentStatuses,
  expenseCategories,
  financialGoals,
  onboardingStatuses,
  onboardingSteps,
  paymentFrequencies,
  type OnboardingData,
  type OnboardingStatus,
  type OnboardingStep,
} from '@nemo/shared';
import { getOrCreateModel } from './model-cache.js';

export interface OnboardingFields {
  status: OnboardingStatus;
  currentStep: OnboardingStep;
  data: OnboardingData;
  completedAt?: Date;
}

export interface UserFields {
  email: string;
  displayName: string;
  supabaseUserId?: string;
  passwordHash?: string;
  onboarding?: OnboardingFields;
  createdAt?: Date;
  updatedAt?: Date;
}

const optionalPaiseField = () => ({
  type: Number,
  min: 0,
  validate: {
    validator: Number.isSafeInteger,
    message: 'Financial amounts must be safe integer paise values.',
  },
});

const personalSchema = new Schema(
  {
    fullName: { type: String, trim: true, maxlength: 80 },
    ageRange: { type: String, enum: ageRanges },
    occupation: { type: String, trim: true, maxlength: 100 },
    employmentStatus: { type: String, enum: employmentStatuses },
  },
  { _id: false, strict: 'throw' },
);

const incomeSchema = new Schema(
  {
    monthlyIncomePaise: optionalPaiseField(),
    source: { type: String, trim: true, maxlength: 100 },
    additionalIncomePaise: optionalPaiseField(),
    paymentFrequency: { type: String, enum: paymentFrequencies },
  },
  { _id: false, strict: 'throw' },
);

const expensesSchema = new Schema(
  Object.fromEntries(
    expenseCategories.map((category) => [category, optionalPaiseField()]),
  ),
  { _id: false, strict: 'throw' },
);

const commitmentsSchema = new Schema(
  {
    existingSavingsPaise: optionalPaiseField(),
    debtPaise: optionalPaiseField(),
    monthlyRepaymentsPaise: optionalPaiseField(),
    otherObligations: { type: String, trim: true, maxlength: 500 },
  },
  { _id: false, strict: 'throw' },
);

const onboardingDataSchema = new Schema(
  {
    personal: { type: personalSchema },
    income: { type: incomeSchema },
    expenses: { type: expensesSchema },
    commitments: { type: commitmentsSchema },
    goals: { type: [String], enum: financialGoals, default: undefined },
  },
  { _id: false, strict: 'throw' },
);

const onboardingSchema = new Schema<OnboardingFields>(
  {
    status: {
      type: String,
      enum: onboardingStatuses,
      required: true,
    },
    currentStep: {
      type: String,
      enum: onboardingSteps,
      required: true,
    },
    data: { type: onboardingDataSchema, required: true },
    completedAt: { type: Date },
  },
  { _id: false, strict: 'throw' },
);

const userSchema = new Schema<UserFields>(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 80,
    },
    supabaseUserId: {
      type: String,
      immutable: true,
    },
    passwordHash: {
      type: String,
      select: false,
    },
    onboarding: { type: onboardingSchema },
  },
  { timestamps: true, strict: 'throw' },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ supabaseUserId: 1 }, { unique: true, sparse: true });

export const UserModel = getOrCreateModel<UserFields>('User', userSchema);
