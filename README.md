# Nemo AI

Nemo AI is an Android-first personal finance companion. This repository is an npm-workspaces monorepo containing an Expo mobile client, an Express API, and shared contracts.

## Technology

- Mobile: React Native, Expo, TypeScript, Expo Router
- Backend: Node.js, Express, TypeScript
- Database: MongoDB Atlas with Mongoose
- Authentication: Supabase Auth; the backend verifies Supabase access tokens and maps the verified identity to a MongoDB user profile
- Shared contracts: TypeScript and Zod

## Development progress

- [x] Inspect the project and establish this checklist
- [x] Create npm workspaces for the mobile app, backend, and shared package
- [x] Configure shared TypeScript and ESLint conventions
- [x] Create the Expo Router welcome screen and backend health connection
- [x] Create the Express TypeScript backend and `/api/health`
- [x] Add environment templates, root scripts, and setup instructions
- [x] Add Mongoose models, MongoDB connection handling, and safe database scripts
- [x] Add Supabase Auth screens, secure session persistence, and backend token verification
- [x] Build the Nemo design system, themes, mascot, and authenticated navigation
- [x] Add protected profile APIs and resumable financial onboarding
- [x] Add owner-scoped transaction and category APIs with mobile CRUD, search, and filters
- [x] Add the transaction-backed monthly dashboard and financial summaries
- [x] Implement owner-scoped monthly budgets and savings goals with persistent contributions
- [x] Implement private statement uploads, explicit transaction review, and confirmed-only imports
- [x] Implement owner-scoped Nemo AI chat and financial tools
- [x] Add focused model, authentication, and API tests

Development is incremental: complete and verify one chunk at a time. Do not start the next chunk until explicitly instructed.

## Engineering requirements

- Use strict TypeScript and keep frontend, backend, database, and business logic separated.
- Validate API inputs with Zod; keep Supabase service-role credentials, database credentials, and future OpenAI API keys on the backend.
- Store INR financial amounts as integer paise. Derive financial figures from database records.
- Derive user identity from verified authentication, never from a client-supplied user ID.
- Enforce ownership checks for every user-owned resource.
- Preserve existing user data; use additive MongoDB schema/index changes and explicitly approved data migrations.
- Include appropriate loading, empty, error, and success states. Do not present fake functionality as complete.

## Prerequisites

- Node.js 22.13 or newer (the repository pins the Node 22 release line in `.nvmrc`)
- npm
- For Android emulator builds: Android Studio with the Android SDK and an emulator configured

The current development environment has Node.js 20.20.0, npm 11.21.1, Git 2.43.0, Java 21, and ADB 34.0.4. Android SDK environment variables, `sdkmanager`, `avdmanager`, and the Android emulator are not configured. Install/use Node 22 before running the Expo SDK 58 project. A physical Android device with Expo Go can be used without a local emulator.

## Setup

From the repository root:

```sh
nvm install
nvm use
npm install
cp services/backend/.env.example services/backend/.env
cp apps/mobile/.env.example apps/mobile/.env
```

Configure both environment files before starting the app:

- Set `MONGODB_URI` to the intended Atlas cluster URI (or a local MongoDB URI for local development).
- Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in both the backend and mobile `.env` files using the same Supabase project.
- For statement uploads, set backend-only `SUPABASE_SERVICE_ROLE_KEY` and create a **private** Storage bucket named by `STATEMENT_STORAGE_BUCKET` (default: `bank-statements`). Never put the service-role key in the mobile environment or commit it.
- Use only the project's publishable/anon key in the mobile app. Never put a Supabase `service_role` key in either app or commit environment files.
- Enable email/password sign-in in Supabase Auth. Set the desired email-confirmation and password-reset redirect behavior in the Supabase project.

Create model-declared indexes explicitly before using a new database:

```sh
npm run db:indexes
```

