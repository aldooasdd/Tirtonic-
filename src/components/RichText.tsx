"use client";

import { useEffect, useRef, useState } from "react";
import { RE_FOTO, RE_PRODUK, ketAman } from "@/lib/artikel-blok";
import { kompresGambar } from "@/components/FileKompres";
import { uploadFotoArtikel, cariProdukArtikel } from "@/app/dashboard/actions";

// Editor WYSIWYG artikel: tebal/miring/paragraf/ukuran font + sisip FOTO dan CAROUSEL PRODUK di tengah artikel.
// Disimpan ke hidden input (name) dalam format mini-markdown (**tebal**, *miring*, ## / ###,
// baris "![ket](url)" = foto, baris "[[produk:id,id]]" = carousel) → dirender halaman artikel.
// ponytail: execCommand deprecated tapi zero-dep & jalan di semua browser.

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const fotoHtml = (src: string, ket: string) =>
  `<figure data-blok="foto" data-src="${esc(src)}" contenteditable="false" class="rt-blok"><img src="${esc(src)}" alt=""><figcaption contenteditable="true" data-ph="Tulis keterangan foto…">${esc(ket)}</figcaption><button type="button" data-hapus title="Hapus foto">×</button></figure>`;

const produkHtml = (ids: string[], nama: string[] = []) =>
  `<div data-blok="produk" data-ids="${esc(ids.join(","))}" contenteditable="false" class="rt-blok rt-produk"><b>Carousel produk · ${ids.length} produk</b>${nama.length ? `<span>${esc(nama.join(" · "))}</span>` : ""}<button type="button" data-hapus title="Hapus carousel">×</button></div>`;

// mini-markdown → HTML (isi awal editor saat edit artikel).
function mdToHtml(md: string) {
  const inlineHtml = (s: string) =>
    esc(s).replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>").replace(/\*([^*\n]+)\*/g, "<i>$1</i>");
  return md.split("\n").map((line) => {
    const f = RE_FOTO.exec(line.trim()), p = RE_PRODUK.exec(line.trim());
    if (f) return fotoHtml(f[2], f[1]);
    if (p) return produkHtml(p[1].split(",").map((x) => x.trim()).filter(Boolean));
    const h = /^(#{2,3})\s+(.*)$/.exec(line);
    if (h) return `<${h[1] === "##" ? "h2" : "h3"}>${inlineHtml(h[2])}</${h[1] === "##" ? "h2" : "h3"}>`;
    return line.trim() ? `<div>${inlineHtml(line)}</div>` : "<div><br></div>";
  }).join("");
}

// HTML editor → mini-markdown.
function nodeToMd(n: Node): string {
  if (n.nodeType === Node.TEXT_NODE) return n.nodeValue ?? "";
  const el = n as HTMLElement;
  if (el.dataset?.blok === "foto") return `\n![${ketAman(el.querySelector("figcaption")?.textContent ?? "")}](${el.dataset.src})\n`;
  if (el.dataset?.blok === "produk") return `\n[[produk:${el.dataset.ids}]]\n`;
  const tag = el.tagName.toLowerCase();
  if (tag === "br") return "\n";
  let inner = "";
  el.childNodes.forEach((c) => { inner += nodeToMd(c); });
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
  function block(tag: string) {
    edRef.current?.focus();
    document.execCommand("formatBlock", false, tag); // <h2>=besar, <h3>=sedang, <div>=normal
    sync();
  }

  // sisip blok setelah paragraf tempat kursor terakhir (atau di akhir), lalu baris kosong untuk lanjut mengetik
  function sisip(html: string) {
    const root = edRef.current;
    if (!root) return;
    const t = document.createElement("template");
    t.innerHTML = html + "<div><br></div>";
    let anchor: Node | null = rangeRef.current?.startContainer ?? null;
    while (anchor && anchor.parentNode !== root) anchor = anchor.parentNode;
    const nodes = [...t.content.childNodes];
    if (anchor) (anchor as ChildNode).after(...nodes);
    else root.append(...nodes);
    sync();
  }

  async function unggahFoto(f: File) {
    setUnggah(true);
    try {
      const fd = new FormData();
      fd.set("file", await kompresGambar(f, 2000));
      const r = await uploadFotoArtikel(fd);
      if (r.url) sisip(fotoHtml(r.url, ""));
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
        <span className="mx-1 w-px self-stretch bg-gray-200" />
        <button type="button" onClick={() => block("<h2>")} className={`${btn} font-extrabold`} title="Font besar">A+</button>
        <button type="button" onClick={() => block("<h3>")} className={`${btn} font-bold`} title="Font sedang">A</button>
        <button type="button" onClick={() => block("<div>")} className={btn} title="Font normal">a</button>
        <span className="mx-1 w-px self-stretch bg-gray-200" />
        <button type="button" onClick={() => fileRef.current?.click()} disabled={unggah} className={btn} title="Sisipkan foto di posisi kursor">{unggah ? "Mengunggah…" : "+ Foto"}</button>
        <button type="button" onClick={() => { setPicker((v) => !v); setPilih([]); }} className={btn} title="Sisipkan carousel produk di posisi kursor">+ Produk</button>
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
              onClick={() => { sisip(produkHtml(pilih.map((p) => p.id), pilih.map((p) => p.nama))); setPicker(false); setPilih([]); }}
              className="rounded-md bg-primary px-3 py-1 text-xs font-semibold text-white disabled:opacity-40"
            >
              Sisipkan carousel ({pilih.length})
            </button>
          </div>
        </div>
      )}

      <style>{`.rt-editor h2{font-size:1.5rem;font-weight:800;line-height:1.3;margin:.5rem 0}.rt-editor h3{font-size:1.2rem;font-weight:700;line-height:1.3;margin:.4rem 0}
.rt-blok{position:relative;margin:.75rem 0;white-space:normal}
.rt-blok img{display:block;width:100%;max-width:420px;aspect-ratio:3/2;object-fit:cover;border-radius:8px;background:#f3f4f6}
.rt-blok figcaption{margin-top:4px;max-width:420px;font-size:12px;color:#6b7280;outline:none;border-bottom:1px dashed #d1d5db}
.rt-blok figcaption:empty:before{content:attr(data-ph);color:#9ca3af}
.rt-produk{display:flex;flex-direction:column;gap:2px;max-width:420px;border:1px dashed #146b52;border-radius:10px;padding:10px 32px 10px 12px;background:#f0f7f4;font-size:12px;color:#146b52}
.rt-produk span{color:#4b5563}
.rt-blok [data-hapus]{position:absolute;top:6px;left:388px;width:24px;height:24px;border-radius:999px;background:#fff;border:1px solid #e5e7eb;font-size:14px;line-height:1;color:#374151}
.rt-produk [data-hapus]{left:auto;right:6px}`}</style>
      <div
        ref={edRef}
        contentEditable
        suppressContentEditableWarning
        onInput={sync}
        onKeyUp={simpanKursor}
        onMouseUp={simpanKursor}
        onBlur={simpanKursor}
        onKeyDown={(e) => { if (e.key === "Enter" && (e.target as HTMLElement).closest?.("figcaption")) e.preventDefault(); }}
        onClick={(e) => {
          const h = (e.target as HTMLElement).closest("[data-hapus]");
          if (h) { h.closest(".rt-blok")?.remove(); sync(); }
        }}
        style={{ minHeight: `${rows * 1.6}rem` }}
        className="rt-editor field whitespace-pre-wrap text-sm leading-relaxed focus:outline-none"
      />
      <input ref={hidRef} type="hidden" name={name} />
    </div>
  );
}
