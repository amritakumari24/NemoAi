import mongoose from 'mongoose';
import { AppError } from '../errors/app-error.js';

export interface StatementStorage {
  uploadObject(key: string, content: Buffer): Promise<void>;
  removeObject(key: string): Promise<void>;
}

function bucket(): mongoose.mongo.GridFSBucket {
  const database = mongoose.connection.db;
  if (!database) {
    throw new AppError(503, 'DATABASE_UNAVAILABLE', 'MongoDB is not connected.');
  }
  return new mongoose.mongo.GridFSBucket(database, { bucketName: 'statementFiles' });
}

export function createMongoStatementStorage(): StatementStorage {
  return {
    uploadObject(key, content) {
      return new Promise((resolve, reject) => {
        const upload = bucket().openUploadStream(key, {
          metadata: { purpose: 'bank-statement', contentType: 'application/pdf' },
        });
        upload.once('error', () => reject(new AppError(
          503,
          'STATEMENT_STORAGE_FAILED',
          'Nemo could not securely store this statement.',
        )));
        upload.once('finish', () => resolve());
        upload.end(content);
      });
    },

    async removeObject(key) {
      const activeBucket = bucket();
      const files = await activeBucket.find({ filename: key }).toArray();
      await Promise.all(files.map((file) => activeBucket.delete(file._id)));
    },
  };
}
