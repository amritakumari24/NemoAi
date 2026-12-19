# Nemo AI Build Progress and MongoDB Migration Record

## Inspection findings

- At the original MongoDB migration inspection, the backend had only `GET /api/health`.
- At that time, no Supabase, Prisma, PostgreSQL, or MongoDB packages, connection strings, models, migrations, repositories, or database APIs were found in the application manifests or source.
- The original inspection found no installed database packages.
- No production database credentials or user data are present in this workspace.

The MongoDB change was a new persistence foundation, not a transfer from an existing Supabase/PostgreSQL database. No Atlas connection or data-changing database command was run during that migration.

## Safe implementation plan

1. Add Mongoose and validate the Atlas URI before starting the API.
2. Define strict Mongoose schemas using MongoDB ObjectIds, user ownership fields, integer-paise amount validators, and query-supporting indexes.
3. Keep unbounded chat messages in their own collection; store statement object metadata rather than embedding file contents.
4. The initial implementation used custom password/JWT authentication. Chunk 3 replaces that mechanism with Supabase Auth; the backend verifies access tokens through Supabase and maps the verified Supabase UUID to a MongoDB user profile.
5. Keep the current health endpoint public and unchanged. Add only authentication/profile endpoints; do not introduce unrelated finance CRUD behavior.
6. Make seed operations idempotent and insert-only. Require an existing user for user-owned seed categories. Provide a separate index-creation script that creates declared indexes without dropping or synchronizing away existing indexes.
7. Add focused tests for model validation, paise constraints, Supabase token verification, ownership identity derivation, and the health endpoint without requiring live Atlas or Supabase services.
8. Document local/Atlas configuration, safe operational steps, and the fact that real data transfer requires an explicitly supplied source and a separately approved migration.

## Assumptions and safety constraints

- This is a new, long-running Node API with unknown traffic and cluster capacity. Mongoose/driver pool defaults are retained; no arbitrary pool sizes or timeouts are configured.
- `ChatSession` and `ChatMessage` are separate because message history can grow without a fixed bound.
- Statements contain metadata and an object-storage key only; file storage/upload behavior is not introduced here.
- Never run `dropDatabase`, `drop`, `deleteMany`, `syncIndexes`, or a destructive migration as part of setup or seeding.
- Seed and index scripts require explicit execution by an operator against the intended database. No seed script runs automatically on server startup.

## Progress

- [x] Inspect dependencies, source, configuration, and existing APIs
- [x] Record non-destructive migration plan
- [x] Add MongoDB configuration and connection lifecycle
- [x] Add all nine Mongoose models and declared indexes
- [x] Add MongoDB ownership model and user APIs
- [x] Add idempotent seed/index scripts
- [x] Add focused tests and update documentation
- [x] Run typecheck, tests, lint, and builds

## Chunk 3 — Authentication

- [x] Inspect custom JWT authentication, user schema, mobile routes, dependencies, and configuration
- [x] Replace backend JWT issuance and password login with Supabase Auth token verification
- [x] Preserve legacy MongoDB user documents and password hashes; add a unique sparse Supabase identity mapping
- [x] Reject email-only automatic linking of existing Mongo profiles
- [x] Add mobile login, signup, password-reset request, secure native session storage, and protected Expo Router groups
- [x] Add authenticated `/api/auth/me`, input validation, loading/error states, password visibility, and logout
- [x] Update environment templates, README, and architecture documentation
- [x] Run TypeScript checks, tests, lint, and web build
- [ ] Verify a live signup/login/session/logout flow against a configured Supabase project

## Chunk 4 — Nemo Design System

