import { Router } from 'express';
import type {
  AuthenticatedProfileResolver,
  AccessTokenVerifier,
} from '../auth/types.js';
import {
  authenticatedUser,
  requireAuthentication,
} from '../middleware/authenticate.js';
import type { NotificationPreferenceService } from '../notifications/notification-preference-service.js';

export function createNotificationsRouter(
  verifyToken: AccessTokenVerifier,
  resolveProfile: AuthenticatedProfileResolver,
  preferenceService: NotificationPreferenceService,
): Router {
  const router = Router();
  router.use(requireAuthentication(verifyToken, resolveProfile));

  router.get('/preferences', async (request, response) => {
    const user = authenticatedUser(request);
    response.json(await preferenceService.get(user.userId));
  });

  router.patch('/preferences', async (request, response) => {
    const user = authenticatedUser(request);
    response.json(
      await preferenceService.update(user.userId, request.body),
    );
  });

  return router;
}
