import { useEffect, useState } from "react";
import { useAppStore } from "../stores/appStore";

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
    <div className="flex w-[360px] shrink-0 flex-col border-l border-zinc-800 bg-zinc-950">
      <div className="flex items-center gap-2 border-b border-zinc-800 px-3 py-2">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium text-zinc-100">Knowledge</div>
          <div className="text-[11px] text-zinc-500">shared project notes</div>
        </div>
        <button
          className="rounded bg-zinc-800 px-2 py-1 text-xs hover:bg-zinc-700"
          onClick={() => void loadKnowledge()}
        >
          Refresh
        </button>
        <button
          className="rounded bg-zinc-800 px-2 py-1 text-xs hover:bg-zinc-700"
          onClick={() => setShowKnowledge(false)}
        >
          Close
        </button>
      </div>

      {!activeProjectId ? (
        <p className="p-3 text-xs text-zinc-600">Open a project first.</p>
      ) : (
        <>
          <div className="space-y-2 border-b border-zinc-800 p-3">
            <input
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="Key (e.g. architecture)"
              className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-xs outline-none focus:border-sky-600"
            />
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Content"
              rows={4}
              className="w-full resize-none rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-xs outline-none focus:border-sky-600"
            />
            <button
              disabled={!key.trim() || !content.trim()}
              onClick={() => {
                void upsertKnowledge(key.trim(), content);
                setKey("");
                setContent("");
              }}
              className="w-full rounded bg-sky-600 px-2 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-40"
            >
              Save note
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {knowledge.length === 0 ? (
              <p className="p-3 text-xs text-zinc-600">No notes yet.</p>
            ) : (
              knowledge.map((k) => (
                <details
                  key={k.id}
                  className="border-b border-zinc-900"
                  open
                >
                  <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-900">
                    {k.key}
                  </summary>
                  <pre className="whitespace-pre-wrap px-3 pb-3 text-[11px] text-zinc-400">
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