- [x] Inspect authenticated navigation, existing auth UI, mobile dependencies, and design constraints
- [x] Add the specified dark/light theme palettes and app-wide theme context
- [x] Add reusable buttons, cards, headers, inputs, transaction row, feedback states, modal, toggle, and progress bar
- [x] Add a custom Nemo mascot with six expressions and non-blocking animation
- [x] Add authenticated Home, Transactions, Budgets, Nemo AI, and Profile navigation while retaining the backend health check and logout
- [x] Run TypeScript checks, tests, lint, and web build
- [x] Verify light and dark presentation in the 390 × 844 web preview
- [x] Update README and architecture documentation
- [ ] Verify authenticated tab interactions in the browser; this needs a configured Supabase project/session

## Chunk 4 validation

- `npm run typecheck` passed for mobile, backend, and shared workspaces.
- `npm test` passed: 2 mobile storage tests and 13 backend tests.
- `npm run lint` passed.
- `npm run build` passed for shared, backend, and Expo web export.
- Expo web rendered the light and dark authentication UI at a 390 × 844 viewport. Expo Router generated the five authenticated route bundles successfully.
- A live authenticated browser session was not available because `apps/mobile/.env` has no Supabase project configuration. The authenticated screens and bottom navigation therefore could not be exercised interactively in the browser; they remain protected by the existing auth guard.
- No new runtime dependencies were added. Nemo is a custom view-based mascot; its native-driver animation is decorative and has `pointerEvents="none"`.

## Chunk 5 — Financial Onboarding

- [x] Confirm the minimum required completion fields with the user
- [x] Add shared strict Zod contracts and optional User onboarding data without modifying existing documents
- [x] Add token-protected `GET /api/profile`, `PATCH /api/profile`, and `POST /api/profile/onboarding`
- [x] Derive ownership only from the verified Supabase identity and test rejection of client-supplied user IDs
- [x] Add a five-step mobile onboarding flow with validation, back navigation, saved progress, resume behavior, and completed-profile editing
- [x] Gate authenticated dashboard navigation until onboarding is complete
- [x] Convert rupee input to safe integer paise with decimal-string/BigInt arithmetic
- [x] Update README and architecture documentation
- [x] Run workspace typechecks, targeted tests, lint, and builds
- [ ] Verify signup-to-onboarding persistence against configured Supabase and MongoDB Atlas services

### Completion rule

Required to complete: full name, age range, occupation, employment status, monthly income, income source, payment frequency, and at least one financial goal. Expenses, financial commitments, and additional income can be skipped. Saving a draft does not mark onboarding complete.

### Validation and limitations

- Backend API tests cover profile read/update, authenticated ownership, rejection of spoofed owner IDs, draft persistence, incomplete completion rejection, and successful completion with only required data.
- Mobile utility tests cover paise conversion, cent formatting, excessive decimal precision, and safe-integer bounds.
- Expo web export generated the new onboarding route bundle. The local Expo development server started successfully under Node 22.13.0.
- No live Supabase project or Atlas URI is configured, so actual account creation and persistence across app restarts remain unverified. No live database operation or existing user data modification was performed.

## Chunk 6 — Transaction Management

- [x] Add shared strict Zod contracts for categories, transaction CRUD, filters, and API responses
- [x] Implement authenticated category listing and owner-scoped MongoDB transaction CRUD, search, filters, and pagination
- [x] Enforce category ownership/kind checks, positive integer-paise amounts, and inclusive calendar-day filtering
- [x] Add mobile category loading, transaction list/detail, add/edit/delete, search, type/category/date filters, and pagination
- [x] Add native date selection and calendar-safe UTC conversion; retain decimal-string/BigInt rupee conversion
- [x] Refresh server data after successful mutations without optimistic updates
- [x] Add tests for scoped API CRUD, category ownership, filters, paise display, and calendar-date round trips
- [x] Update README and architecture documentation
- [x] Run workspace typechecks, tests, lint, and builds
- [ ] Verify persistence and native Android interactions against configured MongoDB Atlas/Supabase services and an Android device/emulator

### Completion notes

