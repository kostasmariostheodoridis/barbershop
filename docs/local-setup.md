# Local setup

Use Node.js 24 and npm workspaces. With nvm, run `nvm install` and `nvm use` to select the version in the root `.nvmrc`. Confirm that `docker info` and `docker compose version` succeed. The Compose file pins PostgreSQL 18 and Mailpit 1.27.4 images and publishes them only on loopback.

## Fresh demo

Run the following from the repository root:

```sh
npm ci
npm run infra:init
npm run infra:up
npm run infra:check
npm run demo:init
npm run db:verify
```

The example file documents the environment. `infra:init` generates a unique installation and Compose project, creates a mode-0600 `.env`, and preserves an existing file. Run `infra:up` before initializing the database. It waits for the Compose services. `demo:init` applies migrations and, for an empty demo database, creates a fictional catalog, two employees, Monday–Saturday schedules from 09:00 to 18:00, and an initial owner. Subsequent runs preserve existing data. The demo owner is `owner`. Read the password from the ignored `.local/demo-owner/owner-credentials.txt`.

If initializing an older fictional demo that already has catalog records but lacks schedules, sign in as owner and save the business schedule. Then use the owner schedule editor or `npm run demo:init-schedules` to initialize eligible empty fictional employee schedules. The script preserves configured employee schedules. For a separate local business installation without fictional catalog data, see [independent installations](client-installations.md).

Run `npm run dev:api` and `npm run dev:web` in separate terminals. Open the public site at [127.0.0.1:3000](http://127.0.0.1:3000), the admin sign-in at [127.0.0.1:3000/admin/login](http://127.0.0.1:3000/admin/login), and Mailpit at [127.0.0.1:58025](http://127.0.0.1:58025). The API health check is [127.0.0.1:3001/health](http://127.0.0.1:3001/health). The development web command uses Webpack and polling.

## Environment variables

| Variable | Purpose and default |
| --- | --- |
| `COMPOSE_PROJECT_NAME`, `INSTALLATION_ID` | Generated together. Compose scopes its resources by project. The API verifies the database installation ID before listening. |
| `POSTGRES_PASSWORD`, `DATABASE_URL` | Generated together for the local `barbershop` role and database. |
| `POSTGRES_PORT` | Host loopback port, default `55432`. Keep the URL's port in sync. |
| `SESSION_SECRET` | Generated secret used to derive customer booking tokens. Keep it stable and private. |
| `BUSINESS_TIMEZONE` | Generated setup hint with value `Europe/Athens`. The running application reads the authoritative business timezone from PostgreSQL. |
| `MAILPIT_HTTP_PORT`, `MAILPIT_SMTP_PORT` | Loopback ports `58025` and `51025`. The app uses the HTTP Send API. |
| `WEB_ORIGIN` | Exact public web origin. Default `http://127.0.0.1:3000`. Keep this consistent between Next and Fastify. |
| `API_PORT`, `API_INTERNAL_URL` | Fastify loopback listener and the Next server's upstream URL. Defaults are `3001` and `http://127.0.0.1:3001`. |

For a port collision, use an unused port in the generated configuration before starting Compose. Keep `POSTGRES_PORT` and `DATABASE_URL` aligned. For alternate app ports, set `API_PORT` and `WEB_ORIGIN` in the root `.env` for Fastify and pass the matching origin and upstream to Next. For example, with API port 61003 and web port 61004:

```sh
WEB_ORIGIN=http://127.0.0.1:61004 API_INTERNAL_URL=http://127.0.0.1:61003 \
  npm run dev --workspace @barbershop/web -- --port 61004
```

Use the exact origin in the browser. The Next workspace does not depend on reading the root `.env` to pick up custom settings. Avoid sharing the generated `.env`, private links or credentials through Git or shared folders.

## Common commands

- `npm run db:migrate` applies pending migrations and verifies recorded checksums.
- `npm run auth:init` provisions an owner for the manual initialization path. It writes the initial credential under the user's private Application Support directory.
- `npm run infra:status` and `npm run infra:check` show service status and run a database connectivity query.
- `npm run notifications:status` reports notification queue counts. Use fictional addresses ending in `.invalid` and view the local inbox.
- Run the commands in [testing](TESTING.md) to verify code and infrastructure.
- Stop the API and web processes with Ctrl+C, then run `npm run infra:stop`. The PostgreSQL volume is retained.
