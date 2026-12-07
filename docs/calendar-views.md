# Owner calendar views

The owner can switch between day, week and month, navigate periods, jump to Today and filter by employee. Weeks start Monday. The protected filter includes inactive staff for historical visibility. Calendar selection does not modify staff qualifications or the manual booking form. Successful operations can move the selection to the assigned employee and local date.

The calendar API reads a bounded period and returns appointment snapshots and the employee catalog. Unknown valid employee UUIDs return no appointments. Dates and view navigation use date-only operations. To query appointments, PostgreSQL converts the period boundaries from local midnight to instants and tests half-open overlap. This includes appointments crossing midnight and excludes appointments ending at the opening boundary or beginning at the closing boundary. A week crossing DST can contain 167 or 169 elapsed hours.

Cancelled appointments remain visible. Original price and duration are preserved in snapshots, and private booking tokens are omitted. See [live calendar](live-calendar.md) for refresh and authorization behavior.