- Default categories are inserted only when missing for the authenticated user; existing categories and transaction data are not overwritten or deleted.
- List queries are always user-scoped, use escaped case-insensitive description matching, sort by transaction date, and are limited to at most 100 results per page. The mobile UI requests 50 at a time.
- Calendar dates are sent as UTC-midnight ISO timestamps. Start dates are inclusive and end dates are inclusive by converting the query's end date to the following UTC day.
- Mobile mutations are followed by a server refresh. Delete requires explicit confirmation, and API/network failures are displayed rather than treated as success.
- Live Atlas/Supabase credentials and an Android emulator/device are not configured here, so cloud persistence, native picker behavior, and full authenticated device flows remain unverified.
- Workspace checks and Expo web export pass on the installed Node.js 20.20.0, but Expo emits its unsupported-version warning; use the documented Node.js 22.13+ runtime for supported development.

## Chunk 7 — Dashboard and Financial Engine

- [x] Add shared strict schemas for month selection, summary, category spending, budgets, goals, recent transactions, and insights
- [x] Implement authenticated `GET /api/dashboard` and `GET /api/dashboard/summary`
- [x] Add a separate financial calculation service using exact integer/BigInt validation and safe-total overflow handling
- [x] Calculate selected-month income, expenses, net cash flow, category spending, and budget progress from owner-scoped MongoDB records
- [x] Add recent transactions and a deterministic Nemo insight based only on recorded transaction data
- [x] Build the mobile monthly dashboard with summary cards, expense/budget bars, goal targets, recent activity, and month navigation
- [x] Refresh dashboard data on focus so successful transaction changes are reflected
- [x] Keep balance and safe-to-spend unavailable rather than infer an account balance from transaction cash flow
- [x] Add tests for exact totals, overflow rejection, month boundaries, API authentication/ownership, budgets, categories, and unavailable goal progress
- [x] Update README and architecture documentation
- [x] Run workspace typechecks, tests, lint, and builds
- [ ] Verify live Atlas aggregation and authenticated native Android flows with configured services/device

### Calculation policy and limitations

- At Chunk 7, transaction management persisted user-entered transactions directly and had no statement-import flow. Chunk 10 adds a separate statement-row review collection and imports only rows explicitly confirmed by the user; saved transactions remain confirmed records.
- Monthly ranges are UTC start-inclusive/end-exclusive and use Decimal128 aggregation before converting totals to safe integer paise. Recent activity is the five latest saved transactions across all dates.
- Budget progress is actual expense spending for the selected month compared with the saved budget limit for that month. Savings goal contributions were implemented in Chunk 8.
- The user selected the policy to show safe-to-spend as unavailable until verified balance and planning data exist. No bank balance, opening balance, or dated upcoming obligations are available; onboarding estimates and manually recorded goal contributions are not treated as verified funds. The API returns `null` for available balance and safe-to-spend with an explanation.
- Nemo's insight is deterministic and based on recorded transactions. It is not presented as an OpenAI-generated answer.
- Live Atlas/Supabase credentials and an Android emulator/device are unavailable. Expo web build succeeds on Node 20.20.0 but warns that the supported project runtime is Node 22.13+.

## Validation and remaining work

- Before Chunk 3, `npm run typecheck`, `npm test` (10 tests), `npm run lint`, and `npm run build` passed for the MongoDB foundation.
- Chunk 3 local validation: TypeScript passed for all workspaces; mobile session-storage tests passed (2/2); backend tests passed (13/13); ESLint passed; shared/backend builds and Expo web export passed.
- Supabase JS is used for identity; custom JWT signing and bcrypt dependencies are removed from the backend. `passwordHash` remains an optional, excluded-from-queries legacy field so existing MongoDB documents are not modified or discarded.
- No Prisma or PostgreSQL packages/configuration are used. Supabase Auth is an intentional identity-provider dependency, not a replacement for MongoDB persistence.
- A live Atlas connection, index creation, and category seed were not run because no Atlas URI or database credentials were provided. Configure a non-production cluster and run the documented commands explicitly.
- `npm audit --omit=dev` reports three moderate `minimatch` advisories in Expo's `@expo/fingerprint` dependency. The suggested forced remediation downgrades Expo to SDK 52, so it was not applied; retain the current SDK and reassess when Expo publishes a compatible update.

