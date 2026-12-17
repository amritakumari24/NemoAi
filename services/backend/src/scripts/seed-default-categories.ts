import 'dotenv/config';

import { Types } from 'mongoose';
import { loadEnvironment } from '../config/env.js';
import { connectToDatabase, disconnectFromDatabase } from '../database/connection.js';
import { CategoryModel } from '../models/category.model.js';
import { UserModel } from '../models/user.model.js';

const defaultCategories = [
  { name: 'Salary', kind: 'income' },
  { name: 'Other income', kind: 'income' },
  { name: 'Food', kind: 'expense' },
  { name: 'Transport', kind: 'expense' },
  { name: 'Housing', kind: 'expense' },
  { name: 'Health', kind: 'expense' },
  { name: 'Shopping', kind: 'expense' },
] as const;

async function seedCategories(): Promise<void> {
  const environment = loadEnvironment();
  if (!environment.SEED_USER_ID) {
    throw new Error('Set SEED_USER_ID to an existing user ObjectId before seeding.');
  }

  const userId = new Types.ObjectId(environment.SEED_USER_ID);
  await connectToDatabase(environment.MONGODB_URI);

  try {
    const userExists = await UserModel.exists({ _id: userId });
    if (!userExists) {
      throw new Error('SEED_USER_ID does not identify an existing user.');
    }

    const results = await Promise.all(
      defaultCategories.map(({ name, kind }) =>
        CategoryModel.updateOne(
          { userId, name, kind },
          { $setOnInsert: { userId, name, kind } },
          { upsert: true, runValidators: true },
        ),
      ),
    );
    const insertedCount = results.reduce(
      (total, result) => total + result.upsertedCount,
      0,
    );
    console.info(`Category seed complete; added ${insertedCount} missing categories.`);
  } finally {
    await disconnectFromDatabase();
  }
}

void seedCategories().catch((error: unknown) => {
  console.error('Category seed failed. Existing data was not deleted.', error);
  process.exitCode = 1;
});
