import { test } from "node:test";
import assert from "node:assert/strict";
import { cocokkan, urai } from "../src/lib/terjual";

const P = [
  { id: "grip", nama: "Grip Tenis Toalson Ultra Grip Tacky and Thinner Tenis" },
  { id: "hitam", nama: "Baju Tenis Nike Polo BNWT Hitam ORIGINAL" },
  { id: "putih", nama: "Baju Tenis Nike Polo BNWT Putih ORIGINAL" },
  { id: "mach", nama: "Solinco Mach-10" },
  { id: "b3", nama: "Bola Tennis HEAD Tour XT Tenis Ball isi 3" },
  { id: "b4", nama: "Bola Tennis HEAD Tour XT Tenis Ball isi 4" },
];
const satu = (n: string) => [...cocokkan(P, [{ n, q: 1 }]).keys()][0] ?? null;

test("urai: buang kurung SKU, pisah varian", () => {
  assert.deepEqual(urai("Grip X (TT-1730908062868735139) (1004015003004048)"), { nama: "Grip X", varian: null });
  assert.deepEqual(urai("Raket Dunlop CX 200 98 (305g) - G2"), { nama: "Raket Dunlop CX 200 98 (305g)", varian: "G2" });
});

test("cocokkan: pecahan varian, nama longgar, ragu = tidak dihitung", () => {
  assert.equal(satu("Baju Tenis Nike Polo BNWT ORIGINAL - Hitam,XL"), "hitam"); // pecahan per warna
  assert.equal(satu("Grip Toalson Ultra - HITAM"), "grip"); // nota offline diketik bebas
  assert.equal(satu("Senar Solinco Mach-10 - BIRU/18"), "mach"); // nama web lebih pendek
  assert.equal(satu("Bola Tennis HEAD Tour XT Tenis Ball isi 3 Original - Default"), "b3");
  assert.equal(satu("Bola HEAD Tour XT"), null); // isi 3 atau 4? → seri, jangan tebak
  assert.equal(satu("Jasa Stringing 4 Knots"), null);
  assert.equal(cocokkan(P, [{ n: "Grip Toalson Ultra", q: 3 }, { n: "Grip Tenis Toalson Ultra Grip Tacky and Thinner Tenis (1004015003004048)", q: 2 }]).get("grip"), 5);
});
