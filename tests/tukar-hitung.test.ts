import { test } from "node:test";
import assert from "node:assert/strict";
import { hitungSelisih, masihBoleh } from "../src/lib/tukar-hitung";

test("selisih: lebih mahal bayar, lebih murah hangus", () => {
  assert.deepEqual(hitungSelisih(2_209_000, 2_500_000), { selisih: 291_000, hangus: 0 });
  assert.deepEqual(hitungSelisih(2_209_000, 1_900_000), { selisih: 0, hangus: 309_000 });
});

test("tukar hanya ≤3 hari setelah Diterima", () => {
  const now = Date.parse("2026-12-07T10:00:00Z");
  const o = (status: string, at: string) => ({ status, deliveredAt: new Date(at), updatedAt: new Date(at) });
  assert.equal(masihBoleh(o("DELIVERED", "2026-12-04T11:00:00Z"), now), true);
  assert.equal(masihBoleh(o("DELIVERED", "2026-12-04T09:00:00Z"), now), false);
  assert.equal(masihBoleh(o("SHIPPED", "2026-12-07T09:00:00Z"), now), false);
});
