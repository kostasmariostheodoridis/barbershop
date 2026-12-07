# Booking engine

The engine intersects saved business and employee schedules, then removes breaks, active exceptions and occupied employee intervals. It requires active staff with the selected service qualification. The complete service duration plus before and after buffers must fit. A customer can select a particular barber or let the repository choose from qualified employees at the selected instant.

Local weekly rules use the business IANA timezone. Actual occupancy and appointment timestamps use UTC instants. The Temporal engine enumerates real minutes, skips nonexistent spring-forward times, and distinguishes repeated autumn times by offset. It also checks adjacent days for intervals crossing midnight. The demo defaults are a 60-minute notice, a 60-day horizon, 15-minute slots, and zero buffers. Owner manual bookings waive the public notice requirement. The date and the availability result are read from a repeatable-read snapshot. See [availability](availability.md) for setup.

```mermaid
sequenceDiagram
    actor Customer
    participant Web as Next.js
    participant API as Fastify
    participant DB as PostgreSQL
    Customer->>Web: Select service, employee and date
    Web->>API: Request available slots
    API->>DB: Read schedules, policy and occupancy
    API-->>Customer: Eligible UTC instants with local labels
    Customer->>Web: Submit slot, expected price and duration, request ID
    Web->>API: Validate booking request
    API->>DB: Recheck slot and write in one transaction
    alt Commit
        DB-->>API: Appointment and event saved
        API-->>Customer: Confirmation and private management link
    else Stale quote or occupied slot
        API-->>Customer: HTTP 409 with a refresh prompt
    end
```

## Transaction and conflict handling

```mermaid
flowchart TD
    A["Begin and acquire transaction advisory lock"] --> B{"Known request ID?"}
    B -->|"Same payload"| Replay["Return the existing appointment"]
    B -->|"Different payload"| Conflict["Roll back and respond 409"]
    B -->|"New request"| C["Load current booking rules and confirm quote"]
    C --> D{"Slot fits current rules?"}
    D -->|No| Conflict
    D -->|Yes| E["Write customer, appointment, snapshots and event"]
    E --> F{"GiST exclusion accepts occupancy?"}
    F -->|No| Conflict
    F -->|Yes| G["Commit appointment, queue changes and revision"]
```

The GiST constraint compares half-open occupied intervals per employee, including buffers. Cancelled appointments release occupancy. Availability previews can become stale, so database constraints remain the final guard. Different employees can be scheduled at the same instant even though this installation serializes relevant writes with a transaction advisory lock.

Movements retain the recorded price and duration, exclude the appointment's own occupancy during evaluation, and use an expected version plus a mutation idempotency key. A failed movement preserves the original slot. Owners may override the customer cancellation or rescheduling cutoff, subject to eligibility and conflict checks. See [appointment operations](appointments.md).
