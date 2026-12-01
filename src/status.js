const STATUSES = Object.freeze([
  "Received",
  "Diagnosing",
  "In Repair",
  "Ready for Pickup"
]);

export function stageIndex(status) {
  return STATUSES.indexOf(status);
}

export function isAllowedChange(current, selected) {
  const currentIndex = stageIndex(current);
  const selectedIndex = stageIndex(selected);

  return currentIndex !== -1 &&
    selectedIndex !== -1 &&
    Math.abs(currentIndex - selectedIndex) === 1;
}

export function allowedStatuses(current) {
  const index = stageIndex(current);

  if (index === -1) {
    return [];
  }

  return STATUSES.filter((status, statusIndex) =>
    Math.abs(statusIndex - index) === 1
  );
}

export function rejectionMessage(current, selected) {
  return `Cannot change status from ${current} to ${selected}. Allowed: ${allowedStatuses(current).join(", ")}.`;
}

function formatTimestamp(now) {
  if (typeof now === "string" && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(now)) {
    return now;
  }

  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new TypeError("now must be a date or timestamp string");
  }

  const pad = (value) => String(value).padStart(2, "0");

  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

export function changeStatus(ticket, selected, username, now) {
  if (!isAllowedChange(ticket.status, selected)) {
    return {
      ok: false,
      ticket,
      message: rejectionMessage(ticket.status, selected)
    };
  }

  const historyEntry = {
    from: ticket.status,
    to: selected,
    username,
    at: formatTimestamp(now)
  };

  return {
    ok: true,
    ticket: {
      ...ticket,
      status: selected,
      history: [...ticket.history, historyEntry]
    },
    message: null
  };
}
