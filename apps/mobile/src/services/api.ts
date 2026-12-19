import { Platform } from 'react-native';
import {
  authProfileResponseSchema,
  authSessionResponseSchema,
  aiChatRequestSchema,
  aiChatResponseSchema,
  aiConversationListResponseSchema,
  aiConversationResponseSchema,
  budgetCreateSchema,
  budgetListResponseSchema,
  budgetPatchSchema,
  budgetResponseSchema,
  dashboardMonthSchema,
  dashboardResponseSchema,
  dashboardSummaryResponseSchema,
  onboardingProgressRequestSchema,
  notificationPreferencesPatchSchema,
  notificationPreferencesResponseSchema,
  purchaseSimulationRequestSchema,
  purchaseSimulationResponseSchema,
  profilePatchSchema,
  profileResponseSchema,
  recurringTransactionsResponseSchema,
  savingsGoalContributionResponseSchema,
  savingsGoalContributionSchema,
  savingsGoalCreateSchema,
  savingsGoalListResponseSchema,
  savingsGoalPatchSchema,
  savingsGoalResponseSchema,
  statementDetailResponseSchema,
  statementImportResponseSchema,
  statementListResponseSchema,
  statementReviewPatchSchema,
  type StatementDetailResponse,
  type StatementImportResponse,
  type StatementListResponse,
  type StatementReviewPatch,
  categoryListResponseSchema,
  transactionCreateSchema,
  transactionListResponseSchema,
  transactionPatchSchema,
  transactionResponseSchema,
  type CategoryResponse,
  type DashboardMonth,
  type DashboardResponse,
  type DashboardSummary,
  type NotificationPreferences,
  type OnboardingProgressRequest,
  type ProfilePatch,
  type ProfileResponse,
  type TransactionCreate,
  type TransactionKind,
  type TransactionListQuery,
  type TransactionListResponse,
  type TransactionPatch,
  type TransactionResponse,
  type AuthProfile,
  type SignInInput,
  type SignUpInput,
  type AiChatResponse,
  type AiConversationListResponse,
  type AiConversationResponse,
  type BudgetCreate,
  type BudgetListResponse,
  type BudgetPatch,
  type BudgetResponse,
  type SavingsGoalContribution,
  type SavingsGoalContributionResponse,
  type SavingsGoalCreate,
  type SavingsGoalListResponse,
  type SavingsGoalPatch,
  type SavingsGoalResponse,
  type PurchaseSimulationRequest,
  type PurchaseSimulationResponse,
  type RecurringTransactionsResponse,
} from '@nemo/shared';
import { z } from 'zod';

const defaultApiUrl = Platform.select({
  android: 'http://10.0.2.2:4000/api',
  default: 'http://localhost:4000/api',
});

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || defaultApiUrl;

const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

