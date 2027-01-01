import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { t } from "../../i18n";
import { readBoard, readNamedBoard } from "../../items/board";
import { kanbanShow } from "../../items/client";
import type { KanbanDetail } from "../../items/items";
import { STATUS_KEY } from "../../items/items";
import { ItemPage } from "../../items/ItemsView";
import { useBridgeConnection } from "../../state/store";
import type { SquadTaskRef } from "./remarkSquadTasks";
import "./squadTask.css";

/** Explicit boards are authoritative. An omitted board follows Squad Hub's reference renderer:
 * find the board holding the ID, preferring the current board. Never switch global board state.
 * Pin every successful read (including the details view) so later board switches cannot change its identity. */
export async function readSquadTask(bot: string, ref: SquadTaskRef): Promise<{ task: KanbanDetail; board: string }> {
  const scoped = async (board: string) => {
    if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(board)) throw new Error("board_unavailable");
    const task = await kanbanShow(bot, ref.id, board);
    if (!task || task.id !== ref.id || typeof task.title !== "string" || !(task.status in STATUS_KEY)) throw new Error("task_unavailable");
    return { task, board };
  };
  if (ref.board !== undefined) return scoped(ref.board);
  const read = await readBoard();
  if (read.omh !== "ok" || read.board?.state !== "ok") throw new Error("board_unavailable");
  try { return await scoped(read.board.board); } catch { /* A historic reply can belong to another board. */ }
  const others = [...new Set(read.board.boards ?? [])].filter((slug) => slug !== read.board!.board && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(slug));
  for (const slug of others) {
    const named = await readNamedBoard(slug);
    if (named.omh !== "ok" || named.board?.state !== "ok" || named.board.board !== slug) continue;
    // A capped snapshot cannot prove absence; use the direct ID lookup in that case too.
    if (!named.board.selection_capped && !named.board.tasks.some((task) => task.id === ref.id)) continue;
    try { return await scoped(slug); } catch { /* A task may have disappeared since the snapshot. */ }
  }
  throw new Error("task_unavailable");
}

export function SquadTaskCard({ bot, id, board, preview }: SquadTaskRef & { bot: string; preview?: boolean }) {
  const [read, setRead] = useState<Awaited<ReturnType<typeof readSquadTask>> | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [retry, setRetry] = useState(0);
  const connection = useBridgeConnection();
  useEffect(() => {
    // A complete streamed line may still become commentary. Show the card, defer reads until settlement.
    if (preview) return;
    let live = true;
    setRead(null); setFailed(false); setOpen(false);
    void readSquadTask(bot, { id, board }).then(
      (value) => { if (live) setRead(value); },
      () => { if (live) setFailed(true); },
    );
    return () => { live = false; };
  }, [bot, id, board, connection, retry, preview]);
  return <div className="squad-task" data-testid="squad-task-card" data-task={id}>
    <button type="button" className="squad-task-open" disabled={!read} onClick={() => setOpen(true)} aria-haspopup="dialog">
      <strong>{read?.task.title ?? id}</strong>
      <span>{read ? `${t(STATUS_KEY[read.task.status])} · ${read.task.assignee || bot} · ${read.board}`
        : failed ? t("layout.taskUnavailable") : t("id.loading")}</span>
    </button>
    {failed && <button type="button" onClick={() => setRetry((n) => n + 1)}>{t("bp.refresh")}</button>}
    {open && read && createPortal(<TaskDetails bot={bot} id={id} board={read.board} title={read.task.title} onClose={() => setOpen(false)} />, document.body)}
  </div>;
}

function TaskDetails({ bot, id, board, title, onClose }: SquadTaskRef & { board: string; bot: string; title: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [task, setTask] = useState(id);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return <dialog ref={dialog} className="squad-task-dialog" aria-label={title} onCancel={onClose}>
    <ItemPage key={task} bot={bot} task={task} board={board} onOpen={setTask} onClose={onClose} />
  </dialog>;
}
