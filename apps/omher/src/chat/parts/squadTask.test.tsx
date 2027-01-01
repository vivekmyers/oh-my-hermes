import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Markdown } from "./Markdown";
import { parseSquadTask } from "./remarkSquadTasks";
import { readSquadTask } from "./SquadTaskCard";
import { readBoard, readNamedBoard } from "../../items/board";
import { kanbanShow } from "../../items/client";
vi.mock("../../items/board", () => ({ readBoard: vi.fn(), readNamedBoard: vi.fn() }));
vi.mock("../../items/client", () => ({ kanbanShow: vi.fn() }));
const id = "t_abcdef01";
const directive = `::squad-task{id="${id}"}`;
const html = (text: string) => renderToStaticMarkup(<Markdown text={text} taskBot="default" />);

describe("Squad Hub task references", () => {
  it("accepts omitted board, either attribute order, spacing and quote variants", () => {
    expect(parseSquadTask(directive)).toEqual({ id });
    expect(parseSquadTask('::squad-task{id="t_abcd"}')).toEqual({ id: "t_abcd" });
    expect(parseSquadTask(`::squad-task{id="t_${"a".repeat(32)}"}`)).toEqual({ id: `t_${"a".repeat(32)}` });
    expect(parseSquadTask('::squad-task{id="t_abc"}')).toBeNull();
    expect(parseSquadTask(`::squad-task{id="t_${"a".repeat(33)}"}`)).toBeNull();
    for (const text of [
      `::squad-task{board="work" id="${id}"}`,
      `::squad-task{id='${id}' board='work'}`,
      ` ::squad-task{ id = ${id}   board = work } `,
    ]) expect(parseSquadTask(text)).toEqual({ id, board: "work" });
  });
  it("rejects malformed and unsafe attributes rather than issuing a read", () => {
    for (const text of [
      `::squad-task{id="${id}" id="${id}"}`, `::squad-task{id="${id}" board="../other"}`,
      `::squad-task{id="${id}" board=""}`, `::squad-task{id="bad"}`, `::squad-task{board="work"}`,
      `::squad-task{id="${id}" extra="yes"}`, `Example: ${directive}`, `${directive}\n${directive}`,
    ]) expect(parseSquadTask(text), text).toBeNull();
  });
  it("renders a historical message through the shared Markdown entry point", () => {
    const rendered = html(`Example update.\n\nThe follow-up is pending.\n\n${directive}`);
    expect(rendered).toContain('data-testid="squad-task-card"');
    expect(rendered).not.toContain("::squad-task");
    expect(rendered).toContain("The follow-up is pending.");
  });
  it("preserves Markdown, code, quotes, inline examples, malformed directives and non-bot documents", () => {
    for (const text of [`\`${directive}\``, `\`\`\`text\n${directive}\n\`\`\``, `> ${directive}`, `Example: ${directive}`,
      `- ${directive}`, `\\${directive}`, `::squad-task{id="bad"}`]) {
      expect(html(text), text).not.toContain('data-testid="squad-task-card"');
    }
    const rendered = html(`**Bold** and _emphasis_.\n\n${directive}\n\n- [x] done\n\n[link](https://example.org)`);
    expect(rendered).toContain("<strong>Bold</strong>");
    expect(rendered).toContain("<em>emphasis</em>");
    expect(rendered).toContain('type="checkbox"');
    expect(rendered).toContain("https://example.org");
    expect(renderToStaticMarkup(<Markdown text={directive} />)).toContain("::squad-task");
  });
  it("resolves omitted boards through the native current board and pins the resulting slug", async () => {
    vi.mocked(readBoard).mockResolvedValue({ omh: "ok", board: { state: "ok", board: "not-default" } } as never);
    vi.mocked(kanbanShow).mockResolvedValue({ id, title: "Correct filter", status: "running" } as never);
    await expect(readSquadTask("default", { id })).resolves.toMatchObject({ board: "not-default", task: { id } });
    expect(kanbanShow).toHaveBeenLastCalledWith("default", id, "not-default");
    vi.mocked(readBoard).mockClear();
    await readSquadTask("default", { id, board: "explicit" });
    expect(readBoard).not.toHaveBeenCalled();
    expect(kanbanShow).toHaveBeenLastCalledWith("default", id, "explicit");
  });
  it("finds an old unqualified task on another board, including capped snapshots, without changing the current board", async () => {
    vi.mocked(readBoard).mockResolvedValue({ omh: "ok", board: { state: "ok", board: "default", boards: ["default", "work"] } } as never);
    vi.mocked(kanbanShow).mockImplementation(async (_bot, task, board) => {
      if (board !== "work") throw new Error("not found");
      return { id: task, title: "Historical task", status: "done" } as never;
    });
    for (const snapshot of [{ tasks: [{ id }], selection_capped: false }, { tasks: [], selection_capped: true }]) {
      vi.mocked(readNamedBoard).mockResolvedValue({ omh: "ok", board: { state: "ok", board: "work", ...snapshot } } as never);
      await expect(readSquadTask("default", { id })).resolves.toMatchObject({ board: "work", task: { id } });
    }
    vi.mocked(readNamedBoard).mockClear();
    await expect(readSquadTask("default", { id, board: "default" })).rejects.toThrow("not found");
    expect(readNamedBoard).not.toHaveBeenCalled();
  });
  it("fails gracefully for missing boards/tasks and does not guess another board", async () => {
    vi.mocked(readBoard).mockResolvedValue({ omh: "unavailable", board: null });
    await expect(readSquadTask("default", { id })).rejects.toThrow("board_unavailable");
    vi.mocked(kanbanShow).mockRejectedValue(new Error("not found"));
    await expect(readSquadTask("default", { id, board: "work" })).rejects.toThrow("not found");
  });
});