No live Atlas database or Supabase project credentials are configured in this workspace. The Auth flow was validated locally with injected token/profile resolvers, but actual signup, login, email reset, and restart persistence against the user's Supabase project remain pending configuration. Before using an existing Atlas database, run the additive `npm run db:indexes` operation explicitly to create the new unique sparse Supabase identity index; it does not drop existing indexes or modify user documents.

Existing MongoDB user documents with the same email are not automatically attached to a Supabase identity. They receive `ACCOUNT_LINKING_REQUIRED` until a separately reviewed account-linking process is implemented. No existing database or user data was accessed or changed, and no destructive database operation was performed.

## Chunk 8 — Budgets and Savings Goals

- [x] Add strict shared Zod contracts for monthly budgets, savings goals, contributions, and dashboard progress
- [x] Implement authenticated, user-scoped budget CRUD and monthly spending calculations
- [x] Implement authenticated, user-scoped savings-goal CRUD and atomically persisted contributions
- [x] Preserve existing goal documents additively by treating missing savedPaise as zero; do not run a migration or database operation
- [x] Expose actual savings progress and overspend amounts on the dashboard
- [x] Build month-selectable category budgets with editing, deletion confirmation, loading/error/empty states, and progress indicators
- [x] Build savings-goal create, detail, edit, contribution, milestone, and deletion flows
- [x] Support contributions above target and show uncapped actual progress
- [x] Add tests for budget formulas, duplicate plans, ownership isolation, goal progress persistence, milestones, over-target contributions, and dashboard updates
- [x] Update README and architecture documentation
- [x] Run full workspace typecheck, complete tests, lint, and builds
- [ ] Verify live Atlas persistence and native Android interactions against configured services/device

### Chunk 8 implementation notes

- Budget limits are unique per authenticated user, expense category, and UTC month. Progress uses monthly saved expense transactions, integer paise, and reports negative remaining values plus a positive overspend amount when over limit.
- SavingsGoal gains an additive `savedPaise` field with a Mongoose default of zero. Reads map historical documents missing the field to zero; no database backfill is required.
- Contribution writes use one owner-filtered atomic MongoDB update pipeline, so concurrent increments do not overwrite each other. Contributions can exceed the target; status becomes completed at the target, and actual percentage is not capped.
- New goal contributions crossing 25%, 50%, 75%, or 100% return those milestones to the client for a supportive Nemo message. They are celebrations of recorded progress, not a financial guarantee.
- Dashboard now surfaces actual saved contributions and goal percentages. Available balance and safe-to-spend remain unavailable; recorded contributions do not establish that funds are held in a verified account.
- Tests use in-memory repository doubles and injected test authentication; they do not connect to Atlas or alter user data.

### Chunk 8 validation and limitations

- `npm run typecheck` passed for mobile, backend, and shared workspaces.
- `npm test` passed: 7 mobile tests and 23 backend tests. New coverage checks monthly spend/remaining/overspend, duplicate monthly category budgets, authenticated owner isolation, goal create/edit/delete, atomically modeled contribution persistence, milestone crossings, over-target progress, paise validation, and dashboard goal progress.
- `npm run lint` passed.
- `npm run build` passed for shared, backend, and Expo web export; the generated web bundles include the Budgets and dynamic goal-detail routes.
- The Expo exporter warns that the installed Node.js 20.20.0 is unsupported; the repository requires Node.js 22.13+. Its web export still completed. Starting the Expo development server under Node 20 failed in Expo's TypeScript route-generation prerequisite, so live interactive preview and regenerated typed-route metadata were unavailable.
- No live Atlas/Supabase credentials or Android emulator/device are configured. Runtime persistence and native Android interactions remain to be verified against configured services/device. No database or existing user data was changed.

