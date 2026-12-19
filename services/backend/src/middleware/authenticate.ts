import type { RequestHandler } from 'express';
import { AppError } from '../errors/app-error.js';
import type {
  AuthenticatedProfileResolver,
  AuthenticatedUser,
  AccessTokenVerifier,
} from '../auth/types.js';
import { resolveMongoUserProfile } from '../auth/user-profile.js';

export function requireAuthentication(
  verifyToken: AccessTokenVerifier,
  resolveProfile: AuthenticatedProfileResolver = resolveMongoUserProfile,
): RequestHandler {
  return async (request, _response, next) => {
    const authorization = request.get('authorization');
    const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];

    if (!token) {
      next(
        new AppError(
          401,
          'AUTHENTICATION_REQUIRED',
          'A valid bearer token is required.',
        ),
      );
      return;
    }

    try {
      const identity = await verifyToken(token);
      request.auth = await resolveProfile(identity);
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function authenticatedUser(
  request: Express.Request,
): AuthenticatedUser {
  if (!request.auth) {
    throw new AppError(
      401,
      'AUTHENTICATION_REQUIRED',
      'A valid bearer token is required.',
    );
  }

  return request.auth;
}
