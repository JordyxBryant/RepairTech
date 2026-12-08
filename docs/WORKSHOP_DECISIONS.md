# RepairTrack workshop decisions

These decisions document how the workshop worksheet was adapted to the existing RepairTrack project.

## Step 1: language and tests
The existing repository is JavaScript using Node.js ES modules and Node's built-in `node:test`. This is verified by `package.json`, `src/status.js`, and `test/status.test.js`. The Python/pytest option in the worksheet does not match the existing repository.

## Step 2: stack
- Server framework: Express.
- Database: SQLite using better-sqlite3.
- Existing status logic: `src/status.js`; reused by the status API.

## Statuses
The existing approved specification (`spec.md`, REQ-5) defines exactly four statuses in order: Received, Diagnosing, In Repair, Ready for Pickup. The workshop's blank says "from Received to Archived", but that conflicts with REQ-5 and the existing status tests. Archived is treated as a separate future feature (REQ-9), not a fifth status.

## AC-I5: returning customer with another device
Match the customer using an existing phone number or email address, create a separate device record, and create a new ticket with a unique ticket number. Do not overwrite the first device or ticket.

## AC-D5: Ready for Pickup
Keep the ticket visible on the active dashboard, clearly show Ready for Pickup, and allow the technician to move it back to In Repair. Do not silently archive it; archiving is a separate feature.

## Scope note
The local prototype uses a demonstration technician identity. Authentication, customer self-service lookup, notifications, archiving, and production deployment remain future work. Performance criteria are measured by automated local tests and should not be represented as production performance.
