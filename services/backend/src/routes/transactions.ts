import { Router } from 'express';
import {
  transactionCreateSchema,
  transactionPatchSchema,
} from '@nemo/shared';
import type {
  AuthenticatedProfileResolver,
  AccessTokenVerifier,
} from '../auth/types.js';
import {
  authenticatedUser,
  requireAuthentication,
} from '../middleware/authenticate.js';
import type { TransactionService } from '../transactions/transaction-service.js';
import type { RecurringTransactionService } from '../transactions/recurring-transaction-service.js';

export function createTransactionsRouter(
  verifyToken: AccessTokenVerifier,
  resolveProfile: AuthenticatedProfileResolver,
  transactionService: TransactionService,
  recurringTransactionService: RecurringTransactionService,
): Router {
  const router = Router();
  router.use(requireAuthentication(verifyToken, resolveProfile));

  router.get('/recurring', async (request, response) => {
    const user = authenticatedUser(request);
    response.json(await recurringTransactionService.list(user.userId));
  });

  router.get('/', async (request, response) => {
    const user = authenticatedUser(request);
    response.json(
      await transactionService.list(user.userId, request.query),
    );
  });

  router.post('/', async (request, response) => {
    const user = authenticatedUser(request);
    const input = transactionCreateSchema.parse(request.body);
    response.status(201).json(
      await transactionService.create(user.userId, input),
    );
  });

  router.patch('/:id', async (request, response) => {
    const user = authenticatedUser(request);
    const input = transactionPatchSchema.parse(request.body);
    response.json(
      await transactionService.update(user.userId, request.params.id!, input),
    );
  });

  router.delete('/:id', async (request, response) => {
    const user = authenticatedUser(request);
    await transactionService.remove(user.userId, request.params.id!);
    response.status(204).end();
  });

  return router;
}
