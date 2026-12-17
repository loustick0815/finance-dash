import { describe, it, expect } from "vitest";
import { projectCashflow, projectFlatAverage, projectVariableTrend } from "../forecast";

describe("projectCashflow", () => {
  const base = {
    fixedIncomeCents: 300000,
    fixedExpenseCents: 120000,
    variableIncomeHistory: [10000, 20000],
    variableExpenseHistory: [50000, 50000, 50000, 50000],
    startMonth: new Date(2027, 0, 1),
    horizonMonths: 3,
  };

  it("zählt Fixkosten nicht doppelt und bildet Einnahmen, Ausgaben und Saldo", () => {
    const r = projectCashflow(base);
    expect(r.map((m) => m.month)).toEqual(["2027-01", "2027-02", "2027-03"]);
    expect(r[0].incomeCents).toBe(300000 + 15000);
    expect(r[0].expenseCents).toBe(120000 + 50000);
    expect(r[0].netCents).toBe(315000 - 170000);
  });

  it("kumuliert den Saldo über die Monate", () => {
    const r = projectCashflow(base);
    expect(r[2].cumulativeNetCents).toBe(r[0].netCents + r[1].netCents + r[2].netCents);
  });

  it("liefert ohne Historie nur die Verträge", () => {
    const r = projectCashflow({ ...base, variableIncomeHistory: [], variableExpenseHistory: [] });
    expect(r[0].netCents).toBe(300000 - 120000);
  });
});

describe("Projektionen", () => {
  it("Trend fällt nie unter 0", () => {
    const p = projectVariableTrend([100000, 50000, 10000, 1000], 6);
    expect(Math.min(...p)).toBeGreaterThanOrEqual(0);
  });

  it("Durchschnitt ist flach", () => {
    expect(projectFlatAverage([100, 300], 2)).toEqual([200, 200]);
  });
});
