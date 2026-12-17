import cors from 'cors';
import express from 'express';
import { healthResponseSchema } from '@nemo/shared';
import type {
  AuthenticatedProfileResolver,
  SupabaseTokenVerifier,
} from './auth/types.js';
import { resolveMongoUserProfile } from './auth/user-profile.js';
import { createSupabaseAccessTokenVerifier } from './auth/supabase-token.js';
import type { AppEnvironment } from './config/env.js';
import { errorHandler, notFoundHandler } from './errors/error-handler.js';
import { createAuthRouter } from './routes/auth.js';
import { createProfileRouter } from './routes/profile.js';
import {
  createProfileService,
  type ProfileService,
} from './profile/profile-service.js';
import {
  mongoProfileRepository,
  type ProfileRepository,
} from './profile/profile-repository.js';

export interface AppAuthDependencies {
  verifySupabaseToken?: SupabaseTokenVerifier;
  resolveProfile?: AuthenticatedProfileResolver;
  profileRepository?: ProfileRepository;
  profileService?: ProfileService;
}

export function createApp(
  environment: AppEnvironment,
  authDependencies: AppAuthDependencies = {},
) {
  const app = express();
  const verifyToken =
    authDependencies.verifySupabaseToken ??
    createSupabaseAccessTokenVerifier(environment);
  const resolveProfile =
    authDependencies.resolveProfile ?? resolveMongoUserProfile;
  const profileService =
    authDependencies.profileService ??
    createProfileService(
      authDependencies.profileRepository ?? mongoProfileRepository,
    );

  app.disable('x-powered-by');
  app.use(cors({ origin: environment.CORS_ORIGIN }));
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_request, response) => {
    response.json(
      healthResponseSchema.parse({
        status: 'ok',
        service: 'nemo-ai-backend',
      }),
    );
  });

  app.use('/api/auth', createAuthRouter(verifyToken, resolveProfile));
  app.use(
    '/api/profile',
    createProfileRouter(verifyToken, resolveProfile, profileService),
  );
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
