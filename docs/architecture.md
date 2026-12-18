# Nemo AI architecture

## Workspace boundaries

- `apps/mobile` contains the Expo Router client. It calls the backend over HTTP and never connects directly to MongoDB or OpenAI.
- `services/backend` owns API validation, authentication, database access, and AI tool routing.
- `packages/shared` contains runtime schemas and types shared with the mobile client.

## Persistence

MongoDB Atlas is the primary database. The backend uses one reusable Mongoose connection; no workload-specific pool sizes or timeout overrides are set. Automatic index creation is disabled at runtime. Mongoose's declared model indexes are created explicitly with `npm run db:indexes`; this script does not call `syncIndexes()` or drop indexes.

Each user-owned document stores an immutable ObjectId `userId`. A verified Supabase Auth UUID is mapped to a MongoDB `User` document through its unique sparse `supabaseUserId` field. Protected handlers use the resulting MongoDB ObjectId from `request.auth.userId`, never a user ID supplied in request data. Queries for user-owned resources must include that authenticated `userId`; references such as categories and chat sessions must also be checked against the same owner.

Transactions, budgets, and savings-goal targets store INR as safe integer paise. Transaction queries are indexed by `(userId, transactionDate)` and `(userId, categoryId, transactionDate)`. Budget periods are normalized to the first day of a month and are unique per user/category/period.

Chat messages are separate documents from chat sessions because message histories grow without a fixed bound. Statements store file metadata and a private `storageObjectKey`; file bytes are kept in private Supabase Storage. Extracted statement rows are separate owner-scoped documents, so they remain pending review until the user explicitly confirms or rejects them.

## Authentication

Signup, login, logout, and password-reset requests use Supabase Auth from the mobile client. Native session persistence uses chunked Expo SecureStore values to avoid per-item platform limits, and Supabase refreshes access tokens while the app is active. The backend verifies each bearer token by calling Supabase Auth `getUser(token)`; it does not trust decoded JWT claims or client-provided IDs. `GET /api/auth/me` provisions a Mongo profile for a new Supabase identity and returns the local ObjectId. Transaction and dashboard APIs use this same verified identity.

Existing Mongo user documents and password hashes are retained. A Supabase identity is never auto-linked to an unlinked Mongo profile by matching email. A matching legacy profile returns `ACCOUNT_LINKING_REQUIRED` until a separately reviewed process can verify ownership and link it safely. This avoids transferring access to financial records based only on an email match.

## Financial onboarding and profile

`GET /api/profile`, `PATCH /api/profile`, and `POST /api/profile/onboarding` require a verified Supabase access token. Each handler derives its MongoDB user ObjectId from the authenticated request; strict Zod request schemas reject user IDs and other unknown fields. The optional onboarding subdocument is additive to existing User documents, so existing profiles require no destructive migration.

The mobile app loads onboarding state independently from the authentication identity profile and gates all dashboard routes until onboarding is complete. Its five steps save progress to the authenticated profile, resume from `currentStep`, and allow completed details to be reopened for editing. Completion requires personal details, monthly income/source/frequency, and at least one goal; expenses, commitments, and additional income remain optional. Rupee text is converted using `BigInt` decimal arithmetic and persisted as safe integer paise.

## Transactions

The authenticated transaction API exposes `GET /api/categories`, `GET /api/transactions`, `POST /api/transactions`, `PATCH /api/transactions/:id`, and `DELETE /api/transactions/:id`. The category endpoint idempotently inserts only missing defaults for the verified user, then returns that user's non-archived categories. Create and update operations require a category owned by the same user and matching the transaction kind. Every transaction read, update, and delete is scoped by the authenticated MongoDB ObjectId; a client-supplied owner ID is neither accepted nor used.

Amounts are validated as positive safe integer paise at the shared Zod boundary, service boundary, and Mongoose model. The mobile app converts rupee input using decimal strings and `BigInt`; it does not use floating-point arithmetic for conversions. Transaction dates are transmitted as UTC-midnight ISO values derived from the selected local calendar day. Date filters use `YYYY-MM-DD`, with the end date implemented as an exclusive next-day bound so the selected end day is inclusive. Queries support escaped case-insensitive description search, type/category/date filters, stable date ordering, and bounded pagination. The mobile client refreshes after successful writes and does not apply optimistic mutations.

## Dashboard and financial calculations

