import { expect, test } from "@playwright/test";
import { mock } from "./term-find-helpers";
const MOCK = String(process.env.OMHER_MOCK_PORT || 5308);
const id = "t_abcdef01";
const directive = `::squad-task{id="${id}"}`;

test("Squad Hub cards in existing transcripts resolve boards, open details, and preserve Markdown", async ({ page }, testInfo) => {
  await page.addInitScript(() => localStorage.setItem("omher.theme", "dark"));
  await mock("mock.reset");
  const reads: Array<{ bot: string; task: string; board?: string }> = [];
  await page.routeWebSocket((url) => url.port === MOCK, (ws) => {
    const server = ws.connectToServer();
    ws.onMessage((raw) => {
      const msg = JSON.parse(String(raw));
      if (msg.op === "genui.component") return ws.send(JSON.stringify({ id: msg.id, ok: true, result: { card: {
        rev: 1, title: "Sample live card", status: "done", status_text: "", explanation: "", steps: [],
      } } }));
      if (msg.op === "bots.kanban_board") {
        return ws.send(JSON.stringify({ id: msg.id, ok: true, result: { omh: "ok", board: {
          state: "ok", board: "current-work", boards: ["current-work", "old-work"], tasks: [],
        } } }));
      }
      if (msg.op === "bots.kanban_board_named") return ws.send(JSON.stringify({ id: msg.id, ok: true, result: { omh: "ok", board: {
        state: "ok", board: msg.board, boards: [], tasks: [{ id: "t_aaaaaaaa" }], selection_capped: false,
      } } }));
      if (msg.op !== "kanban.show") return server.send(raw);
      reads.push({ bot: msg.bot, task: msg.task, board: msg.board });
      if (msg.task === "t_ffffffff" || (msg.task === "t_aaaaaaaa" && msg.board !== "old-work")) return ws.send(JSON.stringify({ id: msg.id, ok: false, error: { code: "hermes", message: "task not found" } }));
      return ws.send(JSON.stringify({ id: msg.id, ok: true, result: { board: msg.board, task: {
        id: msg.task, title: msg.board === "explicit" ? "Explicit board task" : msg.board === "old-work" ? "Historical board task" : "Check sample filter", status: "running", assignee: "kami",
        body: "Verify the sample result.", result: "", summary: null, waiting: null,
        parents: [], children: [], comments: [], events: [], pr: null, session_id: null,
      } } }));
    });
  });
  await page.goto("/");
  await expect(page.getByTestId("bot-kami")).toHaveAttribute("aria-current", "true");
  const live = page.getByTestId("bubble-streaming");
  const partial = '::squad-task{board="explicit" id="t_1234';
  const streamed = `Streaming.\n\n${partial}5678"}\n\n${directive}`;
  await mock("mock.emit", { events: [
    { event: "turn.start", bot: "kami" },
    { event: "delta", bot: "kami", text: `Streaming.\n\n${partial}` },
  ] });
  await expect(live).toContainText("Streaming.");
  await expect(live.getByTestId("squad-task-card")).toHaveCount(0);
  await mock("mock.emit", { events: [
    { event: "delta", bot: "kami", text: `5678"}\n\n${directive}\n` },
  ] });
  await expect(live.getByTestId("squad-task-card")).toHaveCount(2);
  await expect(live).not.toContainText("::squad-task");
  expect(reads).toHaveLength(0);
  await mock("mock.emit", { events: [
    { event: "message", bot: "kami", id: "squad-stream", text: streamed },
    { event: "turn.end", bot: "kami", outcome: "done" },
  ] });
  await expect(live).toHaveCount(0);
  const settled = page.getByTestId("bubble-bot").filter({ hasText: "Streaming." });
  await expect(settled.getByRole("button", { name: /Explicit board task/ })).toBeEnabled();
  await expect(settled.getByRole("button", { name: /Check sample filter/ })).toBeEnabled();
  await page.reload();
  await expect(page.getByTestId("bot-kami")).toHaveAttribute("aria-current", "true");
  await mock("mock.answer", { bot: "kami", text: `Example update.\n\n**Ordinary Markdown** stays.\n\n::genui{id="0123456789abcdef"}\n\n${directive}\n\n::squad-task{board='explicit' id='t_12345678'}\n\n::squad-task{id="t_ffffffff"}\n\n::squad-task{id="t_aaaaaaaa"}\n\n\`\`\`text\n${directive}\n\`\`\`\n\n> ${directive}` });
  await page.getByTestId("composer").fill("Show filter correction");
  await page.getByTestId("composer").press("Enter");
  const card = page.getByTestId("squad-task-card").filter({ hasText: "Check sample filter" });
  await expect(card).toBeVisible();
  await expect(page.getByTestId("genui-task-card")).toContainText("Sample live card");
  await expect(page.getByTestId("squad-task-card")).toHaveCount(4);
  await expect(page.getByRole("button", { name: /Historical board task/ })).toBeEnabled();
  expect(reads.some((r) => r.task === "t_aaaaaaaa" && r.board === "old-work")).toBe(true);
  await expect(page.locator("strong").getByText("Ordinary Markdown", { exact: true })).toBeVisible();
  await expect(page.locator("pre code").getByText(directive, { exact: true })).toBeVisible();
  await expect(page.locator("blockquote").getByText(directive, { exact: true })).toBeVisible();
  await expect(page.getByTestId("squad-task-card").filter({ hasText: "t_ffffffff" })).toContainText("could not be opened");
  await expect(page.getByRole("button", { name: /Explicit board task/ })).toBeEnabled();
  await card.getByRole("button").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByTestId("items-page-title")).toHaveText("Check sample filter");
  await expect(page.getByTestId("items-done-means")).toContainText("Verify the sample result.");
  await page.screenshot({ path: testInfo.outputPath("squad-task-details.png"), fullPage: true });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: /Historical board task/ }).click();
  await expect(page.getByTestId("items-page-title")).toHaveText("Historical board task");
  await page.keyboard.press("Escape");
  // Returning to an existing message must use the same renderer; no transcript rewrite or new model turn.
  await page.getByTestId("bot-friren").click();
  await page.getByTestId("bot-kami").click();
  await expect(card).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("squad-task-rendered.png"), fullPage: true });
  expect(reads.some((r) => r.task === id && r.board === "current-work")).toBe(true);
  expect(reads.some((r) => r.task === "t_12345678" && r.board === "explicit")).toBe(true);
  expect(reads.every((r) => r.bot === "kami" && r.board)).toBe(true);
});
