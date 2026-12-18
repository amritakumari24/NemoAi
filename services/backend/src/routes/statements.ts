import multer from 'multer';
import { Router } from 'express';
import type {
  AuthenticatedProfileResolver,
  SupabaseTokenVerifier,
} from '../auth/types.js';
import {
  authenticatedUser,
  requireAuthentication,
} from '../middleware/authenticate.js';
import { AppError } from '../errors/app-error.js';
import {
  createStatementService,
  maximumStatementFileBytes,
  type StatementService,
} from '../statements/statement-service.js';
import {
  createDefaultStatementProcessor,
  type StatementProcessor,
} from '../statements/statement-processor.js';
import {
  mongoStatementRepository,
  type StatementRepository,
} from '../statements/statement-repository.js';
import {
  createSupabaseStatementStorage,
  type StatementStorage,
} from '../statements/statement-storage.js';
import type { AppEnvironment } from '../config/env.js';

const statementFileUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: maximumStatementFileBytes,
    files: 1,
    fields: 0,
    parts: 1,
  },
  fileFilter: (_request, file, callback) => {
    if (
      file.mimetype !== 'application/pdf' ||
      !file.originalname.toLowerCase().endsWith('.pdf')
    ) {
      callback(
        new AppError(
          415,
          'STATEMENT_FILE_TYPE_INVALID',
          'Only PDF statement files are supported.',
        ),
      );
      return;
    }
    callback(null, true);
  },
});

export interface StatementRouteDependencies {
  repository?: StatementRepository;
  storage?: StatementStorage | null;
  processor?: StatementProcessor;
  service?: StatementService;
}

export function createStatementsRouter(
  verifyToken: SupabaseTokenVerifier,
  resolveProfile: AuthenticatedProfileResolver,
  environment: AppEnvironment,
  dependencies: StatementRouteDependencies = {},
): Router {
  const router = Router();
  const service =
    dependencies.service ??
    createStatementService(
      dependencies.repository ?? mongoStatementRepository,
      dependencies.storage ??
        createSupabaseStatementStorage(environment),
      dependencies.processor ?? createDefaultStatementProcessor(),
    );

  router.use(requireAuthentication(verifyToken, resolveProfile));

  router.get('/', async (request, response) => {
    const user = authenticatedUser(request);
    response.json(await service.list(user.userId));
  });

  router.post(
    '/',
    statementFileUpload.single('file'),
    async (request, response) => {
      const user = authenticatedUser(request);
      if (!request.file) {
        throw new AppError(
          400,
          'STATEMENT_FILE_REQUIRED',
          'Choose one PDF statement file to upload.',
        );
      }
      response.status(201).json(
        await service.upload(user.userId, {
          originalName: request.file.originalname,
          mimeType: request.file.mimetype,
          size: request.file.size,
          buffer: request.file.buffer,
        }),
      );
    },
  );

  router.get('/:id', async (request, response) => {
    const user = authenticatedUser(request);
    response.json(await service.get(user.userId, request.params.id!));
  });

  router.patch(
    '/:id/transactions/:transactionId',
    async (request, response) => {
      const user = authenticatedUser(request);
      response.json(
        await service.reviewTransaction(
          user.userId,
          request.params.id!,
          request.params.transactionId!,
          request.body,
        ),
      );
    },
  );

  router.post('/:id/import', async (request, response) => {
    const user = authenticatedUser(request);
    response.json(
      await service.importConfirmed(user.userId, request.params.id!),
    );
  });

  return router;
}
