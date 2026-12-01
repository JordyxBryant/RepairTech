import test from "node:test";
import assert from "node:assert/strict";
import {
  allowedStatuses,
  changeStatus,
  isAllowedChange,
  rejectionMessage,
  stageIndex
} from "../src/status.js";

const makeTicket = (status = "Received", history = []) => ({
  id: "T-1042",
  status,
  history
});

test("stageIndex returns the position of each status", () => {
  assert.equal(stageIndex("Received"), 0);
  assert.equal(stageIndex("Diagnosing"), 1);
  assert.equal(stageIndex("In Repair"), 2);
  assert.equal(stageIndex("Ready for Pickup"), 3);
});

test("stageIndex returns -1 for an unknown status", () => {
  assert.equal(stageIndex("Waiting"), -1);
});

test("a ticket can move one stage forward", () => {
  assert.equal(isAllowedChange("Received", "Diagnosing"), true);
  assert.equal(isAllowedChange("Diagnosing", "In Repair"), true);
  assert.equal(isAllowedChange("In Repair", "Ready for Pickup"), true);
});

test("a ticket can move one stage backward", () => {
  assert.equal(isAllowedChange("Diagnosing", "Received"), true);
  assert.equal(isAllowedChange("In Repair", "Diagnosing"), true);
  assert.equal(isAllowedChange("Ready for Pickup", "In Repair"), true);
});

test("the same status and skipped stages are not allowed", () => {
  assert.equal(isAllowedChange("In Repair", "In Repair"), false);
  assert.equal(isAllowedChange("Received", "In Repair"), false);
  assert.equal(isAllowedChange("Ready for Pickup", "Diagnosing"), false);
});

test("unknown statuses are not allowed", () => {
  assert.equal(isAllowedChange("Waiting", "Received"), false);
  assert.equal(isAllowedChange("Received", "Waiting"), false);
});

test("allowedStatuses returns the choices next to the current stage", () => {
  assert.deepEqual(allowedStatuses("Received"), ["Diagnosing"]);
  assert.deepEqual(allowedStatuses("Diagnosing"), ["Received", "In Repair"]);
  assert.deepEqual(allowedStatuses("In Repair"), ["Diagnosing", "Ready for Pickup"]);
  assert.deepEqual(allowedStatuses("Ready for Pickup"), ["In Repair"]);
});

test("allowedStatuses returns an empty list for an unknown status", () => {
  assert.deepEqual(allowedStatuses("Waiting"), []);
});

test("rejectionMessage lists the choices for the current stage", () => {
  assert.equal(
    rejectionMessage("Received", "In Repair"),
    "Cannot change status from Received to In Repair. Allowed: Diagnosing."
  );
});

test("an accepted change updates the status and adds a history entry", () => {
  const ticket = makeTicket();
  const result = changeStatus(ticket, "Diagnosing", "tech1", "2026-10-23 14:05:09");

  assert.equal(result.ok, true);
  assert.equal(result.ticket.status, "Diagnosing");
  assert.deepEqual(result.ticket.history, [{
    from: "Received",
    to: "Diagnosing",
    username: "tech1",
    at: "2026-10-23 14:05:09"
  }]);
  assert.equal(result.message, null);
});

test("a correction adds a new history entry without changing the earlier one", () => {
  const earlierEntry = {
    from: "Diagnosing",
    to: "In Repair",
    username: "tech1",
    at: "2026-10-23 14:05:09"
  };
  const ticket = makeTicket("In Repair", [earlierEntry]);
  const result = changeStatus(ticket, "Diagnosing", "tech2", "2026-10-23 14:06:30");

  assert.equal(result.ok, true);
  assert.equal(result.ticket.status, "Diagnosing");
  assert.equal(result.ticket.history.length, 2);
  assert.deepEqual(result.ticket.history[0], earlierEntry);
  assert.equal(result.ticket.history[1].from, "In Repair");
  assert.equal(result.ticket.history[1].to, "Diagnosing");
  assert.equal(result.ticket.history[1].username, "tech2");
});

test("a rejected change leaves the ticket and its history unchanged", () => {
  const ticket = makeTicket();
  const result = changeStatus(ticket, "In Repair", "tech1", "2026-10-23 14:05:09");

  assert.equal(result.ok, false);
  assert.equal(result.ticket, ticket);
  assert.equal(result.ticket.status, "Received");
  assert.deepEqual(result.ticket.history, []);
  assert.equal(
    result.message,
    "Cannot change status from Received to In Repair. Allowed: Diagnosing."
  );
});

test("a Date value is recorded to the nearest second using local time", () => {
  const localDate = new Date(2026, 9, 23, 14, 5, 9);
  const result = changeStatus(makeTicket(), "Diagnosing", "tech1", localDate);

  assert.equal(result.ticket.history[0].at, "2026-10-23 14:05:09");
});

test("an invalid time value is rejected when recording an accepted change", () => {
  assert.throws(
    () => changeStatus(makeTicket(), "Diagnosing", "tech1", "not-a-time"),
    /now must be a date or timestamp string/
  );
});
