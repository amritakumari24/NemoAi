import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose, { Types } from 'mongoose';
import {
  BudgetModel,
  CategoryModel,
  ChatMessageModel,
  ChatSessionModel,
  NotificationPreferenceModel,
  SavingsGoalModel,
  StatementModel,
  TransactionModel,
  UserModel,
} from '../models/index.js';

const userId = new Types.ObjectId();
const categoryId = new Types.ObjectId();

test('user-owned models use ObjectId ownership and owner-leading indexes', () => {
  const ownedModels = [
    CategoryModel,
    TransactionModel,
    BudgetModel,
    SavingsGoalModel,
    StatementModel,
    ChatSessionModel,
    ChatMessageModel,
    NotificationPreferenceModel,
  ];

  for (const ownedModel of ownedModels) {
    assert.equal(ownedModel.schema.paths.userId?.instance, 'ObjectId');
    assert.ok(
      ownedModel.schema.indexes().some(([keys]) => keys.userId === 1),
      `${ownedModel.modelName} needs an index beginning with userId`,
    );
  }

  assert.equal(TransactionModel.schema.paths.transactionDate?.instance, 'Date');
  assert.ok(
    TransactionModel.schema
      .indexes()
      .some(([keys]) => keys.userId === 1 && keys.transactionDate === -1),
  );
});

test('all requested models use ObjectId document identifiers', () => {
  const allModels = [
    UserModel,
    CategoryModel,
    TransactionModel,
    BudgetModel,
    SavingsGoalModel,
    StatementModel,
    ChatSessionModel,
    ChatMessageModel,
    NotificationPreferenceModel,
  ];

  for (const model of allModels) {
    assert.ok(new model()._id instanceof Types.ObjectId, model.modelName);
  }
});

test('user profiles support Supabase identity without discarding legacy password hashes', async () => {
  const profile = new UserModel({
    email: 'person@example.com',
    displayName: 'Test User',
    supabaseUserId: '98be0f66-f20e-4e16-a4cf-019e66e91fda',
  });

  await assert.doesNotReject(profile.validate());
  assert.equal(profile.schema.path('passwordHash')?.options.select, false);
  assert.ok(
    UserModel.schema.indexes().some(
      ([keys, options]) =>
        keys.supabaseUserId === 1 &&
        options.unique === true &&
        options.sparse === true,
    ),
  );
});

test('onboarding income is stored as safe integer paise', async () => {
  const invalidProfile = new UserModel({
    email: 'person@example.com',
    displayName: 'Test User',
    onboarding: {
      status: 'in_progress',
      currentStep: 'income',
      data: { income: { monthlyIncomePaise: 100.5 } },
    },
  });
  await assert.rejects(
    invalidProfile.validate(),
    (error: unknown) =>
      error instanceof mongoose.Error.ValidationError &&
      Object.keys(error.errors).some((path) =>
        path.includes('monthlyIncomePaise'),
      ),
  );

  const validProfile = new UserModel({
    email: 'person@example.com',
    displayName: 'Test User',
    onboarding: {
      status: 'in_progress',
      currentStep: 'income',
      data: { income: { monthlyIncomePaise: 12345 } },
    },
  });
  await assert.doesNotReject(validProfile.validate());
});

test('financial models reject fractional or unsafe paise amounts', async () => {
  const invalidDocuments = [
    new TransactionModel({
      userId,
      categoryId,
      kind: 'expense',
      amountPaise: 100.5,
      transactionDate: new Date(),
    }),
    new BudgetModel({
      userId,
      categoryId,
      periodStart: new Date('2026-12-01T00:00:00.000Z'),
      limitPaise: Number.MAX_SAFE_INTEGER + 1,
    }),
    new SavingsGoalModel({
      userId,
      name: 'Emergency fund',
      targetPaise: 250.25,
    }),
    new SavingsGoalModel({
      userId,
      name: 'Travel',
      targetPaise: 10000,
      savedPaise: Number.MAX_SAFE_INTEGER + 1,
    }),
  ];

  for (const document of invalidDocuments) {
    await assert.rejects(
      document.validate(),
      (error: unknown) =>
        error instanceof mongoose.Error.ValidationError &&
        Object.values(error.errors).some(
          (fieldError) => fieldError.kind === 'user defined',
        ),
    );
  }
});

test('valid transaction paise values validate without a database connection', async () => {
  const transaction = new TransactionModel({
    userId,
    categoryId,
    kind: 'expense',
    amountPaise: 12550,
    transactionDate: new Date('2026-12-17T00:00:00.000Z'),
  });

  await assert.doesNotReject(transaction.validate());
});

test('chat messages remain separate documents with ObjectId session references', () => {
  assert.equal(ChatSessionModel.schema.paths.userId?.instance, 'ObjectId');
  assert.equal(ChatMessageModel.schema.paths.sessionId?.instance, 'ObjectId');
  assert.ok(ChatMessageModel.schema.paths.content);
});
