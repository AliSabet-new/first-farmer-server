const DROPPED_TAGS = "script|style|iframe|object|embed|link|meta|base|svg|math|form|input|textarea|select|option";

/** Best-effort cleanup before HTML is stored. The browser sanitizes again before render. */
export function stripUnsafePopupHtml(value: string | null | undefined): string | null {
  if (!value?.trim()) return null;

  let html = value.replace(/\bclassName=/g, "class=").trim();
  html = html.replace(/<!--[\s\S]*?-->/g, "");
  html = html.replace(new RegExp(`<(${DROPPED_TAGS})\\b[\\s\\S]*?<\\/\\1>`, "gi"), "");
  html = html.replace(new RegExp(`<(${DROPPED_TAGS})\\b[^>]*\\/?>`, "gi"), "");
  html = html.replace(/\son[a-z]+\s*=\s*(['"])[\s\S]*?\1/gi, "");
  html = html.replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, "");
  html = html.replace(/javascript\s*:/gi, "");

  if (html.length > 50_000) html = html.slice(0, 50_000);
  return html.trim() || null;
}

export function sanitizePopupCss(value: string | null | undefined): string | null {
  if (!value?.trim()) return null;
  const css = value.replace(/<\/?style/gi, "").slice(0, 120_000);
  return css.trim() || null;
}
