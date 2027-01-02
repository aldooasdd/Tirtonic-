"use client";

import { useEffect, useRef, useState } from "react";
import { RE_FOTO, RE_PRODUK, RE_TABEL, ketAman, altAman, pecahKonten, pecahTabel, tabelKeMd } from "@/lib/artikel-blok";
import { kompresGambar } from "@/components/FileKompres";
import { uploadFotoArtikel, cariProdukArtikel } from "@/app/dashboard/actions";

// Editor WYSIWYG artikel: tebal/miring/paragraf/ukuran font + sisip FOTO dan CAROUSEL PRODUK di tengah artikel.
// Disimpan ke hidden input (name) dalam format mini-markdown (**tebal**, *miring*, ## / ###,
// baris "![ket](url "alt")" = foto, baris "[[produk:id,id]]" = carousel, baris "| a | b |" = tabel, [teks](url) = link) → dirender halaman artikel.
// ponytail: execCommand deprecated tapi zero-dep & jalan di semua browser.

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const fotoHtml = (src: string, ket: string, alt = "") =>
  `<figure data-blok="foto" data-src="${esc(src)}" contenteditable="false" class="rt-blok"><img src="${esc(src)}" alt=""><figcaption contenteditable="true" data-ph="Tulis keterangan foto…">${esc(ket)}</figcaption><small data-alt contenteditable="true" data-ph="Alt teks untuk Google, mis. Yonex Backpack hitam tampak depan">${esc(alt)}</small><button type="button" data-hapus title="Hapus foto">×</button></figure>`;

/** URL link yang boleh: http(s) atau path internal; link redirect Google Docs dibuka ke tujuan aslinya. */
function urlAman(href: string | null): string | null {
  if (!href) return null;
  try {
    const u = new URL(href, "https://tirtonic.com");
    if (/(^|\.)google\.com$/.test(u.hostname) && u.pathname === "/url" && u.searchParams.get("q")) return urlAman(u.searchParams.get("q"));
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (/^(www\.)?tirtonic\.com$/.test(u.hostname)) return u.pathname + u.search + u.hash; // internal → path
    return u.href.replace(/[()\s]/g, encodeURIComponent);
  } catch {
    return null;
  }
}

const namaProduk = new Map<string, string>(); // id → nama, hanya untuk label di editor
const produkHtml = (ids: string[], nama: string[] = ids.map((id) => namaProduk.get(id)).filter((n): n is string => !!n)) =>
  `<div data-blok="produk" data-ids="${esc(ids.join(","))}" contenteditable="false" class="rt-blok rt-produk"><b>Carousel produk · ${ids.length} produk</b>${nama.length ? `<span>${esc(nama.join(" · "))}</span>` : ""}<button type="button" data-hapus title="Hapus carousel">×</button></div>`;

// Tabel: kotak tak bisa diedit sebagai teks, tiap sel bisa diketik; baris pertama = judul kolom.
const selHtml = (tag: string, isi = "") => `<${tag} contenteditable="true">${esc(isi)}</${tag}>`;
const tabelHtml = (rows: string[][]) =>
  `<div data-blok="tabel" contenteditable="false" class="rt-blok rt-tabel"><table><tbody>${rows.map((r, i) => `<tr>${r.map((c) => selHtml(i ? "td" : "th", c)).join("")}</tr>`).join("")}</tbody></table>` +
  `<div class="rt-tbtn"><button type="button" data-t="baris+">+ Baris</button><button type="button" data-t="kolom+">+ Kolom</button><button type="button" data-t="baris-">− Baris</button><button type="button" data-t="kolom-">− Kolom</button></div><button type="button" data-hapus title="Hapus tabel">×</button></div>`;
export const TABEL_BARU = tabelKeMd([["Kolom 1", "Kolom 2", "Kolom 3"], ["", "", ""], ["", "", ""]]);

