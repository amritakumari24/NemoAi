# Nemo AI API

Base URL: `http://localhost:4000/api` (replace with the deployed backend URL on a device).

Except `GET /health`, all routes require `Authorization: Bearer <Supabase access token>`. User identity is resolved from the verified token; request bodies cannot select an owner. Monetary values are integer paise. JSON validation errors use `{ "error": { "code", "message", "details?" } }`.

## Routes

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Public health check |
| GET | `/auth/me` | Resolve the signed-in profile |
| GET, PATCH | `/profile` | Read or edit the signed-in profile |
| POST | `/profile/onboarding` | Save onboarding progress or completion |
| GET | `/categories?kind=expense\|income` | List the owner's categories |
| GET | `/transactions` | Filtered, paginated transaction list |
| POST | `/transactions` | Create transaction |
| PATCH, DELETE | `/transactions/:id` | Update or delete transaction |
| GET | `/transactions/recurring` | Evidence-based recurring expense candidates |
| GET | `/dashboard?month=YYYY-MM` | Monthly dashboard |
| GET | `/dashboard/summary?month=YYYY-MM` | Monthly totals |
| GET, POST | `/budgets` | List or create monthly category budgets |
| PATCH, DELETE | `/budgets/:id` | Update or delete budget |
| GET, POST | `/goals` | List or create savings goals |
| POST | `/goals/:id/contributions` | Record a contribution |
| PATCH, DELETE | `/goals/:id` | Update or delete goal |
| POST | `/ai/chat` | Ask Nemo using read-only financial tools |
| GET | `/ai/conversations` | List conversations |
| GET, DELETE | `/ai/conversations/:id` | Read or delete conversation |
| GET, POST | `/statements` | List or upload a PDF for review |
| GET | `/statements/:id` | Read extraction and review state |
| PATCH | `/statements/:id/transactions/:transactionId` | Confirm, reject, or correct an extracted row |
| POST | `/statements/:id/import` | Import only explicitly confirmed rows |
| POST | `/simulator/purchase` | Simulate a hypothetical purchase |
| GET, PATCH | `/notifications/preferences` | Read or update local notification preferences |

Transaction lists accept `page`, `limit`, `type`, `categoryId`, `from`, `to`, and `search`; page size is capped by the server. Dates use `YYYY-MM-DD`, and date-range end values are inclusive. Monthly endpoints accept `month=YYYY-MM`. Mutating endpoints return the saved representation (or `204` for deletion); creates return `201`.

Statement upload is multipart form data with one `file` field, PDF only, maximum 10 MiB. Statement endpoints require backend private Supabase Storage configuration. AI chat returns `503` until a backend OpenAI key is configured. Rate limits are 180 API requests/minute per process, 20 AI chat requests/minute, and 5 statement upload requests/hour. Multi-instance deployments need a shared gateway limiter.

Request schemas are defined in `packages/shared/src/index.ts` and route modules under `services/backend/src/routes/`. Error responses do not include raw database or provider messages.
