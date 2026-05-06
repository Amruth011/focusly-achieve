// Tiny safe-ish markdown -> HTML for: # headings, **bold**, - bullets, `code`
function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

export function renderMarkdown(src: string): string {
  const lines = src.split(/\r?\n/);
  const out: string[] = [];
  let inList = false;
  const flushList = () => { if (inList) { out.push("</ul>"); inList = false; } };

  const inline = (s: string) => {
    let t = escapeHtml(s);
    t = t.replace(/`([^`]+)`/g, '<code class="px-1 py-0.5 rounded bg-muted text-foreground/90 text-[0.85em]">$1</code>');
    t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    return t;
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    const li = line.match(/^[-*]\s+(.*)$/);
    if (h) {
      flushList();
      const lvl = Math.min(h[1].length, 4);
      out.push(`<h${lvl} class="font-serif mt-3 mb-1 text-${["xl","lg","base","sm"][lvl-1]}">${inline(h[2])}</h${lvl}>`);
    } else if (li) {
      if (!inList) { out.push('<ul class="list-disc pl-5 my-1 space-y-0.5">'); inList = true; }
      out.push(`<li>${inline(li[1])}</li>`);
    } else if (!line.trim()) {
      flushList();
      out.push("");
    } else {
      flushList();
      out.push(`<p class="my-1">${inline(line)}</p>`);
    }
  }
  flushList();
  return out.join("\n");
}
