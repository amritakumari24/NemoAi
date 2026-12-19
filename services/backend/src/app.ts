import cors from 'cors';
import express from 'express';
import { healthResponseSchema } from '@nemo/shared';
import type {
  AuthenticatedProfileResolver,
  AccessTokenVerifier,
} from './auth/types.js';
import { resolveMongoUserProfile } from './auth/user-profile.js';
import { createMongoAuth, verifyMongoAccessToken } from './auth/mongo-auth.js';
import type { AppEnvironment } from './config/env.js';
import { errorHandler, notFoundHandler } from './errors/error-handler.js';
import { createRateLimit } from './middleware/rate-limit.js';
import { createAuthRouter } from './routes/auth.js';
import { createAiRouter } from './routes/ai.js';
import { createBudgetsRouter } from './routes/budgets.js';
import { createCategoriesRouter } from './routes/categories.js';
import { createDashboardRouter } from './routes/dashboard.js';
import { createGoalsRouter } from './routes/goals.js';
import { createProfileRouter } from './routes/profile.js';
import { createTransactionsRouter } from './routes/transactions.js';
import { createStatementsRouter } from './routes/statements.js';
import { createSimulatorRouter } from './routes/simulator.js';
import { createNotificationsRouter } from './routes/notifications.js';
import {
  createBudgetService,
  type BudgetService,
} from './budgets/budget-service.js';
import {
  mongoBudgetRepository,
  type BudgetRepository,
} from './budgets/budget-repository.js';
import {
  createGoalService,
  type GoalService,
} from './goals/goal-service.js';
import {
  mongoGoalRepository,
  type GoalRepository,
} from './goals/goal-repository.js';
import {
  createDashboardService,
  type DashboardService,
} from './dashboard/dashboard-service.js';
import {
  mongoDashboardRepository,
  type DashboardRepository,
} from './dashboard/dashboard-repository.js';
import {
  createTransactionService,
  type TransactionService,
} from './transactions/transaction-service.js';
import {
  mongoTransactionRepository,
  type TransactionRepository,
} from './transactions/transaction-repository.js';
import {
  createRecurringTransactionService,
  type RecurringTransactionService,
} from './transactions/recurring-transaction-service.js';
import {
  createProfileService,
  type ProfileService,
} from './profile/profile-service.js';
import {
  mongoProfileRepository,
  type ProfileRepository,
} from './profile/profile-repository.js';
import {
  createAiService,
  type AiService,
} from './ai/ai-service.js';
import { mongoAiRepository, type AiRepository } from './ai/ai-repository.js';
import {
  createOpenAiToolRouter,
  type AiToolRouter,
} from './ai/openai-tool-router.js';
import {
  createStatementService,
  type StatementService,
} from './statements/statement-service.js';
import {
  mongoStatementRepository,
  type StatementRepository,
} from './statements/statement-repository.js';
import {
  createDefaultStatementProcessor,
  type StatementProcessor,
} from './statements/statement-processor.js';
import {
  createMongoStatementStorage,
  type StatementStorage,
} from './statements/statement-storage.js';
import {
  createPurchaseSimulationService,
  type PurchaseSimulationService,
} from './simulator/purchase-simulation-service.js';
import {
  createNotificationPreferenceService,
  type NotificationPreferenceService,
} from './notifications/notification-preference-service.js';
import {
  mongoNotificationPreferenceRepository,
  type NotificationPreferenceRepository,
} from './notifications/notification-preference-repository.js';

export interface AppAuthDependencies {
  verifyAccessToken?: AccessTokenVerifier;
  authService?: ReturnType<typeof createMongoAuth>;
  resolveProfile?: AuthenticatedProfileResolver;
  profileRepository?: ProfileRepository;
  profileService?: ProfileService;
  transactionRepository?: TransactionRepository;
  transactionService?: TransactionService;
  recurringTransactionService?: RecurringTransactionService;
  dashboardRepository?: DashboardRepository;
  dashboardService?: DashboardService;
  budgetRepository?: BudgetRepository;
  budgetService?: BudgetService;
  goalRepository?: GoalRepository;
  goalService?: GoalService;
  aiRepository?: AiRepository;
  aiService?: AiService;
  aiToolRouter?: AiToolRouter;
  statementRepository?: StatementRepository;
  statementStorage?: StatementStorage | null;
  statementProcessor?: StatementProcessor;
  statementService?: StatementService;
  purchaseSimulationService?: PurchaseSimulationService;
  notificationPreferenceRepository?: NotificationPreferenceRepository;
  notificationPreferenceService?: NotificationPreferenceService;
}

