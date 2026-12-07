# Appointment operations

Customers book one service at a time in `/booking`. A slot requires an assigned, active employee and a saved business and employee schedule. The confirmation shows the service, original price and duration, time in the business timezone and a reference. Payment is handled in the shop.

The private link opens `/booking/manage`. The URL fragment holds the token and is not included in the initial HTTP request. The management page passes the token as a bearer credential to fetch the current receipt or change options. Customers can move or cancel confirmed appointments within the recorded cutoff. An invalid token returns no receipt. Booking and movement retries reuse the same request ID.

Owners can add phone or walk-in bookings, review customer and staff details, move or cancel appointments, and record completed or no-show outcomes. The live calendar and appointment snapshots preserve historical price and service information. Customer contacts are matched on exact name and normalized phone. Public booking does not replace existing contact details. Owners can update a customer record from the client directory without rewriting earlier appointment or notification snapshots.

The [booking engine](BOOKING_ENGINE.md) describes concurrency and cutoff behavior. See [calendar views](calendar-views.md), [notifications](notifications.md) and [testing](TESTING.md) for related behavior.