/** Ubah ukuran tabel di editor: tambah/kurangi baris (min. judul + 1) atau kolom (min. 1). */
function ubahTabel(blok: HTMLElement, aksi: string) {
  const trs = [...blok.querySelectorAll("tr")];
  const kol = trs[0]?.children.length ?? 0;
  if (aksi === "baris+") {
    const tr = document.createElement("tr");
    tr.innerHTML = Array.from({ length: kol }, () => selHtml("td")).join("");
    trs[trs.length - 1]?.after(tr);
  } else if (aksi === "baris-" && trs.length > 2) trs[trs.length - 1].remove();
  else if (aksi === "kolom+") trs.forEach((tr, i) => tr.insertAdjacentHTML("beforeend", selHtml(i ? "td" : "th")));
  else if (aksi === "kolom-" && kol > 1) trs.forEach((tr) => tr.lastElementChild?.remove());
}

// mini-markdown → HTML (isi awal editor saat edit artikel).
function mdToHtml(md: string) {
  const inlineHtml = (s: string) =>
    esc(s)
      .replace(/\[([^\]\n]+)\]\(((?:https?:\/\/|\/)[^\s)]+)\)/g, '<a href="$2">$1</a>')
      .replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>").replace(/\*([^*\n]+)\*/g, "<i>$1</i>");
  const lines = md.split("\n");
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    // ≥2 baris "|" berurutan = tabel (aturan sama dengan halaman artikel)
    let j = i;
    while (j < lines.length && RE_TABEL.test(lines[j].trim())) j++;
    if (j - i >= 2) { out.push(tabelHtml(pecahTabel(lines.slice(i, j)))); i = j - 1; continue; }
    out.push(baris(lines[i]));
  }
  return out.join("");

  function baris(line: string) {
    const f = RE_FOTO.exec(line.trim()), p = RE_PRODUK.exec(line.trim());
    if (f) return fotoHtml(f[2], f[1], f[3] ?? "");
    if (p) return produkHtml(p[1].split(",").map((x) => x.trim()).filter(Boolean));
    const h = /^(#{2,3})\s+(.*)$/.exec(line);
    if (h) return `<${h[1] === "##" ? "h2" : "h3"}>${inlineHtml(h[2])}</${h[1] === "##" ? "h2" : "h3"}>`;
    return line.trim() ? `<div>${inlineHtml(line)}</div>` : "<div><br></div>";
  }
}

// HTML editor → mini-markdown.
function nodeToMd(n: Node): string {
  if (n.nodeType === Node.TEXT_NODE) return n.nodeValue ?? "";
  const el = n as HTMLElement;
  if (el.dataset?.blok === "foto") {
    const alt = altAman(el.querySelector("[data-alt]")?.textContent ?? "");
    return `\n![${ketAman(el.querySelector("figcaption")?.textContent ?? "")}](${el.dataset.src}${alt ? ` "${alt}"` : ""})\n`;
  }
  if (el.dataset?.blok === "produk") return `\n[[produk:${el.dataset.ids}]]\n`;
  if (el.dataset?.blok === "tabel") return `\n${tabelKeMd([...el.querySelectorAll("tr")].map((tr) => [...tr.children].map((c) => c.textContent ?? "")))}\n`;
  const tag = el.tagName.toLowerCase();
  if (tag === "br") return "\n";
  let inner = "";
  el.childNodes.forEach((c) => { inner += nodeToMd(c); });
  if (tag === "a") { const u = urlAman(el.getAttribute("href")); return u && inner.trim() ? `[${inner.replace(/[[\]*]/g, "")}](${u})` : inner; }
  if (tag === "b" || tag === "strong") return `**${inner}**`;
  if (tag === "i" || tag === "em") return `*${inner}*`;
  if (tag === "h1" || tag === "h2") return `\n## ${inner}`; // ukuran besar
  if (tag === "h3" || tag === "h4" || tag === "h5" || tag === "h6") return `\n### ${inner}`; // ukuran sedang
  if (tag === "div" || tag === "p") return `\n${inner}`; // tiap blok = baris baru
  return inner;
}

