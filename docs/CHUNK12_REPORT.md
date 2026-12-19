# Chunk 12: Testing and Android release

## Verification results

Checks were run with Node 22.24.0, meeting the repository's Node `>=22.13.0` requirement.

| Check | Result |
| --- | --- |
| Mobile unit tests | 10 passed |
| Backend unit/API tests | 35 passed |
| Auth and token verification | Covered; valid, invalid, and provider failure cases |
| API validation and transaction CRUD | Covered, including malformed inputs, filters, and category ownership |
| Financial and budget calculations | Covered with paise precision and monthly progress |
| Savings goal behavior | Covered, including contributions, overfunding, and ownership |
| AI tools | Covered with owner-scoped data and unsafe tool argument rejection |
| Statement parsing/import | Covered with malformed PDF rejection, review workflow, duplicate warning, and confirmed-only import |
| Cross-user isolation | Covered for profile, transactions, budgets, goals, AI, statement, dashboard, and notification APIs |
| Database | Model/index and validation tests pass; no live MongoDB integration run |
| Mobile navigation and visual states | Not covered by automated device/UI tests |
| Device performance, startup, animation | Not measured on a physical Android device |
| TypeScript typecheck | Passed on Node 22.24.0 |
| ESLint | Passed on Node 22.24.0 |
| Web export | Passed on Node 22.24.0 |
| Android JavaScript export | Passed on Node 22.24.0 |
| Expo Doctor | 20/20 checks passed |
| Native Android release APK | Not built: Gradle 9.4.1 distribution download timed out |
| EAS APK/AAB | Not built: no EAS token/project link or real app/backend environment values are configured |
| Dependency usage scan | No unused runtime dependencies found; `@types/node` and `tsx` are used by types/scripts despite depcheck's static false positives |

The initial default-Node test attempt used Node 18.19.1 and failed during backend imports because an installed URL dependency expects newer ArrayBuffer behavior. The successful supported-runtime run was:

```sh
PATH=/home/navgurukul/.nvm/versions/node/v22.24.0/bin:$PATH npm test
```

All 10 mobile and 35 backend tests passed. Node 22.24.0 is installed and satisfies the repository requirement. No live Atlas, Supabase Auth/Storage, OpenAI, or EAS account was available for an external integration run.

`npm run build` passed, including the web export. `expo export --platform android` also passed. An Expo prebuild generated the Android project successfully, but the native release compile stopped because Gradle 9.4.1 could not be downloaded (network timeout); generated Android files were removed afterward. The EAS profiles are configured, but cannot produce APK/AAB without account/project setup and real app environment values.

## Security review

- **Authentication:** Protected routers use the Supabase Auth user endpoint to verify bearer tokens; server-derived profile IDs are used for repository queries. Client-supplied owner IDs are ignored/rejected in tests.
- **Ownership:** User-owned reads and writes include the authenticated Mongo user ID. Cross-user API tests pass.
- **Database:** MongoDB Atlas/local URI validation is present; owner-leading indexes and amount validators are checked. No live database review or backup/restore test was run.
- **Storage:** Statement files use backend-only service-role credentials, user-prefixed object keys, a private bucket check, and no public/signed URLs. Bucket privacy was not verified against a live project.
- **Secrets:** Environment templates contain placeholders/empty optional values. Mobile template only exposes Supabase publishable credentials and API URL; service-role, MongoDB, and OpenAI secrets are backend-only. Review actual deployment values before release.
- **Rate limiting:** In-process limits: 180 API requests/minute, 20 AI chats/minute, 5 uploads/hour. This is per instance; production multi-instance deployments need a shared limiter and proxy trust configuration review.
- **Uploads:** PDF MIME/signature checks, 10 MiB and page/row processing limits, one-file upload, and explicit parser failure behavior are implemented. PDF parser dependencies and the live storage provider were not penetration-tested.
- **Input validation:** Zod schemas validate route inputs; JSON request bodies are capped at 32 KiB; financial amounts remain safe integer paise.
- **Logs:** Error middleware logs only error class/name for unexpected failures and returns generic client errors. Startup logs similarly avoid raw provider/database errors. Do not enable request-body or authorization-header logging in hosting infrastructure.

This is a code-level review for a demonstration. It is not a production security or reliability certification.

`npm audit --omit=dev` reported three moderate advisories rooted in Expo SDK 58's `@expo/fingerprint` dependency on `minimatch@10.2.6`. npm offers only a forced Expo downgrade to SDK 52 through its standard fix command; that incompatible major downgrade was not applied. A targeted major override was evaluated and discarded because npm retained an invalid dependency tree. Recheck this advisory after upstream Expo/Fingerprint publishes a compatible update.

MongoDB schemas are defined in `services/backend/src/models/`; index creation is an additive script (`npm run db:indexes`). The project has no separate SQL schema or migration framework because MongoDB/Mongoose is the sole application database. No destructive migration is part of this chunk.

## Performance observations

The transaction API is paginated with bounded page size and indexed owner/date queries. Dashboard recent transactions are capped at five. AI history and financial transaction history are bounded. No load test, production API latency sample, React Native profiler trace, low-end device run, or startup measurement was available. Capture these on the intended backend deployment and Android device before making performance claims.

## Demo sequence

1. Launch Nemo and create a test account using a Supabase project configured for email/password authentication.
2. Complete all onboarding fields and choose at least one financial goal.
3. Add a few test income/expense transactions, or upload a supported PDF and review each extracted row before importing confirmed rows.
4. Open Home and select the current month to show actual income, expenses, and recent transactions.
5. Open Budgets and create a monthly budget for an expense category with transaction activity.
6. Create a savings goal and record a contribution; open its detail screen to show progress.
7. Ask Nemo a question about this month's spending. OpenAI must be configured on the backend.
8. Show a rule-based dashboard insight, or ask Nemo for a category comparison supported by recorded data.

Use fictional demo data and a dedicated test account. Statement import is optional and requires configured private storage plus a supported PDF layout.
