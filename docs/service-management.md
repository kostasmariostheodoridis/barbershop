# Service management

The owner uses `/admin/services` to create, edit, deactivate and reactivate services. Service prices accept a decimal separator of either comma or period, and are stored as integer euro cents. Each service has a duration in minutes. Inactive services leave the public catalog while remaining available for historical references.

Service changes require owner access and approved origin. Saving the service and its audit entry is atomic. If the record changed after the edit form was opened, the API returns a version conflict and the owner must reopen the current entry. Existing appointments preserve their recorded price and duration.

Assign services to staff in [employee management](employee-management.md). See the [testing guide](TESTING.md) for database coverage.
