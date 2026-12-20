"use client";

import { useLayoutEffect, useRef, type ButtonHTMLAttributes } from "react";
import { useFormStatus } from "react-dom";

// Tombol proses semua form tirtonic.com: diklik → menyusut jadi kotak kecil + spinner → selesai → spinner
// jadi centang → melebar lagi ke ukuran awal. Terkunci selama proses (cegah klik dobel, mis. WA kekirim 2x).
// Warna/bentuk ikut className pemanggil (btn-green, btn-pill, dst.).
// - Di dalam <form>: status dari useFormStatus (server action).
// - Proses sendiri (fetch/onClick): kirim `loading`.
// - `gagal` = aksi selesai tapi error → tanpa centang, langsung kembali.
// Animasi lewat DOM (style + data-tahap, CSS di globals.css), BUKAN state React: setState di tengah aksi
// bikin useFormStatus melapor pending=false padahal aksi masih jalan.
type Props = ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean; gagal?: boolean };

export default function SubmitButton({ className, children, loading, gagal, disabled, type = "submit", ...rest }: Props) {
  const { pending } = useFormStatus();
  const busy = loading ?? pending;
  const ref = useRef<HTMLButtonElement>(null);
  const gagalRef = useRef(gagal);
  gagalRef.current = gagal; // state.error baru ter-update sesudah pending selesai → dibaca sesaat kemudian
  const jalan = useRef<{ w: number; mulai: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>[]>([]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const tunda = (ms: number, f: () => void) => timer.current.push(setTimeout(f, ms));
    const lepas = () => {
      el.style.width = el.style.minWidth = el.style.paddingLeft = el.style.paddingRight = "";
      el.style.display = el.style.marginLeft = el.style.marginRight = "";
      delete el.dataset.tahap;
      jalan.current = null;
    };
    const melebar = () => {
      el.style.width = `${jalan.current?.w ?? el.offsetWidth}px`;
      el.style.paddingLeft = el.style.paddingRight = "";
      el.dataset.tahap = "kembali";
      tunda(320, lepas);
    };

    if (busy && !jalan.current) {
      timer.current.forEach(clearTimeout);
      timer.current = [];
      const w = el.offsetWidth, h = el.offsetHeight;
      jalan.current = { w, mulai: Date.now() };
      // tombol selebar wadah (w-full) → kotak kecil di tengah
      if (w >= (el.parentElement?.clientWidth ?? Infinity) - 2) { el.style.display = "flex"; el.style.marginLeft = el.style.marginRight = "auto"; }
      el.style.minWidth = "0";
      el.style.width = `${w}px`;
      void el.offsetWidth; // paksa reflow: lebar awal terkunci dulu supaya transisi ke kotak kecil jalan
      el.style.width = `${h}px`;
      el.style.paddingLeft = el.style.paddingRight = "0";
      el.dataset.tahap = "loading";
    } else if (!busy && jalan.current && el.dataset.tahap === "loading") {
      // spinner minimal ±650 ms supaya animasi susut sempat selesai walau server cepat
      tunda(Math.max(80, 650 - (Date.now() - jalan.current.mulai)), () => {
        if (gagalRef.current) return melebar();
        el.dataset.tahap = "done";
        tunda(750, melebar);
      });
    }
  }, [busy]);

  useLayoutEffect(() => () => timer.current.forEach(clearTimeout), []);

  return (
    <button ref={ref} type={type} disabled={disabled || busy} aria-busy={busy} className={`${className ?? ""} tombol-proses relative overflow-hidden`} {...rest}>
      <span className="tp-isi inline-flex items-center justify-center gap-2 whitespace-nowrap">{children}</span>
      <span className="tp-spin absolute inset-0 items-center justify-center" aria-hidden>
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
      </span>
      <span className="tp-cek absolute inset-0 items-center justify-center" aria-hidden>
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
    </button>
  );
}