`GET /api/dashboard?month=YYYY-MM` returns the monthly summary, expense-category breakdown, budget progress, available goal targets, recent transactions, and a deterministic Nemo insight. `GET /api/dashboard/summary?month=YYYY-MM` returns the summary alone. Both routes require authentication; every database query is filtered by the verified user's MongoDB ObjectId. Month boundaries use UTC start-inclusive/end-exclusive dates. Monthly totals use MongoDB Decimal128 aggregation before converting to safe integer paise, preventing floating-point loss and rejecting totals outside JavaScript's safe integer range.

The current Transaction model has no pending/confirmation state. User-entered transactions are saved directly; statement-derived rows are kept separately until the user explicitly reviews every extracted row and confirms or rejects it. Only confirmed rows are then created as transactions, so every saved transaction is treated as confirmed. Recent transactions are the five latest saved records across all dates. Budget progress combines actual expense totals for the selected month with that month's saved budget limits. SavingsGoal documents store an aggregate `savedPaise` value initialized to zero for new goals; existing documents without this additive field read as zero without a data migration. Contributions are applied atomically to the user-owned goal, validate safe-integer bounds, and move status to completed when the target is reached. Contributions above target are allowed and the actual percentage can exceed 100%. Nemo returns milestones newly crossed at 25%, 50%, 75%, and 100%; these are supportive progress messages, not predictions. Nemo's insight is a deterministic summary derived from transaction totals and the largest expense category; it is not OpenAI output.

Budget APIs expose `GET/POST /api/budgets` and `PATCH/DELETE /api/budgets/:id`. The list accepts an optional `month=YYYY-MM` query and defaults to the current UTC month. Create/update accepts a verified user's active expense category, month, and positive safe integer-paise limit. The declared unique index `(userId, categoryId, periodStart)` prevents duplicate monthly category budgets. Each response calculates selected-month spending, remaining paise (negative when overspent), overspend amount, and an uncapped percentage using the same transaction aggregation as the dashboard.

Savings-goal APIs expose `GET/POST /api/goals`, `PATCH/DELETE /api/goals/:id`, plus `POST /api/goals/:id/contributions` for positive integer-paise additions. Contribution updates use a single MongoDB update pipeline filtered by both `_id` and authenticated `userId`, preventing lost updates under concurrent contributions. An addition that would exceed `Number.MAX_SAFE_INTEGER` is rejected. The detail screen supports editing the name, target, and optional date; deleting is confirmed in the UI. The UI clearly states that the aggregate is recorded by the user and is not a verified bank balance. Budget and goal deletion removes only the selected owned plan; transaction records remain untouched.

Safe-to-spend and available balance remain unavailable by design. The app has no verified account balance, opening balance, saved goal contributions, or dated upcoming obligations. In particular, onboarding's self-reported savings, monthly repayments, and free-text obligations are not treated as an account balance or precise remaining-period obligations. The API returns `null` for both amounts and an explanation; the mobile UI displays "Not available" rather than estimating from incomplete records. Safe-to-spend can be enabled only after reliable balance and planning data are available.

## Configuration and operations

Copy both environment templates. Set the Atlas URI in the backend `.env` and set the same Supabase project URL and publishable/anon key in the backend and mobile `.env` files. Never expose a Supabase `service_role` key. The optional statement-upload key `SUPABASE_SERVICE_ROLE_KEY` belongs only in the backend environment. The server validates configuration, connects to MongoDB before listening, and disconnects on shutdown. Database errors are surfaced; there is no success-shaped fallback when Atlas is unavailable.

`npm run db:indexes` creates model-declared indexes without removing existing indexes. `npm run db:seed:categories` requires `SEED_USER_ID` to identify an existing user and only inserts missing defaults. Neither script is run automatically.

## Nemo AI

The mobile app calls authenticated `POST /api/ai/chat`, `GET /api/ai/conversations`, `GET /api/ai/conversations/:id`, and `DELETE /api/ai/conversations/:id` routes. Chat sessions and messages are separate timestamped MongoDB documents. Every read, write, and delete is scoped by the verified user's MongoDB ObjectId; conversation IDs are validated as ObjectIds, and an inaccessible conversation returns 404.

