# Deployment considerations

The provided Compose project is a loopback-only development environment. The GitHub workflow builds and verifies the demo. Public hosting has not been configured or verified.

Before public operation, design and validate the following:

- **Ingress and runtime.** Terminate TLS at an ingress, expose only the web service, use the exact public `WEB_ORIGIN`, and keep the API private. Next and Fastify currently use local defaults and a loopback API bind. Verify routing and Secure cookies for the actual topology.
- **SSE and throttling.** Preserve streaming headers and disable proxy buffering for SSE. Set a compatible upstream timeout and verify reconnect in real browsers. Rate limits and stream counts are process-local. Configure a trusted ingress that overwrites forwarding metadata, and enforce suitable client limits there.
- **Database.** Use a private, persistent PostgreSQL instance, verified backups and recovery, reviewed migrations with a suitable `btree_gist` setup role, and restricted runtime credentials. The demo initialization and verification scripts are intended for isolated demo databases.
- **Secrets and personal data.** Store credentials outside source control, define retention and access rules, and plan secret rotation. Rotating the booking-link secret requires considering existing links and pending notifications. Exercise restore and incident procedures before collecting real customer data.
- **Delivery.** Replace the loopback Mailpit transport with an explicitly configured provider, establish verified sender identity, and monitor queue failures. Use provider-side idempotency or reconciliation for uncertain delivery outcomes. Keep CI pointed at Mailpit.
- **Operational readiness.** Monitor HTTP, database health, notification latency and failures, and live-stream capacity. Verify expected concurrency and graceful shutdown for the intended topology.