## Chunk 9 — Nemo AI Assistant

- [x] Inspect existing conversation models, dashboard calculations, authentication, and mobile API patterns before adding AI behavior
- [x] Add strict shared request/response contracts and backend-only OpenAI configuration
- [x] Add owner-scoped conversation and message persistence with structured financial-tool metadata
- [x] Implement backend read-only tools for monthly income/expenses, category spending, remaining budget, savings progress, recurring-data availability, largest categories, budget overview, and purchase simulation
- [x] Use backend-calculated integer-paise results for financial answers; do not ask OpenAI to generate figures from tool results
- [x] Keep provider context to recent user-authored prompts and exclude previous assistant replies containing financial figures
- [x] Add authenticated conversation list/read/delete APIs and reject cross-user access
- [x] Build the mobile chat screen with conversation history, new/continue chat, suggestions, sending/thinking state, errors/retry, and the supplied Nemo image
- [x] Add tests for calculations, persistence, invalid tool arguments, missing provider configuration, authentication, and cross-user isolation
- [x] Update README and architecture documentation
- [x] Run workspace typechecks, tests, lint, and builds
- [ ] Verify live OpenAI/Atlas/Supabase behavior and native Android chat interactions with configured credentials/device

### Chunk 9 implementation notes

- `OPENAI_API_KEY` is optional and backend-only; `OPENAI_MODEL` optionally selects the provider model. Without a configured key, chat returns `AI_NOT_CONFIGURED` (503), and existing saved conversations remain accessible.
- OpenAI only routes user questions to allowlisted, read-only tools or returns a constrained clarification. The backend validates tool arguments again and executes all financial queries with the verified MongoDB user ID.
- The backend formats exact financial answers from recorded data and stores them with structured tool metadata. Tool output is not forwarded back to OpenAI for numeric response generation. Previous assistant responses are excluded from provider history; up to 12 recent user-authored messages provide context.
- At the end of Chunk 9, purchase simulation reported only the scenario's effect on recorded monthly net cash flow and recurring transaction data was unavailable. Chunk 11 extends these capabilities with a separately labeled scenario API and evidence-based recurrence detection.
- Chat messages stay in a separate collection from sessions to keep conversation histories unbounded without growing one document. Session/message APIs scope queries and deletion by `userId`.
- The provided Nemo character image is used in the AI screen. No financial record writes are available through the AI tools.

### Chunk 9 validation and limitations

- `npm run typecheck` passed for mobile, backend, and shared workspaces.
- `npm test` passed: 7 mobile tests and 26 backend tests, including the new AI API tests for calculation correctness, conversation history persistence, prompt-context privacy, invalid inputs, disabled AI, and cross-user isolation.
- `npm run lint` passed.
- `npm run build` passed for shared, backend, and Expo web export; the Nemo character asset and AI route were included in the exported bundle.
- The Expo exporter warns that this environment runs unsupported Node.js 20.20.0 while the project requires Node.js 22.13+; the web export still completed.
- No OpenAI key, Atlas URI, configured Supabase project, or Android device/emulator is available, so provider calls, live database persistence, and native chat interactions could not be exercised. No live database operation was run and no user data was changed.

## Chunk 10 — Bank Statement Processing

- [x] Add shared strict statement/list/review/import contracts and owner-scoped Mongoose review-row records
- [x] Upload PDFs to a private Supabase Storage bucket using a backend-only service-role key and generated per-user object keys
- [x] Validate PDF extension, MIME type, magic bytes, and 10 MiB size limit
- [x] Extract text with Poppler, detect scanned pages, and use local bundled English Tesseract OCR when needed
- [x] Add a modular generic parser with explicit unsupported-layout and unreadable-row errors and extraction limits
- [x] Add authenticated, owner-scoped upload, listing, detail, row-review, and import endpoints
- [x] Correct and confirm/reject extracted rows before a separate confirmed-only transaction import; refuse import while any row remains pending
- [x] Flag likely duplicates without silently discarding them and make imports retry-safe
- [x] Add Expo Document Picker, selected-file preview, upload progress, processing status, editable row review, and explicit import UI
- [x] Add a Transactions entry point for statement import
- [x] Update README setup/security limitations and architecture docs
- [x] Run workspace TypeScript checks, tests, lint, and builds
- [ ] Verify a live private Supabase bucket upload, Atlas persistence, and Android picker/review flow with configured services/device

