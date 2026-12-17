import mongoose from 'mongoose';
import type { Model, Schema } from 'mongoose';

export function getOrCreateModel<T>(
  name: string,
  schema: Schema<T>,
): Model<T> {
  const cachedModel = mongoose.models[name] as Model<T> | undefined;
  return cachedModel ?? mongoose.model<T>(name, schema);
}
