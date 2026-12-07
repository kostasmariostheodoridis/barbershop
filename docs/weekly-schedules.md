# Weekly schedules

In `/admin/schedules`, save the shop schedule, then each employee's independent schedule. Use multiple shifts where needed. A day without a shift is closed. Separate overnight shifts at midnight. The editor accepts 24:00 only as an end. Copying the business schedule to an employee prepares an independent draft that still needs to be saved. The sample schedule button also prepares a draft.

Schedules are linked by UUID and use ISO weekdays and local minutes. Renaming staff preserves their schedule. A configured flag distinguishes an unconfigured schedule from a saved closed week. New employees receive a schedule row automatically. Each break fits inside one work period. Adjacent shifts are allowed, while overlapping work periods or overlapping breaks are rejected. Schedule replacement uses an expected version and commits its audit record with the update. Deferred constraints check break containment at commit, including when a period moves between schedules.

See [local setup](local-setup.md) for initializing a fictional schedule and [calendar exceptions](calendar-exceptions.md) for specific date changes.
