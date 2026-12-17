import mongoose from 'mongoose';

let connectionPromise: Promise<typeof mongoose> | undefined;

export function connectToDatabase(uri: string): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) {
    return Promise.resolve(mongoose);
  }

  if (connectionPromise) {
    return connectionPromise;
  }

  connectionPromise = mongoose
    .connect(uri, { autoIndex: false })
    .catch((error: unknown) => {
      connectionPromise = undefined;
      throw error;
    });

  return connectionPromise;
}

export async function disconnectFromDatabase(): Promise<void> {
  connectionPromise = undefined;
  await mongoose.disconnect();
}
