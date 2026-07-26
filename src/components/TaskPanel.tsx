import { useEffect, useState } from "react";
import { useAppStore } from "../stores/appStore";
import type { Task, TaskStatus } from "../lib/types";
import { Button, Input, PanelHeader, Select, Textarea } from "./ui";
import { cn } from "../lib/cn";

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
      return "text-muted";
    case "in_progress":
      return "text-accent-hover";
    case "in_review":
      return "text-status-exited";
    case "done":
      return "text-status-running";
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
    <div className="flex w-[380px] shrink-0 flex-col border-l border-border-subtle bg-surface-raised/60 backdrop-blur-xl">
      <PanelHeader title="Tasks" subtitle="shared context · Phase 2">
        <Button
          variant="success"
          size="sm"
          onClick={() => void dispatchTasks()}
          title="Assign unassigned todos to idle builders"
        >
          Dispatch
        </Button>
        <Button size="sm" onClick={() => void loadTasks()}>
          Refresh
        </Button>
        <Button size="sm" onClick={() => setShowTasks(false)}>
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
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Task title"
              aria-label="Task title"
            />
            <Textarea
              raised
              className="w-full"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description (optional)"
              rows={2}
              aria-label="Task description"
            />
            <Textarea
              raised
              className="w-full"
              value={criteria}
              onChange={(e) => setCriteria(e.target.value)}
              placeholder="Acceptance criteria (optional)"
              rows={2}
              aria-label="Acceptance criteria"
            />
            <Button
              variant="primary"
              size="md"
              className="w-full"
              onClick={() => void handleCreate()}
              disabled={!title.trim()}
            >
              Create task
            </Button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {tasks.length === 0 ? (
              <p className="p-3 text-xs text-faint">No tasks yet.</p>
            ) : (
              <ul className="divide-y divide-border-subtle">
                {tasks.map((t) => (
                  <li key={t.id} className="p-4">
                    <button
                      type="button"
                      className="w-full rounded-md text-left outline-none focus-visible:ring-1 focus-visible:ring-focus-ring"
                      onClick={() =>
                        setSelected(selected?.id === t.id ? null : t)
                      }
                      aria-expanded={selected?.id === t.id}
                    >
                      <div className="flex items-start gap-2">
                        <span
                          className={cn(
                            "mt-0.5 text-micro font-semibold uppercase",
                            statusClass(t.status),
                          )}
                        >
                          {statusLabel(t.status)}
                        </span>
                        <span className="min-w-0 flex-1 text-xs font-medium text-fg">
                          {t.title}
                        </span>
                      </div>
                      {t.workspaceId && (
                        <div className="mt-1 text-micro text-muted">
                          ws:{" "}
                          {projectWorkspaces.find((w) => w.id === t.workspaceId)
                            ?.name ?? t.workspaceId.slice(0, 8)}
                        </div>
                      )}
                    </button>

                    {selected?.id === t.id && (
                      <div className="mt-2 space-y-2 rounded-md border border-border-subtle bg-surface-raised p-2">
                        {t.description && (
                          <p className="whitespace-pre-wrap text-caption text-fg-secondary">
                            {t.description}
                          </p>
                        )}
                        {t.acceptanceCriteria && (
                          <div>
                            <div className="text-micro font-semibold uppercase text-muted">
                              Acceptance
                            </div>
                            <p className="whitespace-pre-wrap text-caption text-fg-secondary">
                              {t.acceptanceCriteria}
                            </p>
                          </div>
                        )}
                        <div className="flex flex-wrap gap-1">
                          {STATUSES.map((s) => (
                            <Button
                              key={s}
                              size="xs"
                              variant={s === t.status ? "toggleOn" : "toggle"}
                              disabled={s === t.status}
                              onClick={() => void updateTaskStatus(t.id, s)}
                            >
                              {statusLabel(s)}
                            </Button>
                          ))}
                        </div>
                        <Select
                          text="caption"
                          className="w-full"
                          value={t.workspaceId ?? ""}
                          aria-label={`Assign workspace for ${t.title}`}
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
                        </Select>
                        <div className="flex flex-wrap gap-1">
                          {t.status === "in_progress" && (
                            <Button
                              size="xs"
                              className="bg-status-exited/15 text-status-exited hover:bg-status-exited/25"
                              onClick={() => void submitForReview(t.id)}
                            >
                              Submit review
                            </Button>
                          )}
                          {t.status === "in_review" && t.workspaceId && (
                            <Button
                              variant="success"
                              size="xs"
                              onClick={() =>
                                void approveAndMerge(t.workspaceId!, t.id)
                              }
                            >
                              Approve & merge
                            </Button>
                          )}
                          {t.status === "in_review" &&
                            !t.workspaceId &&
                            selectedWorkspaceId && (
                              <Button
                                variant="success"
                                size="xs"
                                onClick={() =>
                                  void approveAndMerge(
                                    selectedWorkspaceId,
                                    t.id,
                                  )
                                }
                              >
                                Approve selected ws
                              </Button>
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
