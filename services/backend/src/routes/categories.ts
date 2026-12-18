import { Router } from 'express';
import { z } from 'zod';
import { transactionKindSchema } from '@nemo/shared';
import type {
  AuthenticatedProfileResolver,
  SupabaseTokenVerifier,
} from '../auth/types.js';
import {
  authenticatedUser,
  requireAuthentication,
} from '../middleware/authenticate.js';
import type { TransactionService } from '../transactions/transaction-service.js';

const categoryListQuerySchema = z
  .object({ kind: transactionKindSchema.optional() })
  .strict();

export function createCategoriesRouter(
  verifyToken: SupabaseTokenVerifier,
  resolveProfile: AuthenticatedProfileResolver,
  transactionService: TransactionService,
): Router {
  const router = Router();
  router.use(requireAuthentication(verifyToken, resolveProfile));

  router.get('/', async (request, response) => {
    const user = authenticatedUser(request);
    const { kind } = categoryListQuerySchema.parse(request.query);
    response.json(await transactionService.listCategories(user.userId, kind));
  });

  return router;
}