async function authRequest(path: string, body?: unknown, accessToken?: string) {
  const response = await fetch(`${API_BASE_URL}/auth${path}`, {
    method: 'POST',
    headers: {
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const result: unknown = response.status === 204 ? undefined : await response.json();
  if (!response.ok) {
    const parsedError = apiErrorSchema.safeParse(result);
    throw new ApiRequestError(
      parsedError.success ? parsedError.data.error.message : `The API returned HTTP ${response.status}.`,
      response.status,
      parsedError.success ? parsedError.data.error.code : undefined,
    );
  }
  return result;
}

export async function createMongoAccount(input: SignUpInput) {
  return authSessionResponseSchema.parse(await authRequest('/signup', input));
}

export async function loginMongoAccount(input: SignInInput) {
  return authSessionResponseSchema.parse(await authRequest('/login', input));
}

export async function logoutMongoAccount(accessToken: string) {
  await authRequest('/logout', undefined, accessToken);
}

export async function requestMongoPasswordReset(email: string) {
  await authRequest('/password-reset/request', { email });
}

export async function confirmMongoPasswordReset(token: string, password: string) {
  await authRequest('/password-reset/confirm', { token, password });
}

export async function fetchAuthenticatedProfile(
  accessToken: string,
): Promise<AuthProfile> {
  const response = await fetch(`${API_BASE_URL}/auth/me`, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  const result: unknown = await response.json();

  if (!response.ok) {
    const parsedError = apiErrorSchema.safeParse(result);
    throw new ApiRequestError(
      parsedError.success
        ? parsedError.data.error.message
        : `The API returned HTTP ${response.status}.`,
      response.status,
      parsedError.success ? parsedError.data.error.code : undefined,
    );
  }

  return authProfileResponseSchema.parse(result).user;
}

async function authenticatedApiRequest(
  accessToken: string,
  path: string,
  method: 'GET' | 'PATCH' | 'POST' | 'DELETE',
  body?: unknown,
): Promise<unknown> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${accessToken}`,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const result: unknown =
    response.status === 204 ? undefined : await response.json();

  if (!response.ok) {
    const parsedError = apiErrorSchema.safeParse(result);
    throw new ApiRequestError(
      parsedError.success
        ? parsedError.data.error.message
        : `The API returned HTTP ${response.status}.`,
      response.status,
      parsedError.success ? parsedError.data.error.code : undefined,
    );
  }

  return result;
}

export async function fetchProfile(
  accessToken: string,
): Promise<ProfileResponse> {
  const result = await authenticatedApiRequest(
    accessToken,
    '/profile',
    'GET',
  );
  return profileResponseSchema.parse(result).profile;
}

export async function saveOnboardingProgress(
  accessToken: string,
  input: OnboardingProgressRequest,
): Promise<ProfileResponse> {
  const validatedInput = onboardingProgressRequestSchema.parse(input);
  const result = await authenticatedApiRequest(
    accessToken,
    '/profile/onboarding',
    'POST',
    validatedInput,
  );
  return profileResponseSchema.parse(result).profile;
}

export async function patchProfile(
  accessToken: string,
  input: ProfilePatch,
): Promise<ProfileResponse> {
  const validatedInput = profilePatchSchema.parse(input);
  const result = await authenticatedApiRequest(
    accessToken,
    '/profile',
    'PATCH',
    validatedInput,
  );
  return profileResponseSchema.parse(result).profile;
}

export async function fetchCategories(
  accessToken: string,
  kind?: TransactionKind,
): Promise<CategoryResponse[]> {
  const query = kind ? `?kind=${encodeURIComponent(kind)}` : '';
  const result = await authenticatedApiRequest(
    accessToken,
    `/categories${query}`,
    'GET',
  );
  return categoryListResponseSchema.parse(result).categories;
}

export async function fetchTransactions(
  accessToken: string,
  query: TransactionListQuery,
): Promise<TransactionListResponse> {
  const parameters = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) {
      parameters.set(key, String(value));
    }
  }
  const result = await authenticatedApiRequest(
    accessToken,
    `/transactions?${parameters.toString()}`,
    'GET',
  );
  return transactionListResponseSchema.parse(result);
}

export async function createTransaction(
  accessToken: string,
  input: TransactionCreate,
): Promise<TransactionResponse> {
  const validatedInput = transactionCreateSchema.parse(input);
  const result = await authenticatedApiRequest(
    accessToken,
    '/transactions',
    'POST',
    validatedInput,
  );
  return transactionResponseSchema.parse(result);
}

export async function updateTransaction(
  accessToken: string,
  id: string,
  input: TransactionPatch,
): Promise<TransactionResponse> {
  const validatedInput = transactionPatchSchema.parse(input);
  const result = await authenticatedApiRequest(
    accessToken,
    `/transactions/${encodeURIComponent(id)}`,
    'PATCH',
    validatedInput,
  );
  return transactionResponseSchema.parse(result);
}

export async function deleteTransaction(
  accessToken: string,
  id: string,
): Promise<void> {
  await authenticatedApiRequest(
    accessToken,
    `/transactions/${encodeURIComponent(id)}`,
    'DELETE',
  );
}

export async function fetchDashboard(
  accessToken: string,
  month: DashboardMonth,
): Promise<DashboardResponse> {
  const parsedMonth = dashboardMonthSchema.parse(month);
  const parameters = new URLSearchParams({ month: parsedMonth });
  const result = await authenticatedApiRequest(
    accessToken,
    `/dashboard?${parameters.toString()}`,
    'GET',
  );
  return dashboardResponseSchema.parse(result);
}

export async function fetchDashboardSummary(
  accessToken: string,
  month: DashboardMonth,
): Promise<DashboardSummary> {
  const parsedMonth = dashboardMonthSchema.parse(month);
  const parameters = new URLSearchParams({ month: parsedMonth });
  const result = await authenticatedApiRequest(
    accessToken,
    `/dashboard/summary?${parameters.toString()}`,
    'GET',
  );
  return dashboardSummaryResponseSchema.parse(result).summary;
}

export async function simulatePurchase(
  accessToken: string,
  input: PurchaseSimulationRequest,
): Promise<PurchaseSimulationResponse> {
  const validatedInput = purchaseSimulationRequestSchema.parse(input);
  const result = await authenticatedApiRequest(
    accessToken,
    '/simulator/purchase',
    'POST',
    validatedInput,
  );
  return purchaseSimulationResponseSchema.parse(result);
}

export async function fetchRecurringTransactions(
  accessToken: string,
): Promise<RecurringTransactionsResponse> {
  const result = await authenticatedApiRequest(
    accessToken,
    '/transactions/recurring',
    'GET',
  );
  return recurringTransactionsResponseSchema.parse(result);
}

export async function fetchNotificationPreferences(
  accessToken: string,
): Promise<NotificationPreferences> {
  const result = await authenticatedApiRequest(
    accessToken,
    '/notifications/preferences',
    'GET',
  );
  return notificationPreferencesResponseSchema.parse(result).preferences;
}

export async function updateNotificationPreferences(
  accessToken: string,
  input: Partial<NotificationPreferences>,
): Promise<NotificationPreferences> {
  const validatedInput = notificationPreferencesPatchSchema.parse(input);
  const result = await authenticatedApiRequest(
    accessToken,
    '/notifications/preferences',
    'PATCH',
    validatedInput,
  );
  return notificationPreferencesResponseSchema.parse(result).preferences;
}

export async function fetchBudgets(
  accessToken: string,
  month: DashboardMonth,
): Promise<BudgetListResponse> {
  const parsedMonth = dashboardMonthSchema.parse(month);
  const parameters = new URLSearchParams({ month: parsedMonth });
  const result = await authenticatedApiRequest(
    accessToken,
    `/budgets?${parameters.toString()}`,
    'GET',
  );
  return budgetListResponseSchema.parse(result);
}

export async function createBudget(
  accessToken: string,
  input: BudgetCreate,
): Promise<BudgetResponse> {
  const validatedInput = budgetCreateSchema.parse(input);
  const result = await authenticatedApiRequest(
    accessToken,
    '/budgets',
    'POST',
    validatedInput,
  );
  return budgetResponseSchema.parse(result);
}

export async function updateBudget(
  accessToken: string,
  id: string,
  input: BudgetPatch,
): Promise<BudgetResponse> {
  const validatedInput = budgetPatchSchema.parse(input);
  const result = await authenticatedApiRequest(
    accessToken,
    `/budgets/${encodeURIComponent(id)}`,
    'PATCH',
    validatedInput,
  );
  return budgetResponseSchema.parse(result);
}

export async function deleteBudget(
  accessToken: string,
  id: string,
): Promise<void> {
  await authenticatedApiRequest(
    accessToken,
    `/budgets/${encodeURIComponent(id)}`,
    'DELETE',
  );
}

export async function fetchSavingsGoals(
  accessToken: string,
): Promise<SavingsGoalListResponse> {
  const result = await authenticatedApiRequest(
    accessToken,
    '/goals',
    'GET',
  );
  return savingsGoalListResponseSchema.parse(result);
}

export async function createSavingsGoal(
  accessToken: string,
  input: SavingsGoalCreate,
): Promise<SavingsGoalResponse> {
  const validatedInput = savingsGoalCreateSchema.parse(input);
  const result = await authenticatedApiRequest(
    accessToken,
    '/goals',
    'POST',
    validatedInput,
  );
  return savingsGoalResponseSchema.parse(result);
}

export async function updateSavingsGoal(
  accessToken: string,
  id: string,
  input: SavingsGoalPatch,
): Promise<SavingsGoalResponse> {
  const validatedInput = savingsGoalPatchSchema.parse(input);
  const result = await authenticatedApiRequest(
    accessToken,
    `/goals/${encodeURIComponent(id)}`,
    'PATCH',
    validatedInput,
  );
  return savingsGoalResponseSchema.parse(result);
}

export async function addSavingsGoalContribution(
  accessToken: string,
  id: string,
  input: SavingsGoalContribution,
): Promise<SavingsGoalContributionResponse> {
  const validatedInput = savingsGoalContributionSchema.parse(input);
  const result = await authenticatedApiRequest(
    accessToken,
    `/goals/${encodeURIComponent(id)}/contributions`,
    'POST',
    validatedInput,
  );
  return savingsGoalContributionResponseSchema.parse(result);
}

export async function deleteSavingsGoal(
  accessToken: string,
  id: string,
): Promise<void> {
  await authenticatedApiRequest(
    accessToken,
    `/goals/${encodeURIComponent(id)}`,
    'DELETE',
  );
}

export async function sendAiChatMessage(
  accessToken: string,
  input: { message: string; conversationId?: string },
): Promise<AiChatResponse> {
  const validatedInput = aiChatRequestSchema.parse(input);
  const result = await authenticatedApiRequest(
    accessToken,
    '/ai/chat',
    'POST',
    validatedInput,
  );
  return aiChatResponseSchema.parse(result);
}

export async function fetchAiConversations(
  accessToken: string,
): Promise<AiConversationListResponse> {
  const result = await authenticatedApiRequest(
    accessToken,
    '/ai/conversations',
    'GET',
  );
  return aiConversationListResponseSchema.parse(result);
}

export async function fetchAiConversation(
  accessToken: string,
  id: string,
): Promise<AiConversationResponse> {
  const result = await authenticatedApiRequest(
    accessToken,
    `/ai/conversations/${encodeURIComponent(id)}`,
    'GET',
  );
  return aiConversationResponseSchema.parse(result);
}

export async function deleteAiConversation(
  accessToken: string,
  id: string,
): Promise<void> {
  await authenticatedApiRequest(
    accessToken,
    `/ai/conversations/${encodeURIComponent(id)}`,
    'DELETE',
  );
}

export async function uploadStatement(
  accessToken: string,
  file: Blob,
  fileName: string,
  onProgress: (progress: number) => void,
): Promise<StatementDetailResponse> {
  const form = new FormData();
  form.append('file', file, fileName);

  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', `${API_BASE_URL}/statements`);
    request.setRequestHeader('authorization', `Bearer ${accessToken}`);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };
    request.onerror = () => reject(new Error('Could not reach the backend.'));
    request.onload = () => {
      let result: unknown;
      try {
        result = JSON.parse(request.responseText);
      } catch {
        reject(
          new ApiRequestError(
            `The API returned HTTP ${request.status}.`,
            request.status,
          ),
        );
        return;
      }

      if (request.status < 200 || request.status >= 300) {
        const parsedError = apiErrorSchema.safeParse(result);
        reject(
          new ApiRequestError(
            parsedError.success
              ? parsedError.data.error.message
              : `The API returned HTTP ${request.status}.`,
            request.status,
            parsedError.success ? parsedError.data.error.code : undefined,
          ),
        );
        return;
      }

      try {
        resolve(statementDetailResponseSchema.parse(result));
      } catch (error) {
        reject(error);
      }
    };
    request.send(form);
  });
}

export async function fetchStatements(
  accessToken: string,
): Promise<StatementListResponse> {
  const result = await authenticatedApiRequest(
    accessToken,
    '/statements',
    'GET',
  );
  return statementListResponseSchema.parse(result);
}

export async function fetchStatement(
  accessToken: string,
  id: string,
): Promise<StatementDetailResponse> {
  const result = await authenticatedApiRequest(
    accessToken,
    `/statements/${encodeURIComponent(id)}`,
    'GET',
  );
  return statementDetailResponseSchema.parse(result);
}

export async function reviewStatementTransaction(
  accessToken: string,
  statementId: string,
  transactionId: string,
  input: StatementReviewPatch,
): Promise<StatementDetailResponse> {
  const validatedInput = statementReviewPatchSchema.parse(input);
  const result = await authenticatedApiRequest(
    accessToken,
    `/statements/${encodeURIComponent(statementId)}/transactions/${encodeURIComponent(transactionId)}`,
    'PATCH',
    validatedInput,
  );
  return statementDetailResponseSchema.parse(result);
}

export async function importStatement(
  accessToken: string,
  statementId: string,
): Promise<StatementImportResponse> {
  const result = await authenticatedApiRequest(
    accessToken,
    `/statements/${encodeURIComponent(statementId)}/import`,
    'POST',
  );
  return statementImportResponseSchema.parse(result);
}

export function apiErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 503) {
      return 'The backend is temporarily unavailable. Please try again.';
    }
    return error.message;
  }

  const message =
    error instanceof Error ? error.message : 'Something went wrong.';
  const normalized = message.toLowerCase();
  if (normalized.includes('failed to fetch') || normalized.includes('network')) {
    return 'Could not reach the backend. Check your connection and try again.';
  }
  return message;
}

export function authErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.code === 'ACCOUNT_LINKING_REQUIRED') {
      return 'A profile already exists for this email. Contact support to securely link it before signing in.';
    }
    if (error.status === 503) {
      return 'Authentication is temporarily unavailable. Please try again.';
    }
    return error.message;
  }

  const message =
    error instanceof Error ? error.message : 'Something went wrong.';
  const normalized = message.toLowerCase();

  if (normalized.includes('invalid login credentials')) {
    return 'Email or password is incorrect.';
  }
  if (
    normalized.includes('user already registered') ||
    normalized.includes('already been registered')
  ) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (normalized.includes('password should be at least')) {
    return 'Choose a longer password and try again.';
  }
  if (normalized.includes('failed to fetch') || normalized.includes('network')) {
    return 'Could not reach the authentication service. Check your connection and try again.';
  }

  return message;
}