The mobile API URL template targets the Android emulator host (`10.0.2.2`). For a physical device, replace it with the development machine's LAN address. For web, use `http://localhost:4000/api`.

## Run

Start the backend in one terminal:

```sh
npm run dev:backend
```

Verify the health endpoint:

```sh
curl http://localhost:4000/api/health
```

Start Expo in another terminal:

```sh
npm run dev:mobile
```

The app starts with Supabase-backed login/signup. On successful sign-in, the backend verifies the access token with Supabase Auth and returns the MongoDB profile from `GET /api/auth/me`. Native sessions are persisted in bounded chunks using Expo SecureStore; web uses browser local storage. Configure Supabase's Site URL and password-reset email settings for your desired recovery redirect. The authenticated area contains Home, Transactions, Budgets, Nemo AI, and Profile routes. The Home screen retains the backend health check and displays the monthly financial dashboard. Design-system components use the Nemo light/dark palettes, with a custom animated mascot and empty states that do not invent financial data. Budget management and savings goals are available in the Budgets tab. Nemo AI chat uses the provided Nemo character image and owner-scoped backend calculations.

New accounts are routed through a five-step financial onboarding flow before the authenticated dashboard is available. The required completion fields are full name, age range, occupation, employment status, monthly income, income source, payment frequency, and at least one financial goal. Expenses, commitments, and additional income are optional. Progress is saved to the signed-in user's MongoDB profile and resumes at its last step; completed details can be edited from Profile. The protected backend endpoints are `GET /api/profile`, `PATCH /api/profile`, and `POST /api/profile/onboarding`. User identity is always derived from the verified Supabase token, never from request data. Monetary inputs are converted from rupees to safe integer paise using decimal-string arithmetic.

The Transactions tab supports income and expense creation, editing, detail view, confirmed deletion, category selection, description search, type/category/date-range filters, and paginated results. Its authenticated APIs are `GET /api/categories`, `GET /api/transactions`, `POST /api/transactions`, `PATCH /api/transactions/:id`, and `DELETE /api/transactions/:id`. The backend validates every request, checks category and transaction ownership against the verified user, and stores positive amounts as safe integer paise. Transaction dates are calendar-day values normalized to UTC midnight; date-range end dates are inclusive. Default categories are added idempotently for the authenticated user without overwriting existing categories. Mutations refresh the list after server success rather than using optimistic updates.

The Transactions screen links to an authenticated statement-import flow backed by `POST/GET /api/statements`, `GET /api/statements/:id`, `PATCH /api/statements/:id/transactions/:transactionId`, and `POST /api/statements/:id/import`. The mobile app uses Expo Document Picker, previews the selected PDF, reports upload progress, and lets the user correct each extracted date, amount, description, type, and category. Every extracted row must be explicitly confirmed or rejected before the separate import action is enabled; only confirmed rows become ordinary transactions. Possible duplicates are warnings, not silent import decisions. Uploads require the backend service-role key and a private Supabase Storage bucket. Install Poppler utilities (`pdfinfo`, `pdftotext`, `pdftoppm`) on the backend host for PDF extraction and scanned-page rendering; OCR uses the locally bundled English Tesseract data. The implementation accepts PDFs up to 10 MiB and 50 pages, OCRs at most 20 scanned pages, and extracts up to 2,000 rows. Its modular initial parser supports table layouts with explicit date, description/narration, debit/withdrawal, and credit/deposit columns. Unsupported layouts and unreadable rows fail explicitly instead of guessing. Statement content is not sent to OpenAI, and no public or signed file URL is returned.

The Home dashboard reads the selected month through `GET /api/dashboard?month=YYYY-MM`; `GET /api/dashboard/summary?month=YYYY-MM` returns just the summary. Monthly income, expenses, category spending, and net cash flow are actual sums of saved transaction records. Budget progress compares recorded expense totals with saved monthly budget limits. Transactions are created directly by the user or imported only after explicit statement-row review; there is no pending transaction state, so every saved transaction is treated as confirmed. Recent transactions are the latest five saved records across all dates. Nemo's insight is a deterministic rule-based summary, not an OpenAI-generated statement.

