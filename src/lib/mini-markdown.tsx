import { Fragment, type ReactNode } from "react";

// Format konten artikel (subset Markdown): "## " judul, "### " sub-judul, **tebal**, *miring*.
// Dirender jadi elemen React (tanpa HTML mentah) → aman dari XSS. Teks lama tanpa format tetap sama.
// [teks](url) = link (hanya http(s) / path internal; internal tanpa tab baru).
// ponytail: subset kecil; pakai library markdown kalau butuh list/tabel.

const LINK = /^\[([^\]\n]+)\]\(((?:https?:\/\/|\/)[^\s)]+)\)$/;

// tebal/miring dulu, link di dalamnya ("**[Yonex](/product/x)**" tetap tebal + link)
export function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g).map((part, i) => {
    if (/^\*\*[^*\n]+\*\*$/.test(part)) return <strong key={i}>{tautan(part.slice(2, -2))}</strong>;
    if (/^\*[^*\n]+\*$/.test(part)) return <em key={i}>{tautan(part.slice(1, -1))}</em>;
    return <Fragment key={i}>{tautan(part)}</Fragment>;
  });
}

function tautan(text: string): ReactNode[] {
  return text.split(/(\[[^\]\n]+\]\((?:https?:\/\/|\/)[^\s)]+\))/g).map((seg, j) => {
    const l = LINK.exec(seg);
    if (!l) return <Fragment key={j}>{seg}</Fragment>;
    const internal = l[2].startsWith("/") || /^https?:\/\/(www\.)?tirtonic\.com/.test(l[2]);
    return (
      <a key={j} href={l[2]} {...(internal ? {} : { target: "_blank", rel: "noopener" })} className="text-primary underline decoration-primary/30 underline-offset-2 hover:decoration-primary">
        {l[1]}
      </a>
    );
  });
}

export function MiniMarkdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push(<p key={blocks.length} className="mt-4 whitespace-pre-line leading-relaxed">{inline(para.join("\n"))}</p>);
    para = [];
  };
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    const h = /^(#{2,3})\s+(.*)$/.exec(line);
    if (h) {
      flush();
      blocks.push(
        h[1] === "##"
          ? <h2 key={blocks.length} className="mt-10 text-2xl font-semibold leading-snug text-gray-900">{inline(h[2])}</h2>
          : <h3 key={blocks.length} className="mt-8 text-xl font-semibold leading-snug text-gray-900">{inline(h[2])}</h3>,
      );
    } else if (!line.trim()) {
      flush();
    } else {
      para.push(line);
    }
  }
  flush();
  return <>{blocks}</>;
}
