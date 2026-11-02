# Staff authentication — local demo foundation

## Use
Open http://127.0.0.1:3000/admin/login. Use the generated username and password from the private `owner-credentials.txt` file under `~/Library/Application Support/Barbershop-Master/<INSTALLATION_ID>/`. Do not share that file. Its mode is 0600; the installation directory is 0700. The temporary credentials are for this local fictional demo only, not production. No password appears in Git or application logs.

`npm run db:migrate` installs staff_users, staff_sessions and auth_audit.
`npm run auth:init` creates the first demo owner only if no owner exists, verifies installation identity and never replaces an existing password. The credential handoff file is written exclusively; if initialization fails, inspect the target before retrying. Setup and identity checks only support the known local demo database.

## Controls
- Node crypto scrypt, independent random salts, N=32768/r=8/p=3, constant-time verification.
- 256-bit random session tokens; only SHA-256 token hashes persist in PostgreSQL.
- HttpOnly, SameSite=Strict cookie, eight-hour absolute expiry. Secure in production; local HTTP uses secure=false.
- Session replacement on successful login; logout revokes the server record. Inactive users cannot authenticate or use existing sessions.
- Owner authorization is checked by the API on every protected request. Employee role is defined but staff provisioning and employee dashboard are not implemented yet.
- Exact configured WEB_ORIGIN required for login/logout at both the frontend proxy and API. Missing or foreign Origin is rejected. Credentials are sent as bounded JSON only.
- Five login attempts per IP per fifteen minutes. The current limiter is process-local; the single local frontend proxy shares one IP. Revisit distributed rate limiting and verified proxy addressing before public deployment.
- No credential bodies/cookies in logs. Generic login errors avoid account enumeration. Catalog and auth failures omit database details.
- Login/logout audit entries persist transactionally. No customer records or appointments exist yet.

## Limitations
Password changes/recovery, MFA, staff provisioning, expired-session cleanup, full admin activity history, production hardening and deployment are future phases. This is a tested local foundation, not the completed management platform. The source tree is on the user's Desktop, which may sync to iCloud; Git ignore does not control OS synchronization. Existing .env contains local demo infrastructure secrets only; production secrets must use a separate environment-specific secret store.

## Verification
API tests cover password hashing, login, cookie attributes, token replacement, logout revocation, expired/forged sessions, employee denial, origin rejection and throttling. A real frontend/API/PostgreSQL HTTP flow was checked without printing credentials.
