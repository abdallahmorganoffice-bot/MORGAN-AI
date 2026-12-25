# Morgan AI — Architecture, Security & Release Guide

## 1. Hybrid Provider-Independent Architecture

Morgan AI separates business rules from infrastructure providers through explicit adapters in `/server/adapters/`:

| Layer | Interface | Active Implementation | Migration Target |
| --- | --- | --- | --- |
| Database | `DatabaseAdapter` | `AtomicJsonDatabaseAdapter` (`./data/morgan_ai_store.json`) | Firebase Firestore (`FirestoreAdapterPlaceholder` + `firestore.rules`) / PostgreSQL |
| Authentication | Server-side `scrypt` + HMAC Bearer | Built-in auth (`server/security.ts`) | Firebase Authentication (`verifyIdToken`) |
| AI Engine | `AIProviderAdapter` | `GeminiInteractionsAdapter` (`@google/genai`, `gemini-helium`) | Multi-provider router with credentials |
| Payments | `PaymentProviderAdapter` | `SandboxHmacPaymentAdapter` (live disabled) | Stripe / PayPal / Wise (requires credentials & eligibility review) |
| Storage | `StorageAdapter` | `LocalConfinedStorageAdapter` (`./storage`) | Google Cloud Storage / S3 |

Core domain logic (`src/shared/engine.ts`) has zero dependency on Google SDKs or Express.

## 2. Zero-Cost / Free-Tier Owner Strategy (Truthful Boundaries)

- **No forced third-party subscriptions required to run locally or in sandbox mode.**
- **Discovery, SEO (`robots.txt`, `sitemap.xml`, `hreflang`, JSON-LD), and optional referral rewards cost $0 in ad spend.**
- **Realistic cost boundaries**: High-volume AI inference, custom domains, email delivery, and live payment processing fees are billed by external providers beyond free-tier quotas. Morgan AI handles this safely via the **Funded-Before-Execution** engine so paid production never starts until cleared customer funds cover expected execution costs plus a reserve buffer.

## 3. Security Checklist

- [x] API keys and secrets read strictly from `process.env` on the server (never exposed to browser bundles).
- [x] Passwords hashed with `scrypt` + random per-user salt and `timingSafeEqual`.
- [x] Session tokens held in React memory (`Authorization: Bearer`), never stored in `localStorage`.
- [x] First-run admin setup/claim route atomically locks after initial setup (or overridden by `ADMIN_BOOTSTRAP_PASSWORD`).
- [x] Server-side RBAC enforced on every admin/staff endpoint.
- [x] Strict customer data isolation on orders, files, notifications, and conversations.
- [x] Internal chat notes never returned to customer endpoints.
- [x] File uploads constrained by MIME allowlist, size limit (5 MB), basename confinement, and SHA-256 checksum.
- [x] Prompt injection detection screens chat and order inputs before calling AI.
- [x] Webhook payloads verified with HMAC-SHA256 and deduplicated by `eventId`.
- [ ] MFA enforcement with TOTP authenticator app (requires production IdP / Firebase Auth configuration).
- [ ] Malware scanning hook for uploaded files (requires external scanner service such as ClamAV).

## 4. Deployment & Rollback (Google Cloud Run Compatible)

1. Build production assets: `npm run build`
2. Set runtime secrets in Google Cloud Run / Secret Manager (see `.env.example`).
3. Start server on port `3000`: `npm start`
4. Keep `PAYMENT_MODE=sandbox` until live provider credentials, business eligibility, and payout bank verification pass end-to-end testing.
5. **Rollback**: Redeploy previous container revision in Cloud Run and restore backup snapshot from `./data/morgan_ai_store.json`.
