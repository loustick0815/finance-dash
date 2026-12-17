import { describe, it, expect } from "vitest";
import { detectContractsFromTransactions } from "@/server/services/contracts";

function tx(id: number, payee: string, amountCents: number, bookingDate: string) {
  return { id, payee, amountCents, bookingDate, categoryId: null };
}

describe("detectContractsFromTransactions", () => {
  it("erkennt monatliche Zahlungen (z.B. Netflix) als Vertrag", () => {
    const txs = [
      tx(1, "Netflix International", -1299, "2025-01-15"),
      tx(2, "Netflix International", -1299, "2025-02-15"),
      tx(3, "Netflix International", -1299, "2025-03-16"),
      tx(4, "Netflix International", -1299, "2025-04-14"),
    ];
    const contracts = detectContractsFromTransactions(txs);
    expect(contracts).toHaveLength(1);
    expect(contracts[0].intervalType).toBe("MONTHLY");
    expect(contracts[0].averageAmountCents).toBe(-1299);
    expect(contracts[0].transactionIds).toEqual([1, 2, 3, 4]);
  });

  it("erkennt jährliche Zahlungen (z.B. Versicherung) als Vertrag", () => {
    const txs = [tx(1, "Allianz Versicherung", -45000, "2024-06-01"), tx(2, "Allianz Versicherung", -45000, "2025-06-02")];
    const contracts = detectContractsFromTransactions(txs);
    expect(contracts).toHaveLength(1);
    expect(contracts[0].intervalType).toBe("YEARLY");
  });

  it("ignoriert einmalige/unregelmäßige Zahlungen", () => {
    const txs = [
      tx(1, "Amazon Einkauf", -2000, "2025-01-05"),
      tx(2, "Amazon Einkauf", -3500, "2025-01-20"),
      tx(3, "Amazon Einkauf", -1200, "2025-03-11"),
    ];
    const contracts = detectContractsFromTransactions(txs);
    expect(contracts).toHaveLength(0);
  });

  it("trennt unterschiedliche Beträge desselben Empfängers (z.B. Amazon-Einkäufe vs. Prime)", () => {
    const txs = [
      tx(1, "Amazon", -799, "2025-01-10"),
      tx(2, "Amazon", -799, "2025-02-10"),
      tx(3, "Amazon", -799, "2025-03-10"),
      tx(4, "Amazon", -5000, "2025-01-20"),
      tx(5, "Amazon", -3000, "2025-02-25"),
    ];
    const contracts = detectContractsFromTransactions(txs);
    expect(contracts).toHaveLength(1);
    expect(contracts[0].averageAmountCents).toBe(-799);
  });

  it("behält das Vorzeichen für wiederkehrendes Einkommen (z.B. Gehalt) bei", () => {
    const txs = [
      tx(1, "Arbeitgeber GmbH", 280000, "2025-01-02"),
      tx(2, "Arbeitgeber GmbH", 280000, "2025-02-02"),
      tx(3, "Arbeitgeber GmbH", 280000, "2025-03-02"),
    ];
    const contracts = detectContractsFromTransactions(txs);
    expect(contracts).toHaveLength(1);
    expect(contracts[0].averageAmountCents).toBe(280000);
    expect(contracts[0].averageAmountCents).toBeGreaterThan(0);
  });
});
