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
- [ ] Implement personal finance features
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

The app starts with Supabase-backed login/signup. On successful sign-in, the backend verifies the access token with Supabase Auth and returns the MongoDB profile from `GET /api/auth/me`. Native sessions are persisted in bounded chunks using Expo SecureStore; web uses browser local storage. Configure Supabase's Site URL and password-reset email settings for your desired recovery redirect. The authenticated area contains Home, Transactions, Budgets, Nemo AI, and Profile routes. The home screen retains the backend health check. Design-system components use the Nemo light/dark palettes, with a custom animated mascot and empty states that do not invent financial data. Finance features and AI chat are not implemented. Root commands also include:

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

Signup, login, logout, and password-reset requests use the Supabase Auth client from the mobile app. The only backend auth endpoint is bearer-token-protected `GET /api/auth/me`; the backend uses Supabase's verified user response to resolve the local MongoDB ObjectId and never trusts a client-supplied user ID. No finance CRUD or OpenAI endpoints are added by this foundation.

Existing MongoDB user documents and their legacy password hashes are retained. The app does not automatically attach an existing profile merely because a Supabase account has the same email; that sign-in is blocked with `ACCOUNT_LINKING_REQUIRED` until an explicit, separately reviewed account-linking process is implemented. No live Atlas data or Supabase project was available for end-to-end account testing.

No Supabase, Prisma, PostgreSQL, or existing database configuration/data was found during the migration inspection. This foundation therefore does not transfer or modify an existing database. See [docs/architecture.md](./docs/architecture.md) and [docs/BUILD_PROGRESS.md](./docs/BUILD_PROGRESS.md) for the architecture and safe migration plan.
