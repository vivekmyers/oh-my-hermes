// Squad Hub appends these to assistant replies, including replies already in history.
// Parse only a complete top-level paragraph, never examples, code, quotes or inline prose.
export interface SquadTaskRef { id: string; board?: string }
export function parseSquadTask(source: string): SquadTaskRef | null {
  const directive = /^::squad-task\{([^{}\r\n]*)\}$/.exec(source.trim());
  if (!directive) return null;
  const attrs: Record<string, string> = {};
  let rest = directive[1];
  while (rest.trim()) {
    const attr = /^\s*(id|board)\s*=\s*(?:"([^"\r\n]*)"|'([^'\r\n]*)'|([^\s"'=]+))(\s+|$)/.exec(rest);
    if (!attr || attr[1] in attrs) return null;
    attrs[attr[1]] = attr[2] ?? attr[3] ?? attr[4];
    rest = rest.slice(attr[0].length);
  }
  if (!/^t_[a-f0-9]{4,32}$/.test(attrs.id ?? "")) return null;
  if (attrs.board !== undefined && !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(attrs.board)) return null;
  return { id: attrs.id, ...(attrs.board === undefined ? {} : { board: attrs.board }) };
}

type Node = {
  type: string;
  children?: { type: string }[];
  position?: { start: { offset?: number }; end: { offset?: number } };
  data?: { hProperties?: Record<string, unknown> };
};
export function remarkSquadTasks() {
  return (tree: { children: Node[] }, file: { value: unknown }) => {
    const source = String(file.value);
    for (const node of tree.children) {
      if (node.type !== "paragraph" || node.children?.length !== 1 || node.children[0].type !== "text") continue;
      const start = node.position?.start.offset;
      const end = node.position?.end.offset;
      const ref = start === undefined || end === undefined ? null : parseSquadTask(source.slice(start, end));
      if (ref) node.data = { ...node.data, hProperties: { ...node.data?.hProperties,
        "data-squad-task": ref.id, ...(ref.board === undefined ? {} : { "data-squad-board": ref.board }) } };
    }
  };
}
