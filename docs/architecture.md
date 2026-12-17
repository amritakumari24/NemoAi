# Nemo AI architecture

## Workspace boundaries

- `apps/mobile` contains the Expo Router client. It calls the backend over HTTP and never connects directly to MongoDB or OpenAI.
- `services/backend` owns API validation, authentication, database access, and future AI integrations.
- `packages/shared` contains runtime schemas and types shared with the mobile client.

## Persistence

MongoDB Atlas is the primary database. The backend uses one reusable Mongoose connection; no workload-specific pool sizes or timeout overrides are set. Automatic index creation is disabled at runtime. Mongoose's declared model indexes are created explicitly with `npm run db:indexes`; this script does not call `syncIndexes()` or drop indexes.

Each user-owned document stores an immutable ObjectId `userId`. A verified Supabase Auth UUID is mapped to a MongoDB `User` document through its unique sparse `supabaseUserId` field. Protected handlers use the resulting MongoDB ObjectId from `request.auth.userId`, never a user ID supplied in request data. Queries for user-owned resources must include that authenticated `userId`; references such as categories and chat sessions must also be checked against the same owner.

Transactions, budgets, and savings-goal targets store INR as safe integer paise. Transaction queries are indexed by `(userId, transactionDate)` and `(userId, categoryId, transactionDate)`. Budget periods are normalized to the first day of a month and are unique per user/category/period.

Chat messages are separate documents from chat sessions because message histories grow without a fixed bound. Statements store file metadata and a private `storageObjectKey`; file bytes and upload endpoints are not implemented in this foundation.

## Authentication

Signup, login, logout, and password-reset requests use Supabase Auth from the mobile client. Native session persistence uses chunked Expo SecureStore values to avoid per-item platform limits, and Supabase refreshes access tokens while the app is active. The backend verifies each bearer token by calling Supabase Auth `getUser(token)`; it does not trust decoded JWT claims or client-provided IDs. `GET /api/auth/me` provisions a Mongo profile for a new Supabase identity and returns the local ObjectId; there are not yet finance CRUD APIs.

Existing Mongo user documents and password hashes are retained. A Supabase identity is never auto-linked to an unlinked Mongo profile by matching email. A matching legacy profile returns `ACCOUNT_LINKING_REQUIRED` until a separately reviewed process can verify ownership and link it safely. This avoids transferring access to financial records based only on an email match.

## Configuration and operations

Copy both environment templates. Set the Atlas URI in the backend `.env` and set the same Supabase project URL and publishable/anon key in the backend and mobile `.env` files. Never expose a Supabase `service_role` key. The server validates configuration, connects to MongoDB before listening, and disconnects on shutdown. Database errors are surfaced; there is no success-shaped fallback when Atlas is unavailable.

`npm run db:indexes` creates model-declared indexes without removing existing indexes. `npm run db:seed:categories` requires `SEED_USER_ID` to identify an existing user and only inserts missing defaults. Neither script is run automatically.

OpenAI keys and calls, when added, belong exclusively in the backend environment and services. No AI, finance CRUD, file upload, or data-transfer feature is implemented by this foundation.

## Mobile design system

The mobile app defines light and dark color tokens in `apps/mobile/src/theme` and exposes the active theme through a React context. Expo Router keeps the authenticated area behind the existing auth guard and provides Home, Transactions, Budgets, Nemo AI, and Profile screens. Reusable controls and states live in `apps/mobile/src/components/ui`; the Nemo mascot is drawn from native views and uses a small native-driver animation so it does not intercept interaction. Empty finance and AI screens remain explicit placeholders until later chunks add real behavior.

## Migration safety

The initial MongoDB migration inspection found no Supabase, Prisma, PostgreSQL, production database credentials, or existing data in this workspace. Supabase Auth was introduced later as the identity provider; MongoDB remains the application data store. No source database can be migrated from the repository, and no Atlas connection or data-changing operation was performed. Any later import or legacy-account linking requires a separately reviewed mapping, backup/restore plan, dry run, reconciliation, and explicit approval. See [BUILD_PROGRESS.md](./BUILD_PROGRESS.md).
