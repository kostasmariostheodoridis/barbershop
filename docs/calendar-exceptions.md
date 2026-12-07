# Calendar exceptions

The owner can create, edit, deactivate or reactivate exceptions in `/admin/exceptions`. Holidays apply to the whole shop. Leave applies to one employee. An exceptional closure may apply to either. All-day ranges include both dates. Partial closures apply to one local date with a start and end time. Overlapping exceptions are allowed and availability subtracts their union.

Exceptions are stored independently from weekly schedules and do not rewrite existing appointments. There is no automatic national holiday import or recurring annual holiday schedule. Owner access, origin validation, schema checks and optimistic versions protect updates. Changes and audit records commit together. See [weekly schedules](weekly-schedules.md) and the [booking engine](BOOKING_ENGINE.md).
