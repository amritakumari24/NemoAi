import { Router } from 'express';
import { authProfileResponseSchema } from '@nemo/shared';
import type {
  AuthenticatedProfileResolver,
  SupabaseTokenVerifier,
} from '../auth/types.js';
import {
  authenticatedUser,
  requireAuthentication,
} from '../middleware/authenticate.js';

export function createAuthRouter(
  verifyToken: SupabaseTokenVerifier,
  resolveProfile: AuthenticatedProfileResolver,
): Router {
  const router = Router();

  router.get(
    '/me',
    requireAuthentication(verifyToken, resolveProfile),
    (request, response) => {
      const user = authenticatedUser(request);
      response.json(
        authProfileResponseSchema.parse({
          user: {
            id: user.userId.toString(),
            email: user.email,
            displayName: user.displayName,
            createdAt: user.createdAt.toISOString(),
          },
        }),
      );
    },
  );

  return router;
}
