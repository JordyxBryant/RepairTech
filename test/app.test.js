import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createApp, createDatabase } from "../src/server.js";

async function withApp(run) {
  const db = createDatabase();
  const server = createServer(createApp({ db }));
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const base = `http://127.0.0.1:${address.port}`;
  try { await run(base, db); }
  finally { await new Promise(resolve => server.close(resolve)); db.close(); }
}

test("AC-I1: valid intake creates a uniquely numbered Received ticket", async () => {
  // Arrange
  await withApp(async base => {
    const payload = { name:"Taylor Morgan", phone:"555-0107", deviceType:"Laptop", model:"ThinkPad", issueCategory:"Battery / Power", issueDescription:"Does not hold charge" };
    // Act
    const response = await fetch(base+"/api/tickets", { method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify(payload) });
    const ticket = await response.json();
    // Assert
    assert.equal(response.status,201);
    assert.match(ticket.ticketNumber,/^RT-/);
    assert.equal(ticket.status,"Received");
    assert.ok(ticket.receivedAt);
  });
});

test("AC-I2: intake without phone or email is rejected and not saved", async () => {
  // Arrange
  await withApp(async base => {
    const payload = { name:"Taylor Morgan", deviceType:"Laptop", issueCategory:"Hardware", issueDescription:"Broken screen" };
    // Act
    const response = await fetch(base+"/api/tickets",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});
    const data = await response.json();
    // Assert
    assert.equal(response.status,400);
    assert.match(data.errors.contact,/phone number or email/);
    assert.equal((await (await fetch(base+"/api/tickets")).json()).tickets.length,0);
  });
});

test("AC-I3: blank issue description is rejected with a field-specific message", async () => {
  // Arrange
  await withApp(async base => {
    const payload = { name:"Taylor Morgan", phone:"555-0107", deviceType:"Laptop", issueCategory:"Hardware", issueDescription:" " };
    // Act
    const response = await fetch(base+"/api/tickets",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});
    const data = await response.json();
    // Assert
    assert.equal(response.status,400);
    assert.match(data.errors.issueDescription,/Issue description is required/);
  });
});

test("AC-I5: a returning customer can have a separate ticket for a second device", async () => {
  // Arrange
  await withApp(async base => {
    const send = payload => fetch(base+"/api/tickets",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});
    const first = {name:"Taylor Morgan",phone:"555-0107",deviceType:"Laptop",issueCategory:"Hardware",issueDescription:"Broken hinge"};
    // Act
    const one = await (await send(first)).json();
    const two = await (await send({...first,deviceType:"Tablet",issueDescription:"Cracked screen"})).json();
    // Assert
    assert.notEqual(one.ticketNumber,two.ticketNumber);
    const tickets = (await (await fetch(base+"/api/tickets")).json()).tickets;
    assert.equal(tickets.length,2);
    assert.equal(new Set(tickets.map(t=>t.customerName)).size,1);
  });
});

test("AC-D1: dashboard data includes ticket, customer, device, and status", async () => {
  // Arrange
  await withApp(async base => {
    await fetch(base+"/api/tickets",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:"Taylor Morgan",email:"taylor@example.com",deviceType:"Laptop",model:"ThinkPad",issueCategory:"Hardware",issueDescription:"No power"})});
    // Act
    const response = await fetch(base+"/api/tickets");
    const data = await response.json();
    // Assert
    assert.equal(response.status,200);
    assert.equal(data.tickets.length,1);
    assert.ok(data.tickets[0].ticketNumber);
    assert.equal(data.tickets[0].customerName,"Taylor Morgan");
    assert.equal(data.tickets[0].deviceType,"Laptop");
    assert.equal(data.tickets[0].status,"Received");
  });
});

test("AC-D2: an adjacent status change is saved and remains after a new request", async () => {
  // Arrange
  await withApp(async base => {
    const created = await (await fetch(base+"/api/tickets",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:"Taylor Morgan",phone:"555-0107",deviceType:"Laptop",issueCategory:"Hardware",issueDescription:"No power"})})).json();
    // Act
    const changed = await fetch(base+`/api/tickets/${created.id}/status`,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({status:"Diagnosing",expectedStatus:"Received",username:"tech1"})});
    const tickets = (await (await fetch(base+"/api/tickets")).json()).tickets;
    // Assert
    assert.equal(changed.status,200);
    assert.equal(tickets[0].status,"Diagnosing");
  });
});

