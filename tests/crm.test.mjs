import assert from "node:assert/strict";
import test from "node:test";
import { findColumn, parseCsv, toCsv } from "../lib/csv.ts";
import { certStatus, computeHealth } from "../lib/health.ts";

test("CSV preserves quotes, multiline names and missing final values", () => {
  const header = ["Partner", "Deal", "Amount"];
  const rows = [['A, "B"', "One\r\nTwo", ""], ["C", "Renewal", "0"]];
  assert.deepEqual(parseCsv(toCsv(header, rows)), [header, ...rows]);
});

test("Salesforce headers accept aliases and prefer the primary name", () => {
  const header = ["Name", " Opportunity NAME ", " Partner Account "];
  assert.equal(findColumn(header, "opportunity name", "name"), 1);
  assert.equal(findColumn(header, "partner", "partner account"), 2);
  assert.equal(findColumn(header, "amount"), -1);
});

test("expiry alerts include today and day 90 using UTC dates", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-01-01T23:59:59Z") });
  assert.equal(certStatus("2025-12-31").status, "Expired");
  assert.equal(certStatus("2026-01-01").status, "Expiring");
  assert.deepEqual(certStatus("2026-04-01"), { status: "Expiring", days: 90 });
  assert.equal(certStatus("2026-04-02").status, "Valid");
  assert.equal(certStatus("").status, "No expiry");
});

test("surplus certifications and repeated critical issues stay within score bounds", () => {
  assert.deepEqual(computeHealth({
    activeCertCount: 6,
    requiredCerts: 3,
    daysSinceLastEngagement: 30,
    openProblems: Array(3).fill({ severity: "Critical" }),
  }), {
    certScore: 100, problemScore: 0, engagementScore: 100,
    score: 75, label: "Healthy",
  });
});
