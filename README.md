# Nemo AI

Nemo AI is an Android-first personal finance companion. This repository is an npm-workspaces monorepo containing an Expo mobile client, an Express API, and shared contracts.

## Hackathon submission status

The source passes TypeScript checks, ESLint, all 45 automated tests, Expo Doctor, the web export, and Android JavaScript bundling on Node 22.24.0. A signed/unsigned native APK or AAB has **not** been built: the local Gradle distribution download timed out, and this workspace has no Expo project link, EAS token, or configured mobile/backend `.env` files. Configure MongoDB, a strong backend signing secret, SMTP reset-mail settings, and the backend URL; link the intended Expo project and complete the Android build/install smoke test before treating this as ready to submit. The security review also found three moderate advisories in Expo's transitive `minimatch` dependency; see [the audit report](docs/CHUNK12_REPORT.md).

## Technology

- Mobile: React Native, Expo, TypeScript, Expo Router
- Backend: Node.js, Express, TypeScript
- Database: MongoDB Atlas with Mongoose
- Authentication: backend-issued signed access tokens; password hashes and revocable sessions are stored in MongoDB
- File storage: MongoDB GridFS for statement PDFs
- Shared contracts: TypeScript and Zod

MongoDB Atlas is the application's only database. User accounts, password hashes, sessions, transactions, budgets, savings goals, statement metadata and files, notification preferences, and AI conversations all use MongoDB/Mongoose/GridFS. The app has no Supabase, PostgreSQL, Prisma, SQL, or other database integration.

## Development progress

- [x] Inspect the project and establish this checklist
- [x] Create npm workspaces for the mobile app, backend, and shared package
- [x] Configure shared TypeScript and ESLint conventions
- [x] Create the Expo Router welcome screen and backend health connection
- [x] Create the Express TypeScript backend and `/api/health`
- [x] Add environment templates, root scripts, and setup instructions
- [x] Add Mongoose models, MongoDB connection handling, and safe database scripts
- [x] Add MongoDB-backed signup/login, secure session persistence, password reset, and signed-token verification
- [x] Build the Nemo design system, themes, mascot, and authenticated navigation
- [x] Add protected profile APIs and resumable financial onboarding
- [x] Add owner-scoped transaction and category APIs with mobile CRUD, search, and filters
- [x] Add the transaction-backed monthly dashboard and financial summaries
- [x] Implement owner-scoped monthly budgets and savings goals with persistent contributions
- [x] Implement private statement uploads, explicit transaction review, and confirmed-only imports
- [x] Implement owner-scoped Nemo AI chat and financial tools
- [x] Add voice drafts, purchase simulation, recurring-expense insights, local notifications, and contextual feedback
- [x] Add focused model, authentication, and API tests

Development is incremental: complete and verify one chunk at a time. Do not start the next chunk until explicitly instructed.

## Engineering requirements

- Use strict TypeScript and keep frontend, backend, database, and business logic separated.
- Validate API inputs with Zod; keep MongoDB credentials, token-signing secrets, SMTP credentials, and OpenAI keys on the backend.
- Store INR financial amounts as integer paise. Derive financial figures from database records.
- Derive user identity from verified authentication, never from a client-supplied user ID.
- Enforce ownership checks for every user-owned resource.
- Preserve existing user data; use additive MongoDB schema/index changes and explicitly approved data migrations.
- Include appropriate loading, empty, error, and success states. Do not present fake functionality as complete.

## Prerequisites

- Node.js 22.13 or newer (the repository pins the Node 22 release line in `.nvmrc`)
- npm
- For Android emulator builds: Android Studio with the Android SDK and an emulator configured

Expo SDK 58 requires Node.js 22.13 or newer. Use the version in `.nvmrc` for checks and builds. Native Android compilation additionally needs Android SDK platform/build tools, Gradle distribution access, and Java 21; EAS cloud builds need an Expo account and linked EAS project.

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
- Set `MONGODB_URI` and a randomly generated `AUTH_JWT_SECRET` (at least 32 characters) in the backend `.env`. MongoDB stores application data, password hashes, sessions, and statement files in GridFS.
- For password recovery, configure `SMTP_HOST`, `SMTP_PORT`, `MAIL_FROM`, and, when required by the mail server, `SMTP_USER` and `SMTP_PASSWORD`. The reset link scheme defaults to `nemoai://forgot-password`.
- The mobile `.env` only needs `EXPO_PUBLIC_API_URL`; no auth-provider keys are used in the client.
- `OPENAI_API_KEY` is optional and enables Nemo AI; keep it backend-only.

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