test("AC-D3: skipping a status is rejected without changing the ticket", async () => {
  // Arrange
  await withApp(async base => {
    const created = await (await fetch(base+"/api/tickets",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:"Taylor Morgan",phone:"555-0107",deviceType:"Laptop",issueCategory:"Hardware",issueDescription:"No power"})})).json();
    // Act
    const response = await fetch(base+`/api/tickets/${created.id}/status`,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({status:"In Repair",expectedStatus:"Received",username:"tech1"})});
    const data = await response.json();
    // Assert
    assert.equal(response.status,400);
    assert.match(data.error,/Cannot change status/);
    assert.equal(data.status,"Received");
  });
});

test("AC-D5: Ready for Pickup remains on the active dashboard", async () => {
  // Arrange
  await withApp(async base => {
    const created = await (await fetch(base+"/api/tickets",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:"Taylor Morgan",phone:"555-0107",deviceType:"Laptop",issueCategory:"Hardware",issueDescription:"No power"})})).json();
    for (const [from,to] of [["Received","Diagnosing"],["Diagnosing","In Repair"],["In Repair","Ready for Pickup"]]) {
      const response = await fetch(base+`/api/tickets/${created.id}/status`,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({status:to,expectedStatus:from,username:"tech1"})});
      assert.equal(response.status,200);
    }
    // Act
    const data = await (await fetch(base+"/api/tickets")).json();
    // Assert
    assert.equal(data.tickets.length,1);
    assert.equal(data.tickets[0].status,"Ready for Pickup");
  });
});

test("status history records accepted changes and rejects stale screens", async () => {
  // Arrange
  await withApp(async base => {
    const created = await (await fetch(base+"/api/tickets",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:"Taylor Morgan",phone:"555-0107",deviceType:"Laptop",issueCategory:"Hardware",issueDescription:"No power"})})).json();
    // Act
    await fetch(base+`/api/tickets/${created.id}/status`,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({status:"Diagnosing",expectedStatus:"Received",username:"tech1"})});
    const stale = await fetch(base+`/api/tickets/${created.id}/status`,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({status:"Received",expectedStatus:"Received",username:"tech2"})});
    const history = await (await fetch(base+`/api/tickets/${created.id}/history`)).json();
    // Assert
    assert.equal(stale.status,409);
    assert.equal(history.history.length,1);
    assert.equal(history.history[0].from,"Received");
    assert.equal(history.history[0].to,"Diagnosing");
    assert.equal(history.history[0].username,"tech1");
  });
});

test("AC-I4: a valid intake returns its ticket number within two seconds", async () => {
  // Arrange
  await withApp(async base => {
    const payload = { name:"Taylor Morgan", phone:"555-0107", deviceType:"Laptop", issueCategory:"Hardware", issueDescription:"No power" };
    const started = performance.now();
    // Act
    const response = await fetch(base+"/api/tickets",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});
    const data = await response.json();
    const elapsed = performance.now() - started;
    // Assert
    assert.equal(response.status,201);
    assert.ok(data.ticketNumber);
    assert.ok(elapsed < 2000, `Intake took ${elapsed.toFixed(1)} ms`);
  });
});

test("AC-D4: dashboard returns 200 seeded tickets within two seconds", async () => {
  // Arrange
  await withApp(async (base, db) => {
    const customer = db.prepare("INSERT INTO customers (name, phone, email, created_at) VALUES (?, ?, ?, ?)").run("Demo Customer", "555-0100", "demo@example.com", "2026-12-08 12:00:00");
    const customerId = Number(customer.lastInsertRowid);
    const insertDevice = db.prepare("INSERT INTO devices (customer_id, device_type, model) VALUES (?, ?, ?)");
    const insertTicket = db.prepare("INSERT INTO tickets (ticket_number, device_id, issue_category, issue_description, status, received_at) VALUES (?, ?, ?, ?, ?, ?)");
    const seed = db.transaction(() => {
      for (let i = 1; i <= 200; i++) {
        const device = insertDevice.run(customerId, "Laptop", `Model ${i}`);
        insertTicket.run(`SEED-${String(i).padStart(3,"0")}`, Number(device.lastInsertRowid), "Hardware", "Seeded performance test ticket", "Received", "2026-12-08 12:00:00");
      }
    });
    seed();
    const started = performance.now();
    // Act
    const response = await fetch(base+"/api/tickets");
    const data = await response.json();
    const elapsed = performance.now() - started;
    // Assert
    assert.equal(response.status,200);
    assert.equal(data.tickets.length,200);
    assert.ok(elapsed < 2000, `Dashboard query took ${elapsed.toFixed(1)} ms for 200 tickets`);
    console.log(`AC-D4 local API measurement: ${elapsed.toFixed(1)} ms for 200 tickets`);
  });
});
