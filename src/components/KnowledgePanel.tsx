import { useEffect, useState } from "react";
import { useAppStore } from "../stores/appStore";
import { Button, Input, PanelHeader, Textarea } from "./ui";

export function KnowledgePanel() {
  const showKnowledge = useAppStore((s) => s.showKnowledge);
  const setShowKnowledge = useAppStore((s) => s.setShowKnowledge);
  const knowledge = useAppStore((s) => s.knowledge);
  const activeProjectId = useAppStore((s) => s.activeProjectId);
  const loadKnowledge = useAppStore((s) => s.loadKnowledge);
  const upsertKnowledge = useAppStore((s) => s.upsertKnowledge);

  const [key, setKey] = useState("");
  const [content, setContent] = useState("");

  useEffect(() => {
    if (showKnowledge && activeProjectId) void loadKnowledge();
  }, [showKnowledge, activeProjectId, loadKnowledge]);

  if (!showKnowledge) return null;

  return (
    <div className="flex w-[360px] shrink-0 flex-col border-l border-border-subtle bg-surface-raised/60 backdrop-blur-xl">
      <PanelHeader title="Knowledge" subtitle="shared project notes">
        <Button size="sm" onClick={() => void loadKnowledge()}>
          Refresh
        </Button>
        <Button size="sm" onClick={() => setShowKnowledge(false)}>
          Close
        </Button>
      </PanelHeader>

      {!activeProjectId ? (
        <p className="p-3 text-xs text-faint">Open a project first.</p>
      ) : (
        <>
          <div className="space-y-2.5 border-b border-border-subtle p-4">
            <Input
              raised
              className="w-full"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="Key (e.g. architecture)"
              aria-label="Knowledge key"
            />
            <Textarea
              raised
              className="w-full"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Content"
              rows={4}
              aria-label="Knowledge content"
            />
            <Button
              variant="primary"
              size="md"
              className="w-full"
              disabled={!key.trim() || !content.trim()}
              onClick={() => {
                void upsertKnowledge(key.trim(), content);
                setKey("");
                setContent("");
              }}
            >
              Save note
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {knowledge.length === 0 ? (
              <p className="p-3 text-xs text-faint">No notes yet.</p>
            ) : (
              knowledge.map((k) => (
                <details
                  key={k.id}
                  className="border-b border-border-subtle"
                  open
                >
                  <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-fg hover:bg-surface-overlay">
                    {k.key}
                  </summary>
                  <pre className="whitespace-pre-wrap px-3 pb-3 text-caption text-fg-secondary">
                    {k.content}
                  </pre>
                </details>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
