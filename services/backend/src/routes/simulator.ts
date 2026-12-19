import { Router } from 'express';
import type {
  AuthenticatedProfileResolver,
  AccessTokenVerifier,
} from '../auth/types.js';
import {
  authenticatedUser,
  requireAuthentication,
} from '../middleware/authenticate.js';
import type { PurchaseSimulationService } from '../simulator/purchase-simulation-service.js';

export function createSimulatorRouter(
  verifyToken: AccessTokenVerifier,
  resolveProfile: AuthenticatedProfileResolver,
  simulationService: PurchaseSimulationService,
): Router {
  const router = Router();
  router.use(requireAuthentication(verifyToken, resolveProfile));

  router.post('/purchase', async (request, response) => {
    const user = authenticatedUser(request);
    response.json(await simulationService.simulate(user.userId, request.body));
  });

  return router;
}
