import 'dotenv/config';

import { loadEnvironment } from '../config/env.js';
import { connectToDatabase, disconnectFromDatabase } from '../database/connection.js';
import {
  AuthSessionModel,
  BudgetModel,
  CategoryModel,
  ChatMessageModel,
  ChatSessionModel,
  NotificationPreferenceModel,
  PasswordResetModel,
  SavingsGoalModel,
  StatementModel,
  StatementExtractedTransactionModel,
  TransactionModel,
  UserModel,
} from '../models/index.js';

async function createDeclaredIndexes(): Promise<void> {
  const environment = loadEnvironment();
  await connectToDatabase(environment.MONGODB_URI);

  try {
    await Promise.all([
      AuthSessionModel.createIndexes(),
      UserModel.createIndexes(),
      CategoryModel.createIndexes(),
      TransactionModel.createIndexes(),
      BudgetModel.createIndexes(),
      SavingsGoalModel.createIndexes(),
      StatementModel.createIndexes(),
      StatementExtractedTransactionModel.createIndexes(),
      ChatSessionModel.createIndexes(),
      ChatMessageModel.createIndexes(),
      NotificationPreferenceModel.createIndexes(),
      PasswordResetModel.createIndexes(),
    ]);
    console.info('Declared MongoDB indexes are present.');
  } finally {
    await disconnectFromDatabase();
  }
}

void createDeclaredIndexes().catch((error: unknown) => {
  console.error('Index creation failed. No indexes were dropped.', error);
  process.exitCode = 1;
});
