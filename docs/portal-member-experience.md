# Member experience update

The dashboard contains the notification inbox and a profile-photo picker. `/portal/notifications` redirects to the dashboard. Rejected applicants can reopen the membership form, save a draft, and submit another application. The previous decision is preserved in the officer audit log when the application reopens.

Courses use a workspace constrained to the viewport. Lists paginate according to the available height, and each section opens one learning item at a time. Long instructions, submissions, and conversations scroll inside their panels; the page itself stays within the viewport. Mobile devices open details in a bounded dialog.

Member portraits must be uploaded to `leadership-photos/profiles/<user-id>/...`. Provider photos are filtered before rendering. The migration clears previously imported portraits, preserves portal uploads, and synchronizes future photo changes to assigned public leadership entries.

## Password verification and Google linking

The account page uses Supabase `linkIdentity` to connect Google to the signed-in account. `supabase/config.toml` enables manual linking and includes account callback URLs while preserving the existing redirect allowlist. Google remains configured through the hosted project.

The password-code server action verifies the caller's bearer session, looks up their confirmed email through Supabase Admin, and claims an atomic one-minute resend slot. Supabase Admin generates a recovery OTP; Brevo delivers it to that confirmed address. The browser receives only a send confirmation. Supabase `verifyOtp` validates the code before the browser calls `updateUser` to set the password. This also lets Google-only and invited accounts add a password. No password or OTP is stored in the application database.

The server needs the existing `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `PORTAL_BASE_URL`, `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, and optional `BREVO_SENDER_NAME` values. Delivery uses the existing Brevo API integration, so changing Supabase's email template or SMTP subscription is unnecessary.

Apply `supabase/migrations/20261229000000_portal_member_experience.sql` to the matching project before deploying the account-code endpoint. Record that migration version through the normal migration deployment process. Check remote migration history before using a broad database push; older versions already have incomplete history in this project. The production rollout applies and records this update alone, in one transaction.

Verification: `npx tsc --noEmit`, `npm run build`, and `npm run test:portal`. Automated tests cover re-applications, retained decision history, portrait filtering, photo retention, code validation, send throttling, authenticated recipients, and provider failures. Live Google consent and real email delivery require a signed-in account to exercise.

References: [Supabase identity linking](https://supabase.com/docs/guides/auth/auth-identity-linking), [admin-generated authentication links](https://supabase.com/docs/reference/javascript/auth-admin-generatelink), and [OTP verification](https://supabase.com/docs/reference/javascript/auth-verifyotp).
