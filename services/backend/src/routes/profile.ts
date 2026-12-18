import { Router } from 'express';
import {
  onboardingProgressRequestSchema,
  profilePatchSchema,
} from '@nemo/shared';
import type {
  AuthenticatedProfileResolver,
  SupabaseTokenVerifier,
} from '../auth/types.js';
import {
  authenticatedUser,
  requireAuthentication,
} from '../middleware/authenticate.js';
import type { ProfileService } from '../profile/profile-service.js';

export function createProfileRouter(
  verifyToken: SupabaseTokenVerifier,
  resolveProfile: AuthenticatedProfileResolver,
  profileService: ProfileService,
): Router {
  const router = Router();
  router.use(requireAuthentication(verifyToken, resolveProfile));

  router.get('/', async (request, response) => {
    const user = authenticatedUser(request);
    response.json({ profile: await profileService.get(user.userId) });
  });

  router.patch('/', async (request, response) => {
    const user = authenticatedUser(request);
    const input = profilePatchSchema.parse(request.body);
    response.json({ profile: await profileService.patch(user.userId, input) });
  });

  router.post('/onboarding', async (request, response) => {
    const user = authenticatedUser(request);
    const input = onboardingProgressRequestSchema.parse(request.body);
    response.json({
      profile: await profileService.saveOnboarding(user.userId, input),
    });
  });

  return router;
}
