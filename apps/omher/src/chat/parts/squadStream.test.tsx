import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Bubble } from "./Bubble";

const directives = ['::squad-task{id="t_ab12cd34"}', '::squad-task{board="default" id="t_ab12cd34"}'];
const card = 'data-testid="squad-task-card"';
const render = (text: string, streaming: boolean, passive = false) => renderToStaticMarkup(
  <Bubble bot="default" taskBot="default" item={{ kind: "assistant", text }} streaming={streaming} passive={passive} />,
);

describe.each(directives)("local chat: %s", (directive) => {
  it("keeps incomplete syntax inert and renders the complete streamed paragraph", () => {
    expect(render(directive.slice(0, -1), true)).not.toContain(card);
    const live = render(directive, true);
    expect(live).toContain(card);
    expect(live).not.toContain("::squad-task");
  });
  it("renders the settled answer as a task", () => {
    const answer = render(directive, false);
    expect(answer).toContain(card);
    expect(answer).not.toContain("::squad-task");
  });
  it("leaves examples, passive previews and unscoped messages alone", () => {
    for (const text of [`Example: ${directive}`, `> ${directive}`, `\`\`\`text\n${directive}\n\`\`\``, `\`${directive}\``]) {
      const live = render(text, true);
      expect(live).not.toContain(card);
      expect(live).toContain("::squad-task");
    }
    expect(render(directive, false, true)).not.toContain(card);
    expect(renderToStaticMarkup(<Bubble item={{ kind: "assistant", text: directive }} streaming />)).not.toContain(card);
    expect(renderToStaticMarkup(<Bubble item={{ kind: "user", text: directive }} taskBot="default" />)).not.toContain(card);
  });
});