function serialize(root: HTMLElement): string {
  let out = "";
  root.childNodes.forEach((n) => { out += nodeToMd(n); });
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

const PENANDA = "\u2063BLOK\u2063";
const PENANDA_AKHIR = "\u2063AKHIR\u2063";

/** HTML tempelan (Google Docs / Word / web) → mini-markdown: paragraf, tebal, miring, subjudul ikut;
 *  pembungkus, warna, font, dll. dibuang. Docs menandai tebal lewat style font-weight, bukan <b>. */
export function htmlKeMd(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const jalan = (n: Node): string => {
    if (n.nodeType === Node.TEXT_NODE) return (n.nodeValue ?? "").replace(/\s+/g, " ");
    if (n.nodeType !== Node.ELEMENT_NODE) return "";
    const el = n as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (["script", "style", "meta", "title", "head"].includes(tag)) return "";
    if (tag === "br") return "\n";
    if (tag === "table") {
      const rows = [...el.querySelectorAll("tr")].map((tr) => [...tr.querySelectorAll("th,td")].map((c) => (c.textContent ?? "").replace(/\s+/g, " ").trim()));
      return rows.some((r) => r.some(Boolean)) ? `\n${tabelKeMd(rows.length > 1 ? rows : [...rows, rows[0].map(() => "")])}\n` : "";
    }
    let inner = "";
    el.childNodes.forEach((c) => { inner += jalan(c); });
    const st = el.getAttribute("style") ?? "";
    const tebalGaya = /font-weight:\s*(bold|[6-9]00)/i.test(st);
    const tipis = /font-weight:\s*(normal|[1-4]00)/i.test(st); // pembungkus <b> Google Docs
    const tebal = (tag === "b" || tag === "strong") ? !tipis : tebalGaya;
    const miring = tag === "i" || tag === "em" || /font-style:\s*italic/i.test(st);
    const bungkus = (t: string, m: string) => t.split("\n").map((l) => (l.trim() ? `${m}${l.trim()}${m}` : l)).join("\n");
    if (tag === "a") { const u = urlAman(el.getAttribute("href")); return u && inner.trim() ? `[${inner.replace(/[[\]*]/g, "").trim()}](${u})` : inner; }
    if (/^h[12]$/.test(tag)) return `\n## ${inner.replace(/\*/g, "").trim()}\n`;
    if (/^h[3-6]$/.test(tag)) return `\n### ${inner.replace(/\*/g, "").trim()}\n`;
    if (["p", "div", "li", "tr", "blockquote", "section", "article"].includes(tag)) return `\n${inner}\n`;
    if (tebal && miring) return bungkus(inner, "***").replace(/\*\*\*/g, "**");
    if (tebal) return bungkus(inner, "**");
    if (miring) return bungkus(inner, "*");
    return inner;
  };
  return jalan(doc.body).split("\n").map((l) => l.trim()).join("\n").replace(/\n{2,}/g, "\n").replace(/\*\*\s*\*\*/g, "").trim();
}

/** Sisip blok (baris md "![..](..)" / "[[produk:..]]") TEPAT di posisi kursor: paragraf dipotong di situ.
 *  Caranya: taruh penanda di kursor → serialize → ganti penanda jadi baris blok → render ulang dari md
 *  (jalan untuk struktur DOM apa pun, termasuk hasil paste). Tanpa kursor → di akhir. Kembalikan elemen blok baru. */
/** Tempel md di posisi kursor (seleksi dihapus dulu), kursor pindah ke akhir tempelan. */
/** Kursor di dalam blok (keterangan foto, sel tabel) → pindah ke tepat sesudah blok itu,
 *  supaya penanda sisip tidak masuk ke isi blok. */
function luarBlok(root: HTMLElement, range: Range | null): Range | null {
  if (!range || !root.contains(range.startContainer)) return range;
  const n = range.startContainer;
  const blok = (n instanceof HTMLElement ? n : n.parentElement)?.closest(".rt-blok");
  if (!blok || !root.contains(blok)) return range;
  const r = document.createRange();
  r.setStartAfter(blok);
  r.collapse(true);
  return r;
}

export function tempelMd(root: HTMLElement, range: Range | null, tempel: string) {
  range = luarBlok(root, range);
  if (range && root.contains(range.startContainer)) {
    range.deleteContents();
    range.insertNode(document.createTextNode(PENANDA));
  }
  let md = serialize(root);
  // subjudul tak boleh menempel ke teks di kiri/kanannya → selalu baris sendiri
  // subjudul & tabel tak boleh menempel ke teks di kiri/kanannya → selalu baris sendiri
  const awal = /^[#|]/.test(tempel) ? "\n" : "";
  const akhir = /(^|\n)[#|][^\n]*$/.test(tempel) ? "\n" : "";
  md = md.includes(PENANDA) ? md.replace(PENANDA, awal + tempel + akhir + PENANDA_AKHIR) : `${md}\n${tempel}${akhir}${PENANDA_AKHIR}`;
  root.innerHTML = mdToHtml(md.replace(/\n{3,}/g, "\n\n"));
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n: Node | null;
  while ((n = w.nextNode())) {
    const i = n.nodeValue?.indexOf(PENANDA_AKHIR) ?? -1;
    if (i < 0) continue;
    n.nodeValue = n.nodeValue!.replace(PENANDA_AKHIR, "");
    const r = document.createRange();
    r.setStart(n, i);
    r.collapse(true);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(r);
    break;
  }
}

export function sisipBlok(root: HTMLElement, range: Range | null, blokMd: string): HTMLElement | null {
  range = luarBlok(root, range);
  if (range && root.contains(range.startContainer)) {
    const c = range.cloneRange();
    c.collapse(true);
    c.insertNode(document.createTextNode(PENANDA));
  }
  let md = serialize(root);
  const di = md.indexOf(PENANDA);
  // urutan blok baru = jumlah blok (foto/produk/tabel) sebelum penanda
  const idx = pecahKonten((di >= 0 ? md.slice(0, di) : md) + "\n").filter((x) => x.t !== "teks").length;
  md = di >= 0 ? md.replace(PENANDA, `\n${blokMd}\n`) : `${md}\n${blokMd}\n`;
  md = md.split("\n").map((l) => l.trim() ? l.replace(/\s+$/, "") : "").join("\n").replace(/\n{3,}/g, "\n\n");
  root.innerHTML = mdToHtml(md.trim() + "\n");
  const semua = [...root.querySelectorAll<HTMLElement>(".rt-blok")];
  return semua[idx] ?? null;
}

type Prod = Awaited<ReturnType<typeof cariProdukArtikel>>[number];

export default function RichText({ name, defaultValue = "", rows = 14 }: { name: string; defaultValue?: string; rows?: number }) {
  const edRef = useRef<HTMLDivElement>(null);
  const hidRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const rangeRef = useRef<Range | null>(null);
  const [unggah, setUnggah] = useState(false);
  const [picker, setPicker] = useState(false);
  const [q, setQ] = useState("");
  const [hasil, setHasil] = useState<Prod[]>([]);
  const [pilih, setPilih] = useState<Prod[]>([]);

  // isi awal + pakai tag <b>/<i> (bukan span style) biar serialisasi bersih.
  useEffect(() => {
    if (edRef.current) edRef.current.innerHTML = mdToHtml(defaultValue);
    try { document.execCommand("styleWithCSS", false, "false"); } catch { /* abaikan */ }
    sync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // cari produk (jeda 300 ms)
  useEffect(() => {
    if (!picker) return;
    const t = setTimeout(() => { cariProdukArtikel(q).then(setHasil).catch(() => setHasil([])); }, 300);
    return () => clearTimeout(t);
  }, [q, picker]);

  function sync() {
    if (edRef.current && hidRef.current) hidRef.current.value = serialize(edRef.current);
  }
  function simpanKursor() {
    const sel = window.getSelection();
    if (sel?.rangeCount && edRef.current?.contains(sel.anchorNode)) rangeRef.current = sel.getRangeAt(0).cloneRange();
  }
  function cmd(c: string) {
    edRef.current?.focus();
    document.execCommand(c);
    sync();
  }
  function link() {
    const sel = window.getSelection();
    const di = (sel?.anchorNode instanceof HTMLElement ? sel.anchorNode : sel?.anchorNode?.parentElement)?.closest("a");
    if (!sel || (sel.isCollapsed && !di)) { alert("Pilih (blok) teks yang mau dijadikan link dulu."); return; }
    const u = prompt("URL link (mis. /product/yonex-backpack atau https://…). Kosongkan untuk hapus link:", di?.getAttribute("href") ?? "");
    if (u === null) return;
    edRef.current?.focus();
    if (di && sel.isCollapsed) { const r = document.createRange(); r.selectNodeContents(di); sel.removeAllRanges(); sel.addRange(r); }
    const aman = urlAman(u.trim());
    if (!u.trim()) document.execCommand("unlink");
    else if (aman) document.execCommand("createLink", false, aman);
    else alert("URL tidak valid. Pakai https://… atau /halaman.");
    sync();
  }
  function block(tag: string) {
    edRef.current?.focus();
    document.execCommand("formatBlock", false, tag); // <h2>=besar, <h3>=sedang, <div>=normal
    sync();
  }

  function sisip(blokMd: string) {
    const root = edRef.current;
    if (!root) return;
    const el = sisipBlok(root, rangeRef.current, blokMd);
    sync();
    // kursor: foto → kotak keterangan, tabel → sel pertama, carousel → baris sesudahnya
    let target: Node | null = el?.querySelector("figcaption,th") ?? null;
    if (!target && el) {
      if (!el.nextElementSibling) el.after(Object.assign(document.createElement("div"), { innerHTML: "<br>" }));
      target = el.nextElementSibling;
    }
    if (target) {
      const r = document.createRange();
      r.selectNodeContents(target);
      if ((target as HTMLElement).tagName !== "TH") r.collapse(true); // judul kolom contoh langsung terpilih → tinggal ketik
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(r);
      rangeRef.current = r.cloneRange();
      (target as HTMLElement).focus?.();
    }
  }

  async function unggahFoto(f: File) {
    setUnggah(true);
    try {
      const fd = new FormData();
      fd.set("file", await kompresGambar(f, 2000));
      const r = await uploadFotoArtikel(fd);
      if (r.url) sisip(`![](${r.url})`);
      else alert(r.error ?? "Upload gagal.");
    } finally {
      setUnggah(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const btn = "rounded-md border border-gray-300 px-2.5 py-1 text-xs text-gray-700 hover:border-primary hover:text-primary disabled:opacity-50";
  return (
    <div>
      <div className="mb-1.5 flex flex-wrap gap-1.5">
        <button type="button" onClick={() => cmd("bold")} className={`${btn} font-extrabold`} title="Tebal">B</button>
        <button type="button" onClick={() => cmd("italic")} className={`${btn} italic`} title="Miring">I</button>
        <button type="button" onClick={() => cmd("insertParagraph")} className={btn} title="Paragraf baru">¶</button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={link} className={`${btn} underline`} title="Jadikan link (pilih teks dulu)">Link</button>
        <span className="mx-1 w-px self-stretch bg-gray-200" />
        <button type="button" onClick={() => block("<h2>")} className={`${btn} font-extrabold`} title="Font besar">A+</button>
        <button type="button" onClick={() => block("<h3>")} className={`${btn} font-bold`} title="Font sedang">A</button>
        <button type="button" onClick={() => block("<div>")} className={btn} title="Font normal">a</button>
        <span className="mx-1 w-px self-stretch bg-gray-200" />
        <button type="button" onClick={() => fileRef.current?.click()} disabled={unggah} className={btn} title="Sisipkan foto di posisi kursor">{unggah ? "Mengunggah…" : "+ Foto"}</button>
        <button type="button" onClick={() => { setPicker((v) => !v); setPilih([]); }} className={btn} title="Sisipkan carousel produk di posisi kursor">+ Produk</button>
        <button type="button" onClick={() => sisip(TABEL_BARU)} className={btn} title="Sisipkan tabel di posisi kursor">+ Tabel</button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) unggahFoto(f); }} />
      </div>

      {picker && (
        <div className="mb-2 rounded-xl border border-gray-200 bg-gray-50 p-3">
          <input value={q} onChange={(e) => setQ(e.target.value)} autoFocus placeholder="Cari produk…" className="field bg-white" />
          <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto">
            {hasil.map((p) => {
              const on = pilih.some((x) => x.id === p.id);
              return (
                <li key={p.id}>
                  <button type="button" onClick={() => setPilih((v) => (on ? v.filter((x) => x.id !== p.id) : [...v, p]))} className={`flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm ${on ? "bg-primary/10 text-primary" : "hover:bg-white"}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {p.gambar ? <img src={p.gambar} alt="" className="h-9 w-9 shrink-0 rounded object-cover" /> : <span className="h-9 w-9 shrink-0 rounded bg-gray-200" />}
                    <span className="min-w-0 flex-1 truncate">{p.nama}</span>
                    <span className="text-xs text-gray-400">{on ? "✓ dipilih" : "pilih"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="mt-2 flex items-center justify-end gap-2">
            <button type="button" onClick={() => setPicker(false)} className={btn}>Batal</button>
            <button
              type="button"
              disabled={!pilih.length}
              onClick={() => { pilih.forEach((p) => namaProduk.set(p.id, p.nama)); sisip(`[[produk:${pilih.map((p) => p.id).join(",")}]]`); setPicker(false); setPilih([]); }}
              className="rounded-md bg-primary px-3 py-1 text-xs font-semibold text-white disabled:opacity-40"
            >
              Sisipkan carousel ({pilih.length})
            </button>
          </div>
        </div>
      )}

      <style dangerouslySetInnerHTML={{ __html: `.rt-editor h2{font-size:1.5rem;font-weight:800;line-height:1.3;margin:.5rem 0}.rt-editor h3{font-size:1.2rem;font-weight:700;line-height:1.3;margin:.4rem 0}
.rt-blok{position:relative;margin:.75rem 0;white-space:normal}
.rt-blok img{display:block;width:100%;max-width:420px;aspect-ratio:3/2;object-fit:cover;border-radius:8px;background:#f3f4f6}
.rt-blok figcaption{margin-top:4px;max-width:420px;font-size:12px;color:#6b7280;outline:none;border-bottom:1px dashed #d1d5db}
.rt-blok figcaption:empty:before,.rt-blok [data-alt]:empty:before{content:attr(data-ph);color:#9ca3af}
.rt-blok [data-alt]{display:block;margin-top:4px;max-width:420px;font-size:11px;color:#6b7280;outline:none;border-bottom:1px dashed #e5e7eb}
.rt-blok [data-alt]:before{content:"Alt: ";color:#9ca3af}
.rt-editor a{color:#146b52;text-decoration:underline}
.rt-produk{display:flex;flex-direction:column;gap:2px;max-width:420px;border:1px dashed #146b52;border-radius:10px;padding:10px 32px 10px 12px;background:#f0f7f4;font-size:12px;color:#146b52}
.rt-produk span{color:#4b5563}
.rt-blok [data-hapus]{position:absolute;top:6px;left:388px;width:24px;height:24px;border-radius:999px;background:#fff;border:1px solid #e5e7eb;font-size:14px;line-height:1;color:#374151}
.rt-produk [data-hapus]{left:auto;right:6px}
.rt-tabel{max-width:640px;padding-top:4px;overflow-x:auto}
.rt-tabel table{width:100%;border-collapse:collapse;font-size:12px;white-space:normal}
.rt-tabel th,.rt-tabel td{border:1px solid #d1d5db;padding:4px 6px;min-width:64px;vertical-align:top;outline:none;text-align:left}
.rt-tabel th{background:#f3f4f6;font-weight:700}
.rt-tabel th:focus,.rt-tabel td:focus{box-shadow:inset 0 0 0 2px #146b52}
.rt-tbtn{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}
.rt-tbtn button{border:1px solid #d1d5db;border-radius:6px;padding:1px 8px;font-size:11px;color:#374151;background:#fff}
.rt-tbtn button:hover{border-color:#146b52;color:#146b52}
.rt-tabel [data-hapus]{top:auto;bottom:0;left:auto;right:0}` }} />
      <div
        ref={edRef}
        contentEditable
        suppressContentEditableWarning
        onInput={sync}
        onKeyUp={simpanKursor}
        onMouseUp={simpanKursor}
        onBlur={simpanKursor}
        onPaste={(e) => {
          // tempelan dari Docs/Word: format penting (tebal, miring, subjudul, paragraf) ikut, pembungkus HTML dibuang
          e.preventDefault();
          // di dalam sel tabel / keterangan foto: tempel teks polos satu baris saja
          if ((e.target as HTMLElement).closest?.("th,td,figcaption,[data-alt]")) {
            document.execCommand("insertText", false, e.clipboardData.getData("text/plain").replace(/\s+/g, " ").trim());
            sync();
            return;
          }
          const html = e.clipboardData.getData("text/html");
          const teks = html ? htmlKeMd(html) : e.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n").trim();
          const sel = window.getSelection();
          if (edRef.current) tempelMd(edRef.current, sel?.rangeCount ? sel.getRangeAt(0) : null, teks);
          simpanKursor();
          sync();
        }}
        onKeyDown={(e) => {
          const t = e.target as HTMLElement;
          if (e.key === "Enter" && t.closest?.("figcaption,[data-alt],th,td")) e.preventDefault();
          // Tab di tabel = pindah sel (Shift+Tab mundur); Tab di sel terakhir = baris baru
          const sel = t.closest?.("th,td");
          if (e.key === "Tab" && sel) {
            e.preventDefault();
            const blok = sel.closest<HTMLElement>(".rt-tabel")!;
            let semua = [...blok.querySelectorAll<HTMLElement>("th,td")];
            let i = semua.indexOf(sel as HTMLElement) + (e.shiftKey ? -1 : 1);
            if (i >= semua.length) { ubahTabel(blok, "baris+"); semua = [...blok.querySelectorAll<HTMLElement>("th,td")]; sync(); }
            i = Math.max(0, i);
            const r = document.createRange();
            r.selectNodeContents(semua[i]);
            const s = window.getSelection();
            s?.removeAllRanges();
            s?.addRange(r);
            semua[i].focus();
          }
        }}
        onClick={(e) => {
          const h = (e.target as HTMLElement).closest("[data-hapus]");
          if (h) { h.closest(".rt-blok")?.remove(); sync(); }
          const tb = (e.target as HTMLElement).closest<HTMLElement>("[data-t]");
          const blok = tb?.closest<HTMLElement>(".rt-tabel");
          if (tb && blok) { ubahTabel(blok, tb.dataset.t!); sync(); }
        }}
        style={{ minHeight: `${rows * 1.6}rem` }}
        className="rt-editor field whitespace-pre-wrap text-sm leading-relaxed focus:outline-none"
      />
      <input ref={hidRef} type="hidden" name={name} />
    </div>
  );
}
