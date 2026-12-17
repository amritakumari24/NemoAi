import { Schema, Types } from 'mongoose';
import { getOrCreateModel } from './model-cache.js';

export type CategoryKind = 'income' | 'expense';

export interface CategoryFields {
  userId: Types.ObjectId;
  name: string;
  kind: CategoryKind;
  color?: string;
  isArchived: boolean;
}

const categorySchema = new Schema<CategoryFields>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 50 },
    kind: { type: String, required: true, enum: ['income', 'expense'] },
    color: { type: String, match: /^#[\da-fA-F]{6}$/ },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true, strict: 'throw' },
);

categorySchema.index({ userId: 1, kind: 1, name: 1 }, { unique: true });

export const CategoryModel = getOrCreateModel<CategoryFields>(
  'Category',
  categorySchema,
);
