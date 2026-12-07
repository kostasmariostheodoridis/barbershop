# Security

## Staff authentication and authorization

```mermaid
sequenceDiagram
    actor Staff
    participant Web as Next.js
    participant API as Fastify
    participant DB as PostgreSQL
    Staff->>Web: Submit credentials from the configured origin
    Web->>API: Forward bounded JSON
    API->>DB: Read active account and password hash
    API->>API: Verify scrypt hash and issue random token
    API->>DB: Store session token digest and expiry
    API-->>Staff: HttpOnly SameSite Strict cookie
    Staff->>API: Protected request through Next.js
    API->>DB: Resolve active session, role and employee scope
    API-->>Staff: Authorized result or 401 / 403
```

Staff passwords use scrypt with independent salts and constant-time comparisons. The database stores SHA-256 digests of random session tokens. The HttpOnly, SameSite Strict cookie has an eight-hour absolute lifetime and is Secure in production mode. Logout revokes the active session. Employees see only their assigned appointments. Owners manage operations and staff access. Credential changes and deactivation revoke or invalidate affected sessions. See [authentication details](authentication.md).

Customer booking links are bearer capabilities. The token is passed in the URL fragment and sent to the API in an Authorization header. Only the digest is stored with the booking. Anyone with the link can act within that booking's customer permissions. Keep it out of screenshots, logs and support tickets.

## Operational boundaries

- Fastify binds to loopback and checks installation identity. Next uses explicit internal routes and rejects unacceptable origins on state-changing operations. Bodies are bounded and validated with Zod. Database writes use parameterized SQL or Drizzle, transactional consistency and constraints.
- API request logs record method and matched route. They omit request bodies, raw URLs with query strings and session material. Notification logs omit provider responses and message contents. PostgreSQL still contains customer details and notification snapshots.
- IP-based rate limiting uses the socket peer and process-local state. The local Next proxy can make visitors share one IP limit. No client-supplied forwarding header is accepted as authoritative. Design and test a trusted ingress before exposing this setup.
- Use only fictional data and the loopback Mailpit inbox in demos and CI. The generated environment and owner credential files are ignored. Keep dumps, keys and personal information out of Git and screenshots.
- Run both dependency audits before publication. Keep third-party notices that apply to anything redistributed. Project package metadata is `UNLICENSED`.
