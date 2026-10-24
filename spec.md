# RepairTrack · Feature F2: Update ticket status

This is the spec from the "From Story to Spec" worksheet. It is the input for any prompt that builds
this feature. Attach it in Copilot Chat with `#file:spec.md`.

The spec has two layers:

- **Behavior layer** (human-led): rules, examples, and acceptance criteria.
- **Technical layer** (AI-drafted, human-verified): the interface the code must follow.

## Traceability

| Source | ID | Text |
|---|---|---|
| User story | S2 | As a technician, I want to move a repair ticket one stage forward, or one stage back to fix a mistake, so that the ticket always shows where the device really is, and the history shows who changed it and when. |
| SRS | REQ-5 | The system shall support exactly four ticket statuses, in this order: Received, Diagnosing, In Repair, Ready for Pickup. |
| SRS | REQ-6 | The system shall allow a logged-in technician to change a ticket's status to the next stage or back to the previous stage. |
| SRS | REQ-7 | If a technician selects a status that is not adjacent to the current one, the system shall reject the change, display the allowed statuses, and leave the ticket status unchanged. |
| SRS | REQ-8 | The system shall record the date, time, and technician username of every status change and keep that history for the life of the ticket. |
| Use case | UC-2 | Update Ticket Status |

## Rules

- **R1.** A change is accepted only if the new status is exactly 1 position away from the current one in the order Received, Diagnosing, In Repair, Ready for Pickup. The same status, or 2 or more positions away, is rejected. The ticket stays as it was, and the message reads `Cannot change status from <current> to <selected>. Allowed: <list>.`
- **R2.** The pipeline is a line, not a loop. Received offers only Diagnosing, Ready for Pickup offers only In Repair, and Diagnosing and In Repair offer two choices each.
- **R3.** Each accepted change adds exactly one history entry: old status, new status, username, date and time to the second, shop local time. Rejected attempts and ticket creation add none. A correction is a new entry. Earlier entries are never edited or deleted.
- **R4.** The change is checked against the status saved at the moment of submitting, not the status the page showed when it was opened.

## Acceptance criteria

| ID | Given | When | Then |
|----|-------|------|------|
| F2-AC1 | a ticket is in Received | tech1 selects Diagnosing | the ticket shows "Diagnosing" and the history has one new entry: Received -> Diagnosing, tech1, date and time to the second |
| F2-AC2 | a ticket is in In Repair | the technician selects Diagnosing to fix a mistake | the ticket shows "Diagnosing", a new history entry is added, and the earlier entries are unchanged |
| F2-AC3 | a ticket is in Received | the technician selects In Repair (skipping a stage) | the status stays "Received", no history entry is added, and "Cannot change status from Received to In Repair. Allowed: Diagnosing." is shown |
| F2-AC4 | a ticket is in Ready for Pickup | the technician opens the status choices | only "In Repair" is offered: no forward stage and no Received option |
| F2-AC5 | a ticket is saved as In Repair, but another technician's screen still shows Diagnosing | that technician selects Received | the status stays "In Repair", no history entry is added, and "Cannot change status from In Repair to Received. Allowed: Diagnosing, Ready for Pickup." is shown |

Boundary examples for F2-AC1 to F2-AC3 (1 away is accepted, 0 and 2 away are rejected):

| Input | Result |
|---|---|
| `isAllowedChange("Received", "Diagnosing")` | `true` |
| `isAllowedChange("In Repair", "Diagnosing")` | `true` |
| `isAllowedChange("Received", "In Repair")` | `false` |
| `isAllowedChange("In Repair", "In Repair")` | `false` |
| `isAllowedChange("Ready for Pickup", "Received")` | `false` |

Examples for R2, F2-AC4:

| Input | Result |
|---|---|
| `allowedStatuses("Received")` | `["Diagnosing"]` |
| `allowedStatuses("Diagnosing")` | `["Received", "In Repair"]` |
| `allowedStatuses("Ready for Pickup")` | `["In Repair"]` |

Examples for R3, F2-AC1, F2-AC3:

| Input | Result |
|---|---|
| New ticket (0 entries). tech1 selects Diagnosing at 2026-10-23 14:05:09 | 1 entry: Received -> Diagnosing, tech1, 2026-10-23 14:05:09 |
| tech1 selects Received at 2026-10-23 14:06:30 | 2 entries; entry 1 unchanged |
| tech1 selects In Repair (2 away from Received) | rejected, still 2 entries |

Examples for R4, F2-AC5:

| Input | Result |
|---|---|
| Ticket saved as Diagnosing, two screens show Diagnosing. Screen A selects In Repair | accepted |
| Screen B then selects Received | rejected: "Cannot change status from In Repair to Received. Allowed: Diagnosing, Ready for Pickup." |
| Screen B selects In Repair instead | rejected (0 away, already In Repair) |

## Interface (technical layer: AI-drafted, human-verified)

All functions live in `src/status.js` (change the path if your repo uses another one). They are pure: no
DOM, no storage, no network, and they never change their inputs. The caller passes in the current time.
Tests call them directly.

- `stageIndex(status) → 0 to 3 | -1`
  - Position of `status` in the order Received (0), Diagnosing (1), In Repair (2), Ready for Pickup (3).
  - Returns `-1` if `status` is not one of the four names.
- `isAllowedChange(current, selected) → true | false`
  - `true` only when the two positions differ by exactly 1 (R1).
- `allowedStatuses(current) → string[]`
  - The statuses the ticket may move to, in pipeline order (R2).
- `rejectionMessage(current, selected) → string`
  - `"Cannot change status from X to Y. Allowed: A, B."` with the allowed statuses from `allowedStatuses(current)`, separated by a comma and a space.
- `changeStatus(ticket, selected, username, now) → { ok, ticket, message }`
  - If the change is allowed (R1): returns `ok: true` and a new ticket with `status` set to `selected` and one new entry added to the end of `history` (R3). `message` is `null`.
  - If it is not allowed: returns `ok: false`, the same ticket unchanged, and `message` set to `rejectionMessage(...)`.
  - The check uses `ticket.status` as passed in. The caller passes the status as saved (R4).

### Data shapes

```js
// A ticket (only the fields this feature uses)
{
  id: "T-1042",
  status: "Received" | "Diagnosing" | "In Repair" | "Ready for Pickup",
  history: HistoryEntry[],   // oldest first; empty for a new ticket
}

// A history entry, added by changeStatus after each accepted change
{ from: "Received", to: "Diagnosing", username: "tech1", at: "2026-10-23 14:05:09" }
```

### Input

- The status choices shown to the technician come from `allowedStatuses`.
- UI code calls the pure functions; it never re-implements their rules.

## Parked questions (answered by other features)

- Where is the history shown, who can see it, and in what order? → ticket detail page.
- Is the history still there after a reload? → storage (REQ-8 needs its own AC and a storage test).
- Does the dashboard show the new status right away? → dashboard feature (REQ-12).
- What happens to status changes on an archived ticket? → archive feature (REQ-9).

## Out of scope for F2

Login, the dashboard layout, customer email notifications, archiving, the history screen, page styling,
and saving to a database.