The app signs up and logs in through Mongo-backed `/api/auth` endpoints. The backend hashes passwords with scrypt, issues signed access tokens, and stores revocable sessions in MongoDB. Native sessions use Expo SecureStore; web uses browser local storage. Password reset uses a one-time MongoDB token and configured SMTP delivery. The authenticated area contains Home, Transactions, Budgets, Nemo AI, and Profile routes. The Home screen retains the backend health check and displays the monthly financial dashboard. Design-system components use the Nemo light/dark palettes, with a custom animated mascot and empty states that do not invent financial data. Budget management and savings goals are available in the Budgets tab. Nemo AI chat uses the provided Nemo character image and owner-scoped backend calculations.

New accounts are routed through a five-step financial onboarding flow before the authenticated dashboard is available. The required completion fields are full name, age range, occupation, employment status, monthly income, income source, payment frequency, and at least one financial goal. Expenses, commitments, and additional income are optional. Progress is saved to the signed-in user's MongoDB profile and resumes at its last step; completed details can be edited from Profile. The protected backend endpoints are `GET /api/profile`, `PATCH /api/profile`, and `POST /api/profile/onboarding`. User identity is always derived from the verified backend token and MongoDB account, never from request data. Monetary inputs are converted from rupees to safe integer paise using decimal-string arithmetic.

The Transactions tab supports income and expense creation, editing, detail view, confirmed deletion, category selection, description search, type/category/date-range filters, and paginated results. Its authenticated APIs are `GET /api/categories`, `GET /api/transactions`, `POST /api/transactions`, `PATCH /api/transactions/:id`, and `DELETE /api/transactions/:id`. The backend validates every request, checks category and transaction ownership against the verified user, and stores positive amounts as safe integer paise. Transaction dates are calendar-day values normalized to UTC midnight; date-range end dates are inclusive. Default categories are added idempotently for the authenticated user without overwriting existing categories. Mutations refresh the list after server success rather than using optimistic updates.

The Transactions screen links to an authenticated statement-import flow backed by `POST/GET /api/statements`, `GET /api/statements/:id`, `PATCH /api/statements/:id/transactions/:transactionId`, and `POST /api/statements/:id/import`. The mobile app uses Expo Document Picker, previews the selected PDF, reports upload progress, and lets the user correct each extracted date, amount, description, type, and category. Every extracted row must be explicitly confirmed or rejected before the separate import action is enabled; only confirmed rows become ordinary transactions. Possible duplicates are warnings, not silent import decisions. Uploaded PDFs are stored in MongoDB GridFS and are accessible only through authenticated, owner-scoped statement APIs. Install Poppler utilities (`pdfinfo`, `pdftotext`, `pdftoppm`) on the backend host for PDF extraction and scanned-page rendering; OCR uses the locally bundled English Tesseract data. The implementation accepts PDFs up to 10 MiB and 50 pages, OCRs at most 20 scanned pages, and extracts up to 2,000 rows. Its modular initial parser supports table layouts with explicit date, description/narration, debit/withdrawal, and credit/deposit columns. Unsupported layouts and unreadable rows fail explicitly instead of guessing. Statement content is not sent to OpenAI, and no public or signed file URL is returned.

The Home dashboard reads the selected month through `GET /api/dashboard?month=YYYY-MM`; `GET /api/dashboard/summary?month=YYYY-MM` returns just the summary. Monthly income, expenses, category spending, and net cash flow are actual sums of saved transaction records. Budget progress compares recorded expense totals with saved monthly budget limits. Transactions are created directly by the user or imported only after explicit statement-row review; there is no pending transaction state, so every saved transaction is treated as confirmed. Recent transactions are the latest five saved records across all dates. Nemo's insight is a deterministic rule-based summary, not an OpenAI-generated statement.

The Budgets tab provides owner-scoped monthly category budgets through `GET/POST /api/budgets` and `PATCH/DELETE /api/budgets/:id`. Spending, remaining amounts, overspend, and percentage progress are calculated from the selected month's saved expense transactions. Each user can have one budget per expense category and month. The tab also manages savings goals through `GET/POST /api/goals` and `PATCH/DELETE /api/goals/:id`; `POST /api/goals/:id/contributions` records a positive integer-paise contribution atomically. Goal progress can exceed 100% because contributions above the target are allowed; recorded progress is not capped or described as a verified account balance. The goal detail screen celebrates newly crossed 25%, 50%, 75%, and 100% milestones.