### Chunk 10 implementation notes

- Statement documents retain metadata and a private storage object key only; PDF bytes are never returned by the API, and no public/signed URL is generated. The adapter verifies the configured bucket is private before upload.
- Configure backend-only `SUPABASE_SERVICE_ROLE_KEY` and a pre-created private `STATEMENT_STORAGE_BUCKET` (default `bank-statements`). Statement upload is unavailable with a clear 503 until configured.
- The backend runtime requires Poppler utilities (`pdfinfo`, `pdftotext`, and `pdftoppm`). OCR uses local Tesseract.js plus bundled English language data; statement content is not sent to OpenAI or another hosted OCR service.
- Processing limits are 10 MiB per PDF, 50 pages, 20 scanned pages for OCR, 2,000 extracted rows, an 8 MiB command output cap, and a 30-second per-command timeout.
- The generic parser supports explicit table headers for date, description/narration, debit/withdrawal, and credit/deposit. It deliberately fails on unsupported layouts or unreadable/ambiguous rows rather than guessing or importing partial extraction results.
- Every extracted row is reviewed separately; the API refuses import while any row is pending. Only explicitly confirmed rows create transactions. Duplicate warnings require user review but do not prevent intentional imports.
- Imports use an extracted-row source reference and retry lookup to prevent duplicate transaction creation if a response is retried. Rejected rows are never imported.
- Focused backend tests cover parser amounts/date parsing, upload validation, storage/review/import flow, pending-review enforcement, owner isolation, spoofed owner fields, duplicate warnings, and processing failures.
- No live Supabase credentials/private bucket, Atlas URI, or Android emulator/device were available. Cloud storage/database persistence, real PDF/OCR variants, and native picker/preview behavior remain unverified; no live data or destructive database operation was used.

### Chunk 10 validation

- `npm run typecheck` passed for mobile, backend, and shared workspaces.
- `npm test` passed: 7 mobile tests and 29 backend tests, including statement parser/API ownership, pending-review enforcement, confirmed-only import, duplicate warning, invalid PDF, and failure handling.
- `npm run lint` passed.
- `npm run build` passed for shared, backend, and Expo web export; the statement import route was included.
- Expo warns that the installed Node.js 20.20.0 is below the project's supported Node.js 22.13+ requirement. The web build completed, but supported Expo development and native Android verification should use Node.js 22.13 or newer.

## Chunk 11 — Advanced Features

- [x] Add opt-in device speech recognition for AI prompts and transaction-entry drafts; require explicit send/save
- [x] Add strict voice transaction-intent and amount parsing with integer-paise conversion and focused tests
- [x] Add an authenticated purchase simulator using recorded cash flow, optional user-entered funds estimates, budget progress, and hypothetical goal impact without mutating records
- [x] Add a bounded, owner-scoped recurring-expense detector and expose it in the API, mobile screen, and Nemo AI tools
- [x] Add owner-scoped notification preference APIs and device-local budget/savings reminders and monthly summaries
- [x] Add opt-in local budget-crossing alerts after current-month transaction saves and confirmed statement imports
- [x] Add contextual haptics and Nemo interaction states without blocking actions
- [x] Update README and architecture documentation with calculations, evidence thresholds, privacy, and notification limitations
- [x] Add backend and mobile tests for new calculations, ownership, validation, and voice parsing
- [x] Run workspace typechecks, tests, lint, and builds
- [ ] Verify native Android speech permissions, notifications, haptics, and Expo routes on a device/emulator
- [ ] Verify live Supabase, MongoDB Atlas, and OpenAI integrations with configured services

