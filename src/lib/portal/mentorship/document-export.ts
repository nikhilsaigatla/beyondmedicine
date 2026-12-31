import { toast } from "sonner";

export function documentText(html: string) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("p,h1,h2,h3,li,tr").forEach((el) => el.append("\n"));
  doc.querySelectorAll("td,th").forEach((el) => el.append("\t"));
  return doc.body.textContent?.replace(/\n{3,}/g, "\n\n").trim() || "";
}

export async function copyResource(html: string) {
  try {
    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob(
            [`<div style="font-family: 'Times New Roman', serif; font-size:12pt">${html}</div>`],
            { type: "text/html" },
          ),
          "text/plain": new Blob([documentText(html)], { type: "text/plain" }),
        }),
      ]);
    } else await navigator.clipboard.writeText(documentText(html));
    toast.success("Copied. Paste into Google Docs or your document editor.");
  } catch {
    toast.error("Clipboard access was blocked. Download the document instead.");
  }
}

export function downloadResource(name: string, html: string) {
  const safeName = name.replace(/[^\w\- ]/g, "").trim();
  const url = URL.createObjectURL(
    new Blob(
      [
        `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${safeName}</title><style>body{font:12pt 'Times New Roman',serif;max-width:8in;margin:1in auto;padding:0 1rem;line-height:1.7}table{border-collapse:collapse;width:100%}td,th{border:1px solid #aaa;padding:8px;text-align:left}h1{font-size:18pt}h2{font-size:14pt}.ins{color:#555;font-style:italic}</style></head><body>${html}</body></html>`,
      ],
      { type: "text/html;charset=utf-8" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = `${safeName}.html`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
