import { useEffect, useState } from "react";
import { useAppStore } from "../stores/appStore";
import { Button, PanelHeader, Select, Textarea } from "./ui";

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
    <div className="flex w-[380px] shrink-0 flex-col border-l border-border-subtle bg-surface-raised/60 backdrop-blur-xl">
      <PanelHeader title="Mailbox" subtitle="agent messages · Phase 3">
        <Button size="sm" onClick={() => void loadMessages()}>
          Refresh
        </Button>
        <Button size="sm" onClick={() => setShowMailbox(false)}>
          Close
        </Button>
      </PanelHeader>

      {!activeProjectId || !selectedWorkspaceId ? (
        <p className="p-3 text-xs text-faint">
          Select a project and workspace to send messages.
        </p>
      ) : (
        <>
          <div className="space-y-2.5 border-b border-border-subtle p-4">
            <Select
              raised
              className="w-full"
              value={toId}
              onChange={(e) => setToId(e.target.value)}
              aria-label="Message recipient"
            >
              <option value="">Broadcast (all)</option>
              {projectWs
                .filter((w) => w.id !== selectedWorkspaceId)
                .map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.role})
                  </option>
                ))}
            </Select>
            <Textarea
              raised
              className="w-full"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Message content"
              rows={3}
              aria-label="Message content"
            />
            <Button
              variant="primary"
              size="md"
              className="w-full"
              disabled={!content.trim()}
              onClick={() => {
                void sendMessage({
                  toWorkspaceId: toId || null,
                  content: content.trim(),
                });
                setContent("");
              }}
            >
              Send
            </Button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {messages.length === 0 ? (
              <p className="p-3 text-xs text-faint">No messages.</p>
            ) : (
              <ul className="divide-y divide-border-subtle">
                {messages.map((m) => (
                  <li
                    key={m.id}
                    className={`p-4 text-xs ${m.read ? "opacity-70" : ""}`}
                  >
                    <div className="flex items-center gap-2 text-micro text-muted">
                      <span>
                        {nameOf(m.fromWorkspaceId)} → {nameOf(m.toWorkspaceId)}
                      </span>
                      {!m.read && (
                        <Button
                          variant="ghost"
                          size="xs"
                          className="ml-auto text-accent-hover"
                          onClick={() => void markMessageRead(m.id)}
                        >
                          mark read
                        </Button>
                      )}
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-fg-secondary">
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
