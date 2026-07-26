import { useEffect, useState } from "react";
import { useAppStore } from "../stores/appStore";

export function MailboxPanel() {
  const showMailbox = useAppStore((s) => s.showMailbox);
  const setShowMailbox = useAppStore((s) => s.setShowMailbox);
  const messages = useAppStore((s) => s.messages);
  const workspaces = useAppStore((s) => s.workspaces);
  const activeProjectId = useAppStore((s) => s.activeProjectId);
  const selectedWorkspaceId = useAppStore((s) => s.selectedWorkspaceId);
  const loadMessages = useAppStore((s) => s.loadMessages);
  const sendMessage = useAppStore((s) => s.sendMessage);
  const markMessageRead = useAppStore((s) => s.markMessageRead);

  const [content, setContent] = useState("");
  const [toId, setToId] = useState("");

  useEffect(() => {
    if (showMailbox && activeProjectId) void loadMessages();
  }, [showMailbox, activeProjectId, loadMessages]);

  if (!showMailbox) return null;

  const projectWs = workspaces.filter(
    (w) => w.projectId === activeProjectId && !w.archived,
  );
  const nameOf = (id: string | null) => {
    if (!id) return "broadcast";
    return projectWs.find((w) => w.id === id)?.name ?? id.slice(0, 8);
  };

  return (
    <div className="flex w-[380px] shrink-0 flex-col border-l border-zinc-800 bg-zinc-950">
      <div className="flex items-center gap-2 border-b border-zinc-800 px-3 py-2">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium text-zinc-100">Mailbox</div>
          <div className="text-[11px] text-zinc-500">agent messages · Phase 3</div>
        </div>
        <button
          className="rounded bg-zinc-800 px-2 py-1 text-xs hover:bg-zinc-700"
          onClick={() => void loadMessages()}
        >
          Refresh
        </button>
        <button
          className="rounded bg-zinc-800 px-2 py-1 text-xs hover:bg-zinc-700"
          onClick={() => setShowMailbox(false)}
        >
          Close
        </button>
      </div>

      {!activeProjectId || !selectedWorkspaceId ? (
        <p className="p-3 text-xs text-zinc-600">
          Select a project and workspace to send messages.
        </p>
      ) : (
        <>
          <div className="space-y-2 border-b border-zinc-800 p-3">
            <select
              className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-xs"
              value={toId}
              onChange={(e) => setToId(e.target.value)}
            >
              <option value="">Broadcast (all)</option>
              {projectWs
                .filter((w) => w.id !== selectedWorkspaceId)
                .map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.role})
                  </option>
                ))}
            </select>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Message content"
              rows={3}
              className="w-full resize-none rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-xs outline-none focus:border-sky-600"
            />
            <button
              disabled={!content.trim()}
              onClick={() => {
                void sendMessage({
                  toWorkspaceId: toId || null,
                  content: content.trim(),
                });
                setContent("");
              }}
              className="w-full rounded bg-sky-600 px-2 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-40"
            >
              Send
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {messages.length === 0 ? (
              <p className="p-3 text-xs text-zinc-600">No messages.</p>
            ) : (
              <ul className="divide-y divide-zinc-900">
                {messages.map((m) => (
                  <li
                    key={m.id}
                    className={`p-3 text-xs ${m.read ? "opacity-70" : ""}`}
                  >
                    <div className="flex items-center gap-2 text-[10px] text-zinc-500">
                      <span>
                        {nameOf(m.fromWorkspaceId)} → {nameOf(m.toWorkspaceId)}
                      </span>
                      {!m.read && (
                        <button
                          className="ml-auto text-sky-400 hover:underline"
                          onClick={() => void markMessageRead(m.id)}
                        >
                          mark read
                        </button>
                      )}
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-zinc-300">
                      {m.content}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
