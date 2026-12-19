import { Router } from 'express';
import { authProfileResponseSchema } from '@nemo/shared';
import type {
  AuthenticatedProfileResolver,
  AccessTokenVerifier,
} from '../auth/types.js';
import {
  authenticatedUser,
  requireAuthentication,
} from '../middleware/authenticate.js';
import type { createMongoAuth } from '../auth/mongo-auth.js';

export function createAuthRouter(
  verifyToken: AccessTokenVerifier,
  resolveProfile: AuthenticatedProfileResolver,
  authService: ReturnType<typeof createMongoAuth>,
): Router {
  const router = Router();

  router.post('/signup', async (request, response) => {
    response.status(201).json(await authService.signUp(request.body));
  });

  router.post('/login', async (request, response) => {
    response.json(await authService.signIn(request.body));
  });

  router.post('/password-reset/request', async (request, response) => {
    await authService.requestPasswordReset(request.body);
    response.json({ message: 'If this account exists, reset instructions have been sent.' });
  });

  router.post('/password-reset/confirm', async (request, response) => {
    await authService.resetPassword(request.body);
    response.status(204).end();
  });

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

  router.post(
    '/logout',
    requireAuthentication(verifyToken, resolveProfile),
    async (request, response) => {
      await authService.signOut(authenticatedUser(request).userId);
      response.status(204).end();
    },
  );

  return router;
}
