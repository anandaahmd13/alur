import { openPath } from "@tauri-apps/plugin-opener";
import { useAppStore } from "../stores/appStore";

export function DiffPanel() {
  const showDiff = useAppStore((s) => s.showDiff);
  const diff = useAppStore((s) => s.diff);
  const setShowDiff = useAppStore((s) => s.setShowDiff);
  const loadDiff = useAppStore((s) => s.loadDiff);
  const workspaces = useAppStore((s) => s.workspaces);
  const setError = useAppStore((s) => s.setError);

  if (!showDiff || !diff) return null;

  const workspace = workspaces.find((w) => w.id === diff.workspaceId);

  const copyBranch = async () => {
    await navigator.clipboard.writeText(diff.branch);
  };

  const openFolder = async () => {
    if (!workspace) return;
    try {
      await openPath(workspace.worktreePath);
    } catch (e) {
      setError(String(e));
    }
  };

  return (
    <div className="flex w-[420px] shrink-0 flex-col border-l border-zinc-800 bg-zinc-950">
      <div className="flex items-center gap-2 border-b border-zinc-800 px-3 py-2">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium text-zinc-100">Diff</div>
          <div className="truncate text-[11px] text-zinc-500">{diff.branch}</div>
        </div>
        <button
          className="rounded bg-zinc-800 px-2 py-1 text-xs hover:bg-zinc-700"
          onClick={() => void loadDiff(diff.workspaceId)}
        >
          Refresh
        </button>
        <button
          className="rounded bg-zinc-800 px-2 py-1 text-xs hover:bg-zinc-700"
          onClick={() => void copyBranch()}
        >
          Copy branch
        </button>
        {workspace && (
          <button
            className="rounded bg-zinc-800 px-2 py-1 text-xs hover:bg-zinc-700"
            onClick={() => void openFolder()}
          >
            Folder
          </button>
        )}
        <button
          className="rounded bg-zinc-800 px-2 py-1 text-xs hover:bg-zinc-700"
          onClick={() => setShowDiff(false)}
        >
          Close
        </button>
      </div>

      {diff.stat && (
        <pre className="border-b border-zinc-800 px-3 py-2 text-[11px] text-zinc-400 whitespace-pre-wrap">
          {diff.stat.trim() || "No changes"}
        </pre>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {diff.files.length === 0 ? (
          <p className="p-3 text-xs text-zinc-600">Working tree clean.</p>
        ) : (
          diff.files.map((f) => (
            <details key={f.path} className="border-b border-zinc-900" open>
              <summary className="cursor-pointer px-3 py-2 text-xs text-zinc-300 hover:bg-zinc-900">
                <span className="mr-2 font-mono text-[10px] text-amber-400">
                  {f.status || "M"}
                </span>
                {f.path}
              </summary>
              <pre className="overflow-x-auto bg-black/40 px-3 py-2 font-mono text-[11px] leading-relaxed">
                {f.patch.split("\n").map((line, i) => {
                  let color = "text-zinc-400";
                  if (line.startsWith("+") && !line.startsWith("+++"))
                    color = "text-emerald-400";
                  else if (line.startsWith("-") && !line.startsWith("---"))
                    color = "text-red-400";
                  else if (line.startsWith("@@")) color = "text-sky-400";
                  return (
                    <div key={i} className={color}>
                      {line || " "}
                    </div>
                  );
                })}
              </pre>
            </details>
          ))
        )}
      </div>

      <div className="border-t border-zinc-800 px-3 py-2 text-[10px] text-zinc-600">
        Tip:{" "}
        <code className="text-zinc-400">
          gh pr create --head {diff.branch}
        </code>
      </div>
    </div>
  );
}
