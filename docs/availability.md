# Availability setup

The owner assigns active services to each employee, saves a recurring shop schedule, and saves an independent recurring schedule for each eligible employee. A saved empty schedule represents an intentional closure. Unconfigured staff are excluded from bookable slots.

The public page shows slots for the selected service, date and employee, or combines same-time slots from eligible employees when choosing anyone. Only the administratively configured working hours are visible as availability. Private notes on exceptions stay outside the catalog and availability response.

Availability accounts for the complete service duration, the employee's occupied appointments, buffers, closures, lead time and the date horizon. The booking slot grid and schedule editor's suggested times are independent. The [booking engine](BOOKING_ENGINE.md) explains how actual instants and DST are handled. The [integration tests](TESTING.md) verify persisted rules and exact slot boundaries.
