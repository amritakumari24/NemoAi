import { Router } from 'express';
import type {
  AuthenticatedProfileResolver,
  SupabaseTokenVerifier,
} from '../auth/types.js';
import {
  authenticatedUser,
  requireAuthentication,
} from '../middleware/authenticate.js';
import type { DashboardService } from '../dashboard/dashboard-service.js';

export function createDashboardRouter(
  verifyToken: SupabaseTokenVerifier,
  resolveProfile: AuthenticatedProfileResolver,
  dashboardService: DashboardService,
): Router {
  const router = Router();
  router.use(requireAuthentication(verifyToken, resolveProfile));

  router.get('/summary', async (request, response) => {
    const user = authenticatedUser(request);
    response.json({
      summary: await dashboardService.getSummary(user.userId, request.query),
    });
  });

  router.get('/', async (request, response) => {
    const user = authenticatedUser(request);
    response.json(
      await dashboardService.getDashboard(user.userId, request.query),
    );
  });

  return router;
}