Nemo AI provides authenticated `POST /api/ai/chat`, `GET /api/ai/conversations`, `GET /api/ai/conversations/:id`, and `DELETE /api/ai/conversations/:id` endpoints. Configure `OPENAI_API_KEY` in the backend environment (optionally set `OPENAI_MODEL`) to enable the chat; without it, the API reports a clear 503 and does not pretend the feature succeeded. The OpenAI integration is backend-only and selects from validated read-only tools. Exact financial answers are formatted by backend calculations from the signed-in user's MongoDB records; tool results are not sent back to OpenAI to generate the numbers. Context sent for routing includes the current user question and recent prior user-authored prompts, not prior assistant financial answers. Conversations are stored in owner-scoped chat-session/message documents. The AI screen includes conversation history, new/continue chat, loading, errors, retry, and the supplied Nemo character asset.

Chunk 11 adds authenticated `POST /api/simulator/purchase`, `GET /api/transactions/recurring`, and `GET/PATCH /api/notifications/preferences`. Purchase scenarios use integer paise and return recorded monthly cash flow, optional user-entered funds estimates, budget impact, and hypothetical goal impact without changing saved records or claiming a verified balance. Recurrence is a possibility inferred only from at least three owner-scoped expense observations, consistent weekly/monthly timing, and amounts within 10%; it does not assert an active subscription or predict future charges. Voice input is opt-in and fills a draft; users must still send an AI prompt or save a transaction. The app does not persist audio, though the device speech-recognition service may process it under its own policy. Notifications are opt-in and device-local (no remote push/email); schedules cover budget/savings reminders and monthly summaries, with budget-crossing alerts checked after current-month transaction saves and confirmed statement imports. Haptics and Nemo expressions provide contextual feedback without blocking interaction.

Available balance and safe-to-spend are shown as unavailable. There is no verified account balance or dated upcoming-obligation source. The dashboard does not treat monthly net cash flow or onboarding's self-reported savings/repayment figures as a bank balance or a reliable safe-to-spend estimate. Goal contributions are shown as user-recorded saved amounts, not independently verified funds.

Run checks and builds with:

```sh
npm run typecheck
npm test
npm run lint
npm run build
```

`npm run build` validates the backend and exports the Expo web bundle. To validate the Android JavaScript bundle separately, run `npm exec --workspace @nemo/mobile -- expo export --platform android`. A native APK/AAB build additionally requires a supported Node.js release (22.13 or newer) and Android build tooling or an EAS build configuration.

### Android demonstration APK

The EAS `preview` profile creates an internal distribution APK. Configure `EXPO_PUBLIC_API_URL` for the EAS `preview` environment and configure the backend MongoDB, `AUTH_JWT_SECRET`, SMTP settings, and optional `OPENAI_API_KEY` in the backend deployment. No Supabase configuration is needed.

```sh
nvm install 22
nvm use 22
npm ci
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile preview
```

For a store submission bundle, use `npx eas-cli@latest build --platform android --profile production` after configuring the `production` EAS environment and Android signing credentials.

EAS prints a build page and APK link when its cloud build completes. Download the APK on an Android device, allow installation from the browser/files app when prompted, and open Nemo. Configure the backend to be reachable from the device over HTTPS; `10.0.2.2` only targets a backend on the Android emulator host. For a local build, install Android Studio/SDK and run `npx eas-cli@latest build --platform android --profile preview --local` on a supported host.

No built APK is checked into this repository. An EAS account, build credentials, real environment configuration, and completion of the remote build are required to produce the installable artifact. See [the API reference](docs/API.md) and [Chunk 12 verification, audit, and demo report](docs/CHUNK12_REPORT.md) for route details, executed test results, security findings, limitations, and demo steps.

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

Signup, login, logout, and password reset use the Mongo-backed auth API. `GET /api/auth/me` verifies the signed token and checks its session in MongoDB. Every user-owned API scopes records to the authenticated MongoDB ObjectId. OpenAI credentials are backend-only.

Existing MongoDB records are retained. Legacy bcrypt password hashes are verified and upgraded to scrypt on successful login. Accounts created only through the former external auth provider have no Mongo password hash; users must request a password reset to the email already on that Mongo profile. Reset mail requires SMTP configuration. Legacy provider IDs are no longer used for authentication.

See [docs/architecture.md](./docs/architecture.md) and [docs/BUILD_PROGRESS.md](./docs/BUILD_PROGRESS.md) for the MongoDB-only architecture and migration notes.