OpenAI is an optional backend-only tool router configured with `OPENAI_API_KEY` and optional `OPENAI_MODEL`. If the key is absent, chat returns a clear 503. OpenAI receives the current user question and up to 12 recent prior user-authored prompts for context; prior assistant messages containing financial figures are excluded. The model can select only declared read-only tools, and all tool arguments are revalidated by Zod. Tool results and financial records are not sent back to OpenAI for answer generation. The backend formats answers from owner-scoped database calculations using integer paise, and persists the answer plus structured tool metadata. If the provider returns no relevant tool, only a short, validated clarification question can be returned.

Monthly income/expense and category totals use the existing dashboard aggregation, budgets use the same budget calculation service, and savings progress is derived from saved goals. Missing categories, budgets, goals, and recurring-transaction tracking are explicitly reported as unavailable instead of inferred. Purchase simulation subtracts a requested purchase from recorded monthly net cash flow, but cannot confirm affordability or imply an account balance; available balance and safe-to-spend remain unavailable. The mobile screen displays conversation history, new/continue chat, thinking, error/retry states, and the user-provided Nemo image.

## Bank statement processing

The authenticated statement API exposes `POST/GET /api/statements`, `GET /api/statements/:id`, `PATCH /api/statements/:id/transactions/:transactionId`, and `POST /api/statements/:id/import`. The API derives ownership from the verified Supabase identity for statement metadata, extracted rows, categories, and created transactions. The backend uploads PDF bytes to a generated per-user object key in a private Supabase Storage bucket using the backend-only service-role key; it does not create public/signed URLs or log statement contents. An already-public bucket is rejected.

Uploads are limited to 10 MiB and validated for PDF filename, MIME type, and PDF magic bytes. Processing uses Poppler (`pdfinfo`, `pdftotext`, and `pdftoppm`) plus Tesseract.js with the English language data bundled locally; statement bytes are not sent to OpenAI or a hosted OCR service. The processor allows up to 50 PDF pages, OCR on up to 20 scanned pages, and 2,000 extracted rows. The modular initial parser recognizes only explicit date, description/narration, debit/withdrawal, and credit/deposit table columns. Unsupported layouts and unreadable or ambiguous rows fail explicitly instead of importing partial or guessed data.

Extracted transactions are persisted as separate pending-review documents. The client can edit transaction date, integer-paise amount, description, kind, and owner-matched category, then explicitly confirm or reject each row. Duplicate detection is advisory and never suppresses a row automatically. The import endpoint refuses to run while any row remains pending and creates ordinary transactions only for confirmed rows. A unique source-row reference and retry lookup prevent creating the same transaction twice if an import response is retried. The mobile flow provides document selection, a selected-file preview, upload progress, processing status, row editing, review actions, and a separate import action.

Backend runtime setup requires Poppler utilities and a pre-created private Supabase Storage bucket. Set `SUPABASE_SERVICE_ROLE_KEY` only in the backend environment and set `STATEMENT_STORAGE_BUCKET` if using a bucket name other than `bank-statements`. No live cloud credentials, configured private bucket, or Android device/emulator were available for verification.

## Mobile design system

The mobile app defines light and dark color tokens in `apps/mobile/src/theme` and exposes the active theme through a React context. Expo Router keeps the authenticated area behind the existing auth guard and provides Home, Transactions, Budgets, Nemo AI, and Profile screens. Reusable controls and states live in `apps/mobile/src/components/ui`; the shared animated mascot remains view-based, while the AI chat uses the user-provided character image from mobile assets. Transactions provide server-backed CRUD, search, filtering, and pagination. Home shows monthly actuals, category bars, overspend warnings, saved budget limits, savings-goal progress, and a deterministic transaction insight; it reloads when focused so successful transaction changes are reflected. The Budgets tab supports month selection, category budget CRUD, goal creation, and saved progress. Goal details support editing, adding contributions, milestone messages, and confirmed deletion. AI chat loads prior conversations and supports starting and continuing owner-scoped sessions.

## Migration safety

The initial MongoDB migration inspection found no Supabase, Prisma, PostgreSQL, production database credentials, or existing data in this workspace. Supabase Auth was introduced later as the identity provider; MongoDB remains the application data store. No source database can be migrated from the repository, and no Atlas connection or data-changing operation was performed. Any later import or legacy-account linking requires a separately reviewed mapping, backup/restore plan, dry run, reconciliation, and explicit approval. See [BUILD_PROGRESS.md](./BUILD_PROGRESS.md).
