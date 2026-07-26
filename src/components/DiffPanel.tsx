import { openPath } from "@tauri-apps/plugin-opener";
import { useAppStore } from "../stores/appStore";
import { Button, PanelHeader } from "./ui";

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
    <div className="flex w-[420px] shrink-0 flex-col border-l border-border-subtle bg-surface-raised/60 backdrop-blur-xl">
      <PanelHeader title="Diff" subtitle={diff.branch}>
        <Button size="sm" onClick={() => void loadDiff(diff.workspaceId)}>
          Refresh
        </Button>
        <Button size="sm" onClick={() => void copyBranch()}>
          Copy branch
        </Button>
        {workspace && (
          <Button size="sm" onClick={() => void openFolder()}>
            Folder
          </Button>
        )}
        <Button size="sm" onClick={() => setShowDiff(false)}>
          Close
        </Button>
      </PanelHeader>

      {diff.stat && (
        <pre className="whitespace-pre-wrap border-b border-border-subtle px-3 py-2 text-caption text-fg-secondary">
          {diff.stat.trim() || "No changes"}
        </pre>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {diff.files.length === 0 ? (
          <p className="p-3 text-xs text-faint">Working tree clean.</p>
        ) : (
          diff.files.map((f) => (
            <details
              key={f.path}
              className="border-b border-border-subtle"
              open
            >
              <summary className="cursor-pointer px-3 py-2 text-xs text-fg-secondary hover:bg-surface-overlay">
                <span className="mr-2 font-mono text-micro text-status-exited">
                  {f.status || "M"}
                </span>
                {f.path}
              </summary>
              <pre className="overflow-x-auto bg-surface-raised px-3 py-2 font-mono text-caption leading-relaxed">
                {f.patch.split("\n").map((line, i) => {
                  let color = "text-fg-secondary";
                  if (line.startsWith("+") && !line.startsWith("+++"))
                    color = "text-status-running";
                  else if (line.startsWith("-") && !line.startsWith("---"))
                    color = "text-status-error";
                  else if (line.startsWith("@@")) color = "text-accent-hover";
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

      <div className="border-t border-border-subtle px-3 py-2 text-micro text-faint">
        Tip:{" "}
        <code className="text-fg-secondary">
          gh pr create --head {diff.branch}
        </code>
      </div>
    </div>
  );
}
