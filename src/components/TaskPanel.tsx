import { useEffect, useState } from "react";
import { useAppStore } from "../stores/appStore";
import type { Task, TaskStatus } from "../lib/types";

const STATUSES: TaskStatus[] = [
  "todo",
  "in_progress",
  "in_review",
  "done",
];

function statusLabel(s: TaskStatus) {
  return s.replace("_", " ");
}

function statusClass(s: TaskStatus) {
  switch (s) {
    case "todo":
      return "text-zinc-400";
    case "in_progress":
      return "text-sky-400";
    case "in_review":
      return "text-amber-400";
    case "done":
      return "text-emerald-400";
  }
}

export function TaskPanel() {
  const showTasks = useAppStore((s) => s.showTasks);
  const setShowTasks = useAppStore((s) => s.setShowTasks);
  const tasks = useAppStore((s) => s.tasks);
  const workspaces = useAppStore((s) => s.workspaces);
  const activeProjectId = useAppStore((s) => s.activeProjectId);
  const loadTasks = useAppStore((s) => s.loadTasks);
  const createTask = useAppStore((s) => s.createTask);
  const updateTaskStatus = useAppStore((s) => s.updateTaskStatus);
  const assignTaskWorkspace = useAppStore((s) => s.assignTaskWorkspace);
  const dispatchTasks = useAppStore((s) => s.dispatchTasks);
  const submitForReview = useAppStore((s) => s.submitForReview);
  const approveAndMerge = useAppStore((s) => s.approveAndMerge);
  const selectedWorkspaceId = useAppStore((s) => s.selectedWorkspaceId);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [criteria, setCriteria] = useState("");
  const [selected, setSelected] = useState<Task | null>(null);

  useEffect(() => {
    if (showTasks && activeProjectId) void loadTasks();
  }, [showTasks, activeProjectId, loadTasks]);

  if (!showTasks) return null;

  const projectWorkspaces = workspaces.filter(
    (w) => w.projectId === activeProjectId && !w.archived,
  );

  const handleCreate = async () => {
    if (!title.trim()) return;
    await createTask({
      title: title.trim(),
      description: description.trim() || undefined,
      acceptanceCriteria: criteria.trim() || undefined,
    });
    setTitle("");
    setDescription("");
    setCriteria("");
  };

  return (
    <div className="flex w-[380px] shrink-0 flex-col border-l border-zinc-800 bg-zinc-950">
      <div className="flex items-center gap-2 border-b border-zinc-800 px-3 py-2">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium text-zinc-100">Tasks</div>
          <div className="text-[11px] text-zinc-500">
            shared context · Phase 2
          </div>
        </div>
        <button
          className="rounded bg-emerald-700 px-2 py-1 text-xs text-white hover:bg-emerald-600"
          onClick={() => void dispatchTasks()}
          title="Assign unassigned todos to idle builders"
        >
          Dispatch
        </button>
        <button
          className="rounded bg-zinc-800 px-2 py-1 text-xs hover:bg-zinc-700"
          onClick={() => void loadTasks()}
        >
          Refresh
        </button>
        <button
          className="rounded bg-zinc-800 px-2 py-1 text-xs hover:bg-zinc-700"
          onClick={() => setShowTasks(false)}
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
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Task title"
              className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-xs outline-none focus:border-sky-600"
            />
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description (optional)"
              rows={2}
              className="w-full resize-none rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-xs outline-none focus:border-sky-600"
            />
            <textarea
              value={criteria}
              onChange={(e) => setCriteria(e.target.value)}
              placeholder="Acceptance criteria (optional)"
              rows={2}
              className="w-full resize-none rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-xs outline-none focus:border-sky-600"
            />
            <button
              onClick={() => void handleCreate()}
              disabled={!title.trim()}
              className="w-full rounded bg-sky-600 px-2 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-40"
            >
              Create task
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {tasks.length === 0 ? (
              <p className="p-3 text-xs text-zinc-600">No tasks yet.</p>
            ) : (
              <ul className="divide-y divide-zinc-900">
                {tasks.map((t) => (
                  <li key={t.id} className="p-3">
                    <button
                      className="w-full text-left"
                      onClick={() =>
                        setSelected(selected?.id === t.id ? null : t)
                      }
                    >
                      <div className="flex items-start gap-2">
                        <span
                          className={`mt-0.5 text-[10px] font-semibold uppercase ${statusClass(t.status)}`}
                        >
                          {statusLabel(t.status)}
                        </span>
                        <span className="min-w-0 flex-1 text-xs font-medium text-zinc-200">
                          {t.title}
                        </span>
                      </div>
                      {t.workspaceId && (
                        <div className="mt-1 text-[10px] text-zinc-600">
                          ws:{" "}
                          {projectWorkspaces.find((w) => w.id === t.workspaceId)
                            ?.name ?? t.workspaceId.slice(0, 8)}
                        </div>
                      )}
                    </button>

                    {selected?.id === t.id && (
                      <div className="mt-2 space-y-2 rounded border border-zinc-800 bg-zinc-900/50 p-2">
                        {t.description && (
                          <p className="text-[11px] text-zinc-400 whitespace-pre-wrap">
                            {t.description}
                          </p>
                        )}
                        {t.acceptanceCriteria && (
                          <div>
                            <div className="text-[10px] font-semibold uppercase text-zinc-600">
                              Acceptance
                            </div>
                            <p className="text-[11px] text-zinc-400 whitespace-pre-wrap">
                              {t.acceptanceCriteria}
                            </p>
                          </div>
                        )}
                        <div className="flex flex-wrap gap-1">
                          {STATUSES.map((s) => (
                            <button
                              key={s}
                              disabled={s === t.status}
                              onClick={() => void updateTaskStatus(t.id, s)}
                              className={`rounded px-1.5 py-0.5 text-[10px] ${
                                s === t.status
                                  ? "bg-zinc-100 text-zinc-900"
                                  : "bg-zinc-800 text-zinc-400 hover:bg-zinc-700"
                              } disabled:opacity-50`}
                            >
                              {statusLabel(s)}
                            </button>
                          ))}
                        </div>
                        <select
                          className="w-full rounded border border-zinc-700 bg-zinc-950 px-1.5 py-1 text-[11px]"
                          value={t.workspaceId ?? ""}
                          onChange={(e) =>
                            void assignTaskWorkspace(
                              t.id,
                              e.target.value || null,
                            )
                          }
                        >
                          <option value="">Unassigned</option>
                          {projectWorkspaces.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.name} ({w.role})
                            </option>
                          ))}
                        </select>
                        <div className="flex flex-wrap gap-1">
                          {t.status === "in_progress" && (
                            <button
                              className="rounded bg-amber-700 px-2 py-0.5 text-[10px] text-white hover:bg-amber-600"
                              onClick={() => void submitForReview(t.id)}
                            >
                              Submit review
                            </button>
                          )}
                          {t.status === "in_review" && t.workspaceId && (
                            <button
                              className="rounded bg-emerald-700 px-2 py-0.5 text-[10px] text-white hover:bg-emerald-600"
                              onClick={() =>
                                void approveAndMerge(t.workspaceId!, t.id)
                              }
                            >
                              Approve & merge
                            </button>
                          )}
                          {t.status === "in_review" &&
                            !t.workspaceId &&
                            selectedWorkspaceId && (
                              <button
                                className="rounded bg-emerald-700 px-2 py-0.5 text-[10px] text-white hover:bg-emerald-600"
                                onClick={() =>
                                  void approveAndMerge(
                                    selectedWorkspaceId,
                                    t.id,
                                  )
                                }
                              >
                                Approve selected ws
                              </button>
                            )}
                        </div>
                      </div>
                    )}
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
