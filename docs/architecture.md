# Nemo AI architecture

## Data and services

MongoDB Atlas through Mongoose is the only database. The backend stores users, scrypt password hashes, revocable auth sessions, password-reset tokens, transactions, categories, budgets, savings goals, statement review data, AI conversations, and notification preferences in MongoDB. Statement PDF bytes use GridFS in the same Mongo database.

Supabase, PostgreSQL, Prisma, and other database integrations are not used. Authentication is implemented by the Nemo backend. OpenAI is an optional AI provider, and SMTP is an optional password-reset email transport; neither is a database.

## Authentication and ownership

Signup and login validate shared Zod contracts. Passwords are hashed using salted scrypt; existing bcrypt hashes are accepted once and upgraded to scrypt after successful login. The backend signs HS256 access tokens using a secret configured only on the server. Each token references a MongoDB session. Protected requests verify its signature, expiration, and active session, then resolve the Mongo User by token subject. Logout revokes the account's sessions. Password reset tokens are random, one-use, stored only as SHA-256 hashes, and expire after 30 minutes; reset requests return a generic response and need SMTP configuration.

The mobile client stores access tokens in Expo SecureStore on native platforms and browser local storage on web. It sends tokens only to the configured Nemo API. Every repository query for user-owned records includes the authenticated MongoDB ObjectId. Request bodies cannot supply an owner ID.

Mongo user records with legacy password hashes are retained. Legacy bcrypt hashes are upgraded on login. Profiles created through the former external auth provider may have no password hash; users must verify control of the profile's existing email through the configured password-reset flow. The old provider identity field, if present in existing documents, is not used or modified by this code.

## Persistence

Mongoose models live in `services/backend/src/models/`. Indexes are additive and created by `npm run db:indexes`; that command does not drop existing indexes. GridFS stores statement files in collections under the same MongoDB database. Statement metadata and extracted rows are owner-scoped Mongo documents. An upload must pass PDF signature/type/size validation; rows are only imported after explicit review.

MongoDB does not enforce cross-collection transactions on every deployment topology. Goal contributions use atomic MongoDB updates. Statement upload cleanup removes the GridFS object if metadata creation fails. Existing PDFs held in any former external storage are not deleted or migrated automatically.

## Environment

Backend `.env` requires `MONGODB_URI` and a random `AUTH_JWT_SECRET` with at least 32 characters. Optional settings include SMTP for password reset and `OPENAI_API_KEY` for Nemo AI. Mobile `.env` only contains `EXPO_PUBLIC_API_URL`. No database, signing, mail, or AI secret belongs in the app bundle.

For Android emulator development, the default API address is `http://10.0.2.2:4000/api`. A physical device needs a reachable HTTPS or LAN API URL. Review README setup before running.

## Verification limits

Automated tests use injected service/repository doubles for most API and domain behavior. Live Atlas auth, storage, email, AI, and device flows require configured services and were not verified in the local environment. See `docs/CHUNK12_REPORT.md` for test results and open release checks.

