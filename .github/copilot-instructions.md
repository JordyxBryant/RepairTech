# RepairTrack project instructions

Read this file and `spec.md` before making changes. Preserve the existing JavaScript status module and its tests.

## Confirmed project decisions
- Language and tests: JavaScript ES modules; Node.js 20+; Node's built-in `node:test`.
- Server framework: Express.
- Database: SQLite using `better-sqlite3`.
- Existing status service: `src/status.js`. Reuse `allowedStatuses` and `changeStatus`; do not duplicate status rules in routes or UI.
- The approved status pipeline in `spec.md` is exactly four statuses: Received, Diagnosing, In Repair, Ready for Pickup. Do not add Archived to this pipeline. Archiving is a separate feature (REQ-9).
- Architecture: browser UI -> Express routes/services -> SQLite.
- Keep personal data limited to intake fields. Do not add unnecessary customer data.

## Human-decided acceptance criteria for this implementation
### Slice 1: Log a repair intake (UC-1, REQ-1 to REQ-4)
- AC-I1: A valid intake creates a uniquely numbered ticket with received date/time and status Received.
- AC-I2: At least one of phone or email is required. Invalid requests do not save.
- AC-I3: A blank issue description is rejected with a field-specific message.
- AC-I4: The confirmation response displays the ticket number immediately after a successful save.
- AC-I5: If an existing customer brings a second device, reuse the matching customer record when phone or email matches, create a separate device record, and create a separate ticket number. Never overwrite the earlier ticket.

### Slice 2: Active-tickets dashboard (REQ-6, REQ-7, REQ-10 to REQ-13)
- AC-D1: The dashboard lists active tickets with ticket number, customer, device, issue, and current status.
- AC-D2: A permitted Forward or Back action changes exactly one adjacent status and remains changed after reload.
- AC-D3: A skipped status is rejected; the saved status and history remain unchanged.
- AC-D4: The dashboard query is tested with 200 seeded active tickets. Record measured results honestly; do not claim the 2-second target without evidence.
- AC-D5: A ticket at Ready for Pickup remains visible on the active dashboard, is clearly marked Ready for Pickup, and offers Back to In Repair. It is not silently archived.

## Implementation rules
- Validate all intake fields on the server before writing.
- Use database uniqueness for ticket numbers.
- Store status history with each accepted change, including from, to, username, and local timestamp to the second.
- Check a status update against the current database status at submission time. Reject stale requests.
- Use parameterized SQL.
- Add tests named with the relevant AC-ID. Mark Arrange, Act, Assert in test comments.
- Do not weaken or rewrite existing tests to make a change pass.
- If this file or `spec.md` does not answer a question, ask before guessing.
- Keep UI simple and accessible. Avoid exposing stack traces or database details to users.
- Update README with accurate setup and test instructions. Clearly identify any prototype limitation.
