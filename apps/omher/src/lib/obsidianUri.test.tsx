import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { isObsidianNote } from "./obsidianUri";
import cases from "./obsidianUri.cases.json";
import { Markdown } from "../chat/parts/Markdown";
import { LinkChip } from "../chat/parts/LinkChip";

describe("read-only Obsidian URI policy", () => {
  it.each(cases as [string, boolean][])("%s => %s", (url, expected) => {
    expect(isObsidianNote(url)).toBe(expected);
    if (url.toLowerCase().startsWith("obsidian://")) {
      const out = renderToStaticMarkup(<LinkChip url={url}>Note</LinkChip>);
      expect(out.includes('<a href="obsidian:') || out.includes('<a href="OBSIDIAN:')).toBe(expected);
    }
  });
  it("bounds input length", () => {
    expect(isObsidianNote("obsidian://open?vault=Work&file=" + "a".repeat(8192))).toBe(false);
  });
  it("keeps write actions and callbacks inert in Markdown too", () => {
    for (const url of ["obsidian://new?vault=Work&file=x", "obsidian://open?vault=Work&file=x&x-success=https%3A%2F%2Fevil.example"]) {
      expect(renderToStaticMarkup(<Markdown text={`[Note](${url})`} />)).not.toContain("href=");
    }
  });
});
