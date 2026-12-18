import { Router } from 'express';
import { aiChatRequestSchema } from '@nemo/shared';
import type {
  AuthenticatedProfileResolver,
  SupabaseTokenVerifier,
} from '../auth/types.js';
import {
  authenticatedUser,
  requireAuthentication,
} from '../middleware/authenticate.js';
import type { AiService } from '../ai/ai-service.js';

export function createAiRouter(
  verifyToken: SupabaseTokenVerifier,
  resolveProfile: AuthenticatedProfileResolver,
  aiService: AiService,
): Router {
  const router = Router();
  router.use(requireAuthentication(verifyToken, resolveProfile));

  router.post('/chat', async (request, response) => {
    const user = authenticatedUser(request);
    const input = aiChatRequestSchema.parse(request.body);
    response.status(201).json(await aiService.chat(user.userId, input));
  });

  router.get('/conversations', async (request, response) => {
    const user = authenticatedUser(request);
    response.json(await aiService.listConversations(user.userId));
  });

  router.get('/conversations/:id', async (request, response) => {
    const user = authenticatedUser(request);
    response.json(
      await aiService.getConversation(user.userId, request.params.id!),
    );
  });

  router.delete('/conversations/:id', async (request, response) => {
    const user = authenticatedUser(request);
    await aiService.deleteConversation(user.userId, request.params.id!);
    response.status(204).end();
  });

  return router;
}
