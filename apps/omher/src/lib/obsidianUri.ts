// Read-only note navigation only. Mirror obsidian_uri.rs and keep the shared fixture in sync.
export function isObsidianNote(url: string): boolean {
  if (url.length > 8192 || /[^\x21-\x7e]/u.test(url)) return false;
  const m = /^obsidian:\/\/open\?([^#]+)$/i.exec(url);
  if (!m) return false;
  const pairs = m[1].split("&");
  if ((pairs.length !== 2 && pairs.length !== 3)) return false;
  const fields = new Map<string, string>();
  try {
    for (const pair of pairs) {
      const eq = pair.indexOf("=");
      if (eq < 0) return false;
      const key = pair.slice(0, eq);
      if ((key !== "vault" && key !== "file" && key !== "paneType") || fields.has(key)) return false;
      const value = decodeURIComponent(pair.slice(eq + 1).replace(/\+/g, " "));
      if (!value || /[\u0000-\u001f\u007f-\u009f\\:%?#]/u.test(value)) return false;
      fields.set(key, value);
    }
  } catch { return false; }
  if (fields.has("paneType") && fields.get("paneType") !== "tab") return false;
  if (!fields.has("vault") || !fields.has("file")) return false;
  const vault = fields.get("vault")!;
  const file = fields.get("file")!;
  return !vault.includes("/") && vault !== "." && vault !== ".."
    && file.split("/").every((part) => part !== "" && part !== "." && part !== "..");
}
