# Live owner calendar

```mermaid
sequenceDiagram
    participant DB as PostgreSQL
    participant API as Fastify
    participant Web as Next.js SSE proxy
    participant Tab as Owner calendar
    Tab->>Web: Open EventSource with staff cookie
    Web->>API: Open protected stream
    API->>DB: Verify session and read revision
    API-->>Tab: Initial sync revision
    Tab->>API: Fetch selected calendar snapshot through Next.js
    Note over DB: Committed appointment write increments revision
    API->>DB: Recheck session and poll revision
    API-->>Tab: Sync revision if changed
    Tab->>API: Fetch authoritative snapshot again
    Note over Tab: Reconnect fetches a full snapshot
```

A statement trigger increments a singleton revision on appointment writes in the same transaction. Rollback also rolls back the increment. Fastify polls the database revision and verifies the owner session about once per second. Events contain revision strings only. Names, telephone numbers, receipts, and private booking tokens are excluded. There is no replay log or database LISTEN/NOTIFY dependency.

Each visible calendar tab opens one stream. Hiding the tab closes the stream. Returning, coming online, or reconnecting refreshes the selected snapshot. The fallback runs every 15 seconds while disconnected. Snapshot requests are coalesced, and changing the scope aborts stale requests. Background refresh keeps open forms in place.

Only owners can subscribe. Logout, expiry and deactivation are detected during session rechecks. Limits are four streams per owner and 32 per process. Heartbeats keep idle streams active. Slow connections close on backpressure, streams rotate after five minutes, and graceful API stop cleans up subscriptions. The dedicated Next proxy has a bounded connection establishment timeout, preserves streaming and aborts upstream on disconnect. See [deployment considerations](DEPLOYMENT.md) for ingress settings and [testing](TESTING.md) for coverage.