### Chunk 11 implementation notes

- Voice dictation uses the device speech-recognition service and does not persist audio in Nemo. Recognized speech is only used to prefill a prompt or editable transaction draft; it does not automatically send a prompt or create a transaction. The device/provider may process speech subject to its own policy.
- Purchase simulation uses safe integer paise and backend calculations. It changes no saved records, cannot establish affordability, and never represents recorded net cash flow or a user-entered estimate as a verified bank balance.
- Recurrence detection is limited to up to 2,000 owner-scoped transactions in 365 days. It requires at least three expense occurrences, a consistent weekly/monthly cadence, and amounts within 10%; outputs are possibilities rather than subscription or future-charge claims. Nemo AI calls the same detector.
- Notification preferences are stored per authenticated user. Local notification delivery is opt-in and device-only; remote push/email are not implemented. Budget/savings reminders are weekly, a previous-month summary is scheduled when the app is opened after month change, and budget crossing is checked after current-month transaction edits/additions and confirmed statement imports. Scheduled Nemo reminders are cleared on opt-out and logout. Permission/service failures are surfaced separately from already-persisted financial writes.
- No live cloud credentials, OpenAI key, or Android device/emulator are available. These external service and native-runtime behaviors remain unverified; no live data was changed.

### Chunk 11 validation

- `npm run typecheck` passed for mobile, backend, and shared workspaces.
- `npm test` passed: 10 mobile tests and 35 backend tests, including voice parsing, purchase simulation, recurrence evidence and owner scoping, notification preference ownership, and AI tool behavior.
- `npm run lint` passed.
- `npm run build` passed for shared, backend, and Expo web export; the export included the purchase simulator, recurring transactions, notification settings, and statement-import routes.
- Expo warns that the installed Node.js 20.20.0 is below the project's supported Node.js 22.13+ requirement. The build completed; use Node.js 22.13 or newer for supported Expo development.
- Native Android permissions/interactions and live Supabase, MongoDB Atlas, and OpenAI integrations remain unverified because no device/emulator or service credentials are configured.

## Full application audit — 2026-12-18

- Confirmed the backend uses Mongoose models and MongoDB connection/repositories for durable application records. No Prisma or PostgreSQL package/configuration was found. Supabase remains limited to Auth token verification and private statement-file storage; README now documents this boundary and states MongoDB Atlas is the only database.
- Reviewed the workspace scripts, environment validation, Express route wiring, mobile route tree, and feature modules for authentication, transactions, dashboard, budgets, goals, AI, statement imports, simulation, recurrence insights, and local notifications. Existing data remains untouched; no schema migration, index drop, or database connection/write was run.
- `npm run typecheck`: passed for mobile, backend, and shared packages.
- `npm test`: passed, 10 mobile tests and 35 backend tests.
- `npm run lint`: passed.
- `npm run build`: passed for shared package, backend, and Expo web export.
- `npm exec --workspace @nemo/mobile -- expo export --platform android`: passed and produced the Android Hermes bundle.
- Native APK/AAB build, live Atlas/Auth/OpenAI integration, and physical-device flows remain unverified. This machine has Node 20.20.0 while the repo requires Node 22.13+, and Android SDK build tools/Gradle are not configured. The Android-targeted export validates bundling but does not replace a native build.
- Under Node 18.19.1, backend test files fail during MongoDB driver module loading because the runtime lacks `ArrayBuffer.prototype.resizable`; using the installed Node 20.20.0 makes the entire suite pass. Use the required Node 22.13+ runtime for supported local development and release builds.
- No code defect was exposed by the current static checks or tests. The README and this progress record were updated to make the database boundary and actual validation coverage explicit. Pre-existing uncommitted code changes in the worktree were preserved.
