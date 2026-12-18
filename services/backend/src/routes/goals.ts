import { Router } from 'express';
import {
  savingsGoalContributionSchema,
  savingsGoalCreateSchema,
  savingsGoalPatchSchema,
} from '@nemo/shared';
import type {
  AuthenticatedProfileResolver,
  SupabaseTokenVerifier,
} from '../auth/types.js';
import {
  authenticatedUser,
  requireAuthentication,
} from '../middleware/authenticate.js';
import type { GoalService } from '../goals/goal-service.js';

export function createGoalsRouter(
  verifyToken: SupabaseTokenVerifier,
  resolveProfile: AuthenticatedProfileResolver,
  goalService: GoalService,
): Router {
  const router = Router();
  router.use(requireAuthentication(verifyToken, resolveProfile));

  router.get('/', async (request, response) => {
    const user = authenticatedUser(request);
    response.json(await goalService.list(user.userId));
  });

  router.post('/', async (request, response) => {
    const user = authenticatedUser(request);
    const input = savingsGoalCreateSchema.parse(request.body);
    response.status(201).json(await goalService.create(user.userId, input));
  });

  router.post('/:id/contributions', async (request, response) => {
    const user = authenticatedUser(request);
    const input = savingsGoalContributionSchema.parse(request.body);
    response.status(201).json(
      await goalService.contribute(user.userId, request.params.id!, input),
    );
  });

  router.patch('/:id', async (request, response) => {
    const user = authenticatedUser(request);
    const input = savingsGoalPatchSchema.parse(request.body);
    response.json(
      await goalService.update(user.userId, request.params.id!, input),
    );
  });

  router.delete('/:id', async (request, response) => {
    const user = authenticatedUser(request);
    await goalService.remove(user.userId, request.params.id!);
    response.status(204).end();
  });

  return router;
}
