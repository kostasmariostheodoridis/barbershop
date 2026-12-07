# Notification queue

The demo delivers Greek booking confirmations, movements, cancellations and eligible reminders to the local Mailpit inbox. The customer email is optional. The worker starts with the API after database identity verification. It polls about every two seconds and shuts down before the database pool. Use `npm run notifications:status` for aggregate queue counts.

```mermaid
flowchart TD
    Event["Appointment event in the booking transaction"] --> Job["Pending job with an event snapshot"]
    Job --> Lease["Claim with SKIP LOCKED and a lease"]
    Lease --> Eligible{"Lease valid and reminder still eligible?"}
    Eligible -->|No| Skip["Skip or cancel stale reminder"]
    Eligible -->|Yes| Send["Send through local Mailpit"]
    Send -->|Accepted| Sent["Mark sent"]
    Send -->|Failed| Retry{"Attempts remaining?"}
    Retry -->|Yes| Job
    Retry -->|No| Failed["Mark failed"]
    Lease -->|"Lease expires"| Job
```

Event jobs are created by a database trigger in the same transaction. Rollback removes the event and its job. A replayed mutation does not enqueue a duplicate event. The job preserves details at event time and derives the private link when sending. Job payloads contain customer information and should be treated as private. Events for one appointment are delivered in order. Claims use a 60-second lease with a unique token. An expired lease can be reclaimed and a stale worker cannot acknowledge it.

The provider request times out after ten seconds. Backoff steps are 5, 10, 20 and 40 seconds, with a terminal failure after five failed attempts. A failed terminal job does not block later events. A delivery failure has no effect on a committed appointment. External delivery is at least once. If acceptance succeeds and acknowledgement fails, a duplicate remains possible. A stable Message-ID helps correlate attempts, and production delivery needs provider-side reconciliation.

An eligible confirmed appointment gets one reminder per version, due exactly 24 elapsed hours before the start, including across DST. A move cancels old reminder jobs and schedules an eligible new version. Cancellation also cancels retries. Expired and superseded reminders are skipped. Future reminders do not block immediate event emails. The repository checks the lease and current confirmed version under a shared appointment row lock before dispatch so a concurrent move or cancellation cannot invalidate the checked state during that dispatch.

Mailpit uses the loopback HTTP Send API and rejects redirected transport requests. The demo has no SMTP relay or production sender. See [local setup](local-setup.md), [testing](TESTING.md) and [deployment considerations](DEPLOYMENT.md).
