import express from "express";
import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { changeStatus } from "./status.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function initializeDatabase(db) {
  db.pragma("foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT,
      email TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS devices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      device_type TEXT NOT NULL,
      model TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_number TEXT NOT NULL UNIQUE,
      device_id INTEGER NOT NULL REFERENCES devices(id),
      issue_category TEXT NOT NULL,
      issue_description TEXT NOT NULL,
      status TEXT NOT NULL,
      received_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS status_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL REFERENCES tickets(id),
      from_status TEXT NOT NULL,
      to_status TEXT NOT NULL,
      username TEXT NOT NULL,
      changed_at TEXT NOT NULL
    );
  `);
  return db;
}

function localTimestamp(date = new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function ticketNumber() {
  return `RT-${Date.now()}-${randomUUID().slice(0, 6).toUpperCase()}`;
}

export function createApp(options = {}) {
  const databasePath = options.databasePath ?? path.join(__dirname, "..", "data", "repairtrack.sqlite");
  if (!options.db && databasePath !== ":memory:") mkdirSync(path.dirname(databasePath), { recursive: true });
  const db = options.db ?? new Database(databasePath);
  initializeDatabase(db);

  const app = express();
  app.use(express.json());
  app.use(express.static(path.join(__dirname, "..", "public")));

  app.get("/api/health", (_req, res) => res.json({ ok: true }));

  app.post("/api/tickets", (req, res) => {
    const name = String(req.body.name ?? "").trim();
    const phone = String(req.body.phone ?? "").trim();
    const email = String(req.body.email ?? "").trim();
    const deviceType = String(req.body.deviceType ?? "").trim();
    const model = String(req.body.model ?? "").trim();
    const issueCategory = String(req.body.issueCategory ?? "").trim();
    const issueDescription = String(req.body.issueDescription ?? "").trim();

    const errors = {};
    if (!name) errors.name = "Customer name is required.";
    if (!phone && !email) errors.contact = "Enter a phone number or email address.";
    if (!deviceType) errors.deviceType = "Device type is required.";
    if (!issueCategory) errors.issueCategory = "Issue category is required.";
    if (!issueDescription) errors.issueDescription = "Issue description is required.";
    if (Object.keys(errors).length) return res.status(400).json({ errors });

    const now = localTimestamp();
    const createTicket = db.transaction(() => {
      let customer = null;
      if (email) {
        customer = db.prepare("SELECT * FROM customers WHERE lower(email) = lower(?) LIMIT 1").get(email);
      }
      if (!customer && phone) {
        customer = db.prepare("SELECT * FROM customers WHERE phone = ? LIMIT 1").get(phone);
      }

      let customerId;
      if (customer) {
        customerId = customer.id;
        db.prepare("UPDATE customers SET name = ?, phone = COALESCE(NULLIF(?, ''), phone), email = COALESCE(NULLIF(?, ''), email) WHERE id = ?")
          .run(name, phone, email, customerId);
      } else {
        const result = db.prepare("INSERT INTO customers (name, phone, email, created_at) VALUES (?, ?, ?, ?)")
          .run(name, phone || null, email || null, now);
        customerId = Number(result.lastInsertRowid);
      }

      const deviceResult = db.prepare("INSERT INTO devices (customer_id, device_type, model) VALUES (?, ?, ?)")
        .run(customerId, deviceType, model);
      const deviceId = Number(deviceResult.lastInsertRowid);
      const number = ticketNumber();
      const ticketResult = db.prepare("INSERT INTO tickets (ticket_number, device_id, issue_category, issue_description, status, received_at) VALUES (?, ?, ?, ?, 'Received', ?)")
        .run(number, deviceId, issueCategory, issueDescription, now);
      return { id: Number(ticketResult.lastInsertRowid), ticketNumber: number, status: "Received", receivedAt: now };
    });

    try {
      return res.status(201).json(createTicket());
    } catch {
      return res.status(500).json({ error: "The ticket could not be saved. Please try again." });
    }
  });

  app.get("/api/tickets", (_req, res) => {
    const tickets = db.prepare(`
      SELECT t.id, t.ticket_number AS ticketNumber, t.issue_category AS issueCategory,
        t.issue_description AS issueDescription, t.status, t.received_at AS receivedAt,
        c.name AS customerName, c.phone, c.email, d.device_type AS deviceType, d.model
      FROM tickets t
      JOIN devices d ON d.id = t.device_id
      JOIN customers c ON c.id = d.customer_id
      WHERE t.status != 'Archived'
      ORDER BY t.id DESC
    `).all();
    res.json({ tickets });
  });

  app.get("/api/tickets/:id/history", (req, res) => {
    const history = db.prepare(`
      SELECT from_status AS "from", to_status AS "to", username, changed_at AS at
      FROM status_history WHERE ticket_id = ? ORDER BY id
    `).all(req.params.id);
    res.json({ history });
  });

  app.patch("/api/tickets/:id/status", (req, res) => {
    const ticket = db.prepare("SELECT id, status FROM tickets WHERE id = ?").get(req.params.id);
    if (!ticket) return res.status(404).json({ error: "Ticket not found." });

    const selected = String(req.body.status ?? "");
    const expectedStatus = String(req.body.expectedStatus ?? "");
    if (expectedStatus !== ticket.status) {
      const allowed = (awaitlessAllowed(ticket.status)).join(", ");
      return res.status(409).json({
        error: `This ticket changed on another screen. Current status is ${ticket.status}. Allowed: ${allowed}.`,
        status: ticket.status
      });
    }

    const result = changeStatus({ id: String(ticket.id), status: ticket.status, history: [] }, selected,
      String(req.body.username ?? "technician").trim() || "technician", new Date());
    if (!result.ok) return res.status(400).json({ error: result.message, status: ticket.status });

    const update = db.transaction(() => {
      db.prepare("UPDATE tickets SET status = ? WHERE id = ? AND status = ?")
        .run(result.ticket.status, ticket.id, ticket.status);
      const entry = result.ticket.history[0];
      db.prepare("INSERT INTO status_history (ticket_id, from_status, to_status, username, changed_at) VALUES (?, ?, ?, ?, ?)")
        .run(ticket.id, entry.from, entry.to, entry.username, entry.at);
    });
    update();
    res.json({ ok: true, status: result.ticket.status });
  });

  return app;
}

function awaitlessAllowed(status) {
  const order = ["Received", "Diagnosing", "In Repair", "Ready for Pickup"];
  const index = order.indexOf(status);
  return index < 0 ? [] : order.filter((item, i) => Math.abs(i - index) === 1);
}

export function createDatabase(databasePath = ":memory:") {
  return initializeDatabase(new Database(databasePath));
}

export { localTimestamp };
