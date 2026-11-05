# Daily and weekly owner calendar

The owner appointments page now supports day/week selection, previous/next period, Today and an employee filter. Weeks run from Monday through Sunday. Selecting a date in weekly mode displays its containing week; selecting a day's button opens that day. The responsive weekly board uses seven columns with horizontal scrolling on wide screens, two columns on tablets and one column on narrow screens.

The staff filter includes active and inactive employees from the protected staff catalog. Inactive staff retain historical appointment visibility. Filtering does not change the employee's status, qualifications, schedule or the separate manual-booking form. When a new or moved appointment succeeds while a specific filter is selected, the calendar switches to its assigned employee and date so the result remains visible; an all-staff filter stays all-staff.

## Data and boundaries

`GET /api/admin/appointments?date=YYYY-MM-DD&view=day|week&employeeId=UUID` remains owner-only. view defaults to day and employeeId is optional. Unknown valid employee IDs return an empty result. Malformed dates, unsupported views, invalid employee IDs and arbitrary range parameters are rejected. Clients cannot request an unbounded date range.

The response includes appointments and the complete protected employee catalog, which keeps filter choices available even when a period has no appointments. Existing repository callers using list(date) retain daily behavior.

Shared date-only helpers compute Monday/Sunday and navigation in UTC without depending on the browser's timezone or DST. SQL converts the first date's midnight and the day after the last date's midnight using the business timezone. Queries use half-open interval overlap: end_at > period_start and start_at < period_end. This includes appointments crossing midnight while excluding one ending exactly at the beginning or starting exactly at the end. DST weeks can have 167 or 169 elapsed hours without losing calendar dates.

Each day groups overlapping appointments using their local start and last occupied appointment instant (end minus one millisecond). A cross-midnight appointment can therefore appear on both affected days, with its date range shown. Cancelled appointments remain visible with their status. Price and service details continue to use the original appointment snapshots. Private management tokens are omitted from the calendar response.

## Live updates

The existing SSE connection refreshes the selected day/week and employee filter. Changing any selection aborts the old request and creates a new snapshot scope; old results cannot overwrite the current filter. Queued refreshes remain coalesced, and open manual/rescheduling forms remain intact. Reconnect, visibility recovery and polling fallback continue to reload the selected period.

## Verification

55 unit/API tests cover existing behavior plus Monday/Sunday selection, month/year rollover, leap days, invalid/extreme navigation, DST date-only weeks, query validation and trusted owner filter forwarding.

`npm run db:verify-bookings` then `npm run db:verify-calendar` uses a new isolated fictional database. It verifies daily compatibility, weekly boundaries, neighboring week exclusion, per-employee/unknown-employee filtering, inactive staff/history, private-token omission and exact interval boundaries across spring/fall DST weeks.

`npm run test:booking-http` additionally verifies the real Next proxy/API/PostgreSQL filtered weekly response, staff choices and existing live reconnect/logout flow. Typecheck and web build also pass. Main appointments and the user's EUR 16 haircut remain unchanged. Joint manual UI testing is deferred until the end as requested.

Next: monthly calendar view; employee account access and other management features remain later milestones.
