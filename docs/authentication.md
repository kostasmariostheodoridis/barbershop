# Local staff access

Use `/admin/login` for both roles. Owners are directed to the management area and employees to their personal diary. The owner provisions employee access from the employee management page. Login failures use generic messages. The API validates active session status and role for protected operations, independently of whether a page is linked in navigation.

Scrypt uses independent salts with parameters `N=32768, r=8, p=3`. Sessions use 256-bit random tokens, with SHA-256 digests stored in PostgreSQL. Login replaces the previous browser session and logout revokes the active token. Login and logout events are audited. Login attempts are limited to five per IP over fifteen minutes, as seen by Fastify.

See [local setup](local-setup.md) for locating the generated demo owner credentials and [security](SECURITY.md) for the trust boundaries, cookie controls, privacy and ingress limits.
