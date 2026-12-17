import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import Database from "better-sqlite3";

test("Salesforce reimports keep deals and notes within each vendor", async (t) => {
  // Resolve the extensionless local imports that Next normally handles.
  const hooks = registerHooks({
    resolve(name, context, next) {
      return next(name.startsWith("./") && context.parentURL?.endsWith(".ts")
        ? name + ".ts" : name, context);
    },
  });
  t.after(() => hooks.deregister());
  const { importDeals, parseSalesforceCsv } = await import("../lib/deal-import.ts");
  const db = new Database(":memory:");
  globalThis.__nexoraDb = db;
  t.after(() => {
    delete globalThis.__nexoraDb;
    db.close();
  });
  db.exec(`
    CREATE TABLE partners(id INTEGER PRIMARY KEY, vendor_id, name);
    INSERT INTO partners VALUES (11, 1, 'Acme'), (22, 2, 'Acme');
    CREATE TABLE deals(id INTEGER PRIMARY KEY, partner_id, customer, title,
      value, stage, support_provided, registered_date, closed_date, salesforce_id, notes);
  `);
  const record = { salesforceId: "123", partnerName: "Acme", customer: "Buyer",
    title: "Renewal", value: 10, stage: "Won", closeDate: "" };
  for (const vendor of [1, 2]) {
    assert.equal(importDeals([record], vendor).imported, 1);
    db.prepare("UPDATE deals SET notes = ? WHERE partner_id = ?").run("Note " + vendor, vendor * 11);
  }
  for (const vendor of [2, 1]) {
    assert.equal(importDeals([{ ...record, value: vendor * 100 }], vendor).updated, 1);
  }
  assert.deepEqual(db.prepare("SELECT partner_id, value, notes FROM deals ORDER BY id").all(), [
    { partner_id: 11, value: 100, notes: "Note 1" },
    { partner_id: 22, value: 200, notes: "Note 2" },
  ]);

  const partial = parseSalesforceCsv("Partner,Name,Id\nAcme,Renewal,123\nAcme,New deal,456");
  assert.equal(importDeals(partial.records, 1).imported, 1);
  assert.equal(importDeals(partial.records, 1).updated, 2);
  assert.deepEqual(db.prepare("SELECT customer, value FROM deals WHERE partner_id = 11 ORDER BY id").all(), [
    { customer: "Buyer", value: 100 },
    { customer: "New deal", value: 0 },
  ]);
  const zero = parseSalesforceCsv("Partner,Name,Id,Amount\nAcme,Renewal,123,0");
  assert.equal(importDeals(zero.records, 1).updated, 1);
  assert.equal(db.prepare("SELECT value FROM deals WHERE id = 1").get().value, 0);
});
