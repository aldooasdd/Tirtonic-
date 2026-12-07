import { test } from "node:test";
import assert from "node:assert/strict";
import { pilihKodeUnik, hitungTotal, cocokMutasi, jatuhTempo, kodeLink } from "../src/lib/chat-order-logic";

test("kode unik tidak bentrok", () => {
  const dipakai = new Set(Array.from({ length: 998 }, (_, i) => i + 1)); // 1..998 terpakai
  assert.equal(pilihKodeUnik(dipakai, () => 0), 999);
  assert.equal(pilihKodeUnik(new Set([...dipakai, 999])), null);
  const k = pilihKodeUnik(new Set())!;
  assert.ok(k >= 1 && k <= 999);
});

test("total & gratis ongkir", () => {
  assert.deepEqual(hitungTotal(400_000, 20_000, 123, 500_000), { ongkir: 20_000, gratis: false, total: 419_877 });
  assert.deepEqual(hitungTotal(500_000, 20_000, 123, 500_000), { ongkir: 0, gratis: true, total: 499_877 });
  assert.equal(hitungTotal(1_250_000, 0, 123, 500_000).total, 1_249_877); // ambil di toko
});

test("cocok mutasi persis", () => {
  const ps = [{ id: "a", total: 100 }, { id: "b", total: 200 }, { id: "c", total: 200 }];
  assert.equal(cocokMutasi(100, ps).cocok?.id, "a");
  assert.equal(cocokMutasi(200, ps).cocok, null); // ambigu
  assert.equal(cocokMutasi(200, ps).kandidat.length, 2);
  assert.equal(cocokMutasi(300, ps).kandidat.length, 0);
});

test("pengingat & kedaluwarsa", () => {
  const t0 = new Date("2026-12-07T00:00:00Z");
  const at = (h: number) => new Date(t0.getTime() + h * 3_600_000);
  assert.deepEqual(jatuhTempo(t0, at(5)), []);
  assert.deepEqual(jatuhTempo(t0, at(6)), ["ingat6"]);
  assert.deepEqual(jatuhTempo(t0, at(21)), ["ingat6", "ingat20"]);
  assert.deepEqual(jatuhTempo(t0, at(24)), ["kedaluwarsa"]);
  assert.match(kodeLink(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8])), /^[A-Z2-9]{8}$/);
});