The Budgets tab provides owner-scoped monthly category budgets through `GET/POST /api/budgets` and `PATCH/DELETE /api/budgets/:id`. Spending, remaining amounts, overspend, and percentage progress are calculated from the selected month's saved expense transactions. Each user can have one budget per expense category and month. The tab also manages savings goals through `GET/POST /api/goals` and `PATCH/DELETE /api/goals/:id`; `POST /api/goals/:id/contributions` records a positive integer-paise contribution atomically. Goal progress can exceed 100% because contributions above the target are allowed; recorded progress is not capped or described as a verified account balance. The goal detail screen celebrates newly crossed 25%, 50%, 75%, and 100% milestones.

Nemo AI provides authenticated `POST /api/ai/chat`, `GET /api/ai/conversations`, `GET /api/ai/conversations/:id`, and `DELETE /api/ai/conversations/:id` endpoints. Configure `OPENAI_API_KEY` in the backend environment (optionally set `OPENAI_MODEL`) to enable the chat; without it, the API reports a clear 503 and does not pretend the feature succeeded. The OpenAI integration is backend-only and selects from validated read-only tools. Exact financial answers are formatted by backend calculations from the signed-in user's MongoDB records; tool results are not sent back to OpenAI to generate the numbers. Context sent for routing includes the current user question and recent prior user-authored prompts, not prior assistant financial answers. Purchase simulation reports a change to recorded monthly cash flow and explicitly cannot confirm affordability because Nemo has no verified bank balance. Recurring transactions are reported as unavailable until the app tracks them. Conversations are stored in owner-scoped chat-session/message documents. The AI screen includes conversation history, new/continue chat, loading, errors, retry, and the supplied Nemo character asset.

Available balance and safe-to-spend are shown as unavailable. There is no verified account balance or dated upcoming-obligation source. The dashboard does not treat monthly net cash flow or onboarding's self-reported savings/repayment figures as a bank balance or a reliable safe-to-spend estimate. Goal contributions are shown as user-recorded saved amounts, not independently verified funds.

Run checks and builds with:

```sh
npm run typecheck
npm test
npm run lint
npm run build
```

### MongoDB operations

The backend connects to MongoDB before listening. Schema indexes are declared in Mongoose models and can be created without dropping existing indexes:

```sh
npm run db:indexes
```

Default categories are inserted only for an existing user and only when missing. Set `SEED_USER_ID` in the backend environment, then explicitly run:

```sh
npm run db:seed:categories
```

Neither script runs automatically. The seed script does not delete or overwrite user data. No Atlas credentials are included in this repository.

Signup, login, logout, and password-reset requests use the Supabase Auth client from the mobile app. The bearer-token-protected `GET /api/auth/me` endpoint resolves the local MongoDB ObjectId from Supabase's verified user response and never trusts a client-supplied user ID. Transaction, budget, savings-goal, and AI conversation APIs use the same verified identity and owner-scoped MongoDB queries. OpenAI credentials are only read by the backend and are not included in the mobile bundle.

Existing MongoDB user documents and their legacy password hashes are retained. The app does not automatically attach an existing profile merely because a Supabase account has the same email; that sign-in is blocked with `ACCOUNT_LINKING_REQUIRED` until an explicit, separately reviewed account-linking process is implemented. No live Atlas data or Supabase project was available for end-to-end account testing.

No Supabase, Prisma, PostgreSQL, or existing database configuration/data was found during the migration inspection. This foundation therefore does not transfer or modify an existing database. See [docs/architecture.md](./docs/architecture.md) and [docs/BUILD_PROGRESS.md](./docs/BUILD_PROGRESS.md) for the architecture and safe migration plan.