export function createApp(
  environment: AppEnvironment,
  authDependencies: AppAuthDependencies = {},
) {
  const app = express();
  const verifyToken =
    authDependencies.verifyAccessToken ??
    ((token: string) => verifyMongoAccessToken(token, environment));
  const authService = authDependencies.authService ?? createMongoAuth(environment);
  const resolveProfile =
    authDependencies.resolveProfile ?? resolveMongoUserProfile;
  const profileService =
    authDependencies.profileService ??
    createProfileService(
      authDependencies.profileRepository ?? mongoProfileRepository,
    );
  const transactionRepository =
    authDependencies.transactionRepository ?? mongoTransactionRepository;
  const transactionService =
    authDependencies.transactionService ??
    createTransactionService(transactionRepository);
  const recurringTransactionService =
    authDependencies.recurringTransactionService ??
    createRecurringTransactionService(transactionRepository, transactionService);
  const dashboardRepository =
    authDependencies.dashboardRepository ?? mongoDashboardRepository;
  const dashboardService =
    authDependencies.dashboardService ??
    createDashboardService(dashboardRepository);
  const budgetService =
    authDependencies.budgetService ??
    createBudgetService(
      authDependencies.budgetRepository ?? mongoBudgetRepository,
      dashboardRepository,
    );
  const goalService =
    authDependencies.goalService ??
    createGoalService(authDependencies.goalRepository ?? mongoGoalRepository);
  const aiService =
    authDependencies.aiService ??
    createAiService(
    authDependencies.aiRepository ?? mongoAiRepository,
    authDependencies.aiToolRouter ??
      createOpenAiToolRouter(environment),
    );
  const statementService =
    authDependencies.statementService ??
    createStatementService(
    authDependencies.statementRepository ?? mongoStatementRepository,
    authDependencies.statementStorage ??
      createMongoStatementStorage(),
    authDependencies.statementProcessor ?? createDefaultStatementProcessor(),
    );
  const purchaseSimulationService =
    authDependencies.purchaseSimulationService ??
    createPurchaseSimulationService(dashboardService, transactionService);
  const notificationPreferenceService =
    authDependencies.notificationPreferenceService ??
    createNotificationPreferenceService(
      authDependencies.notificationPreferenceRepository ??
        mongoNotificationPreferenceRepository,
    );

  app.disable('x-powered-by');
  app.use(cors({ origin: environment.CORS_ORIGIN }));
  app.use(
    '/api',
    createRateLimit({
      limit: environment.NODE_ENV === 'test' ? 10_000 : 180,
      windowMs: 60_000,
    }),
  );
  app.use('/api/auth/signup', createRateLimit({ limit: 5, windowMs: 60 * 60_000 }));
  app.use('/api/auth/login', createRateLimit({ limit: 10, windowMs: 15 * 60_000 }));
  app.use('/api/auth/password-reset', createRateLimit({ limit: 5, windowMs: 60 * 60_000 }));
  app.use(
    '/api/ai/chat',
    createRateLimit({
      limit: environment.NODE_ENV === 'test' ? 10_000 : 20,
      windowMs: 60_000,
      message: 'Nemo AI is receiving too many requests. Please wait a minute.',
    }),
  );
  app.use(
    '/api/statements',
    createRateLimit({
      limit: environment.NODE_ENV === 'test' ? 10_000 : 5,
      windowMs: 60 * 60_000,
      onlyPost: true,
      message: 'Too many statement uploads. Please try again later.',
    }),
  );
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_request, response) => {
    response.json(
      healthResponseSchema.parse({
        status: 'ok',
        service: 'nemo-ai-backend',
      }),
    );
  });

  app.use('/api/auth', createAuthRouter(verifyToken, resolveProfile, authService));
  app.use(
    '/api/profile',
    createProfileRouter(verifyToken, resolveProfile, profileService),
  );
  app.use(
    '/api/categories',
    createCategoriesRouter(verifyToken, resolveProfile, transactionService),
  );
  app.use(
    '/api/transactions',
    createTransactionsRouter(
      verifyToken,
      resolveProfile,
      transactionService,
      recurringTransactionService,
    ),
  );
  app.use(
    '/api/dashboard',
    createDashboardRouter(verifyToken, resolveProfile, dashboardService),
  );
  app.use(
    '/api/budgets',
    createBudgetsRouter(verifyToken, resolveProfile, budgetService),
  );
  app.use(
    '/api/goals',
    createGoalsRouter(verifyToken, resolveProfile, goalService),
  );
  app.use('/api/ai', createAiRouter(verifyToken, resolveProfile, aiService));
  app.use(
    '/api/statements',
    createStatementsRouter(verifyToken, resolveProfile, {
      service: statementService,
    }),
  );
  app.use(
    '/api/simulator',
    createSimulatorRouter(
      verifyToken,
      resolveProfile,
      purchaseSimulationService,
    ),
  );
  app.use(
    '/api/notifications',
    createNotificationsRouter(
      verifyToken,
      resolveProfile,
      notificationPreferenceService,
    ),
  );
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
