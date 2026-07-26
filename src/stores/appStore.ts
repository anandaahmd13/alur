import { create } from "zustand";
import { api } from "../lib/api";
import type {
  AgentBinaryInfo,
  AgentMessage,
  AgentType,
  AppState,
  KnowledgeEntry,
  McpServerStatus,
  Task,
  TaskStatus,
  Workspace,
  WorkspaceDiff,
  WorkspaceRole,
} from "../lib/types";

export type NoticeTone = "error" | "success" | "info";

export interface Notice {
  tone: NoticeTone;
  message: string;
}

interface UiState {
  loading: boolean;
  notice: Notice | null;
  selectedWorkspaceId: string | null;
  showDiff: boolean;
  showTasks: boolean;
  showKnowledge: boolean;
  showMailbox: boolean;
  diff: WorkspaceDiff | null;
  agents: AgentBinaryInfo[];
  tasks: Task[];
  knowledge: KnowledgeEntry[];
  messages: AgentMessage[];
  createName: string;
  createRole: WorkspaceRole;
  gridCols: 1 | 2 | 3;
  mcpStatus: McpServerStatus | null;
}

interface AppStore extends AppState, UiState {
  refresh: () => Promise<void>;
  openProjectPath: (path: string) => Promise<void>;
  selectProject: (projectId: string) => Promise<void>;
  selectWorkspace: (workspaceId: string | null) => void;
  createWorkspace: () => Promise<void>;
  archiveWorkspace: (workspaceId: string) => Promise<void>;
  deleteWorkspace: (workspaceId: string) => Promise<void>;
  setAgent: (workspaceId: string, agentType: AgentType) => Promise<void>;
  setRole: (workspaceId: string, role: WorkspaceRole) => Promise<void>;
  spawn: (workspaceId: string, cols: number, rows: number) => Promise<Workspace>;
  stop: (workspaceId: string) => Promise<void>;
  loadDiff: (workspaceId: string) => Promise<void>;
  setShowDiff: (show: boolean) => void;
  setShowTasks: (show: boolean) => void;
  setShowKnowledge: (show: boolean) => void;
  setShowMailbox: (show: boolean) => void;
  setCreateName: (name: string) => void;
  setCreateRole: (role: WorkspaceRole) => void;
  setGridCols: (cols: 1 | 2 | 3) => void;
  /** @deprecated Prefer setNotice — kept as error shortcut for call sites */
  setError: (error: string | null) => void;
  setNotice: (notice: Notice | null) => void;
  applyWorkspace: (workspace: Workspace) => void;
  onSessionExit: (
    sessionId: string,
    workspaceId: string | null,
    code: number | null,
  ) => Promise<void>;
  loadTasks: () => Promise<void>;
  createTask: (args: {
    title: string;
    description?: string;
    acceptanceCriteria?: string;
    workspaceId?: string | null;
  }) => Promise<void>;
  updateTaskStatus: (id: string, status: TaskStatus) => Promise<void>;
  assignTaskWorkspace: (id: string, workspaceId: string | null) => Promise<void>;
  loadKnowledge: () => Promise<void>;
  upsertKnowledge: (key: string, content: string) => Promise<void>;
  loadMcpStatus: () => Promise<void>;
  registerWorkspaceMcp: (workspaceId: string) => Promise<void>;
  loadMessages: () => Promise<void>;
  sendMessage: (args: {
    toWorkspaceId?: string | null;
    content: string;
  }) => Promise<void>;
  markMessageRead: (messageId: string) => Promise<void>;
  dispatchTasks: () => Promise<void>;
  submitForReview: (taskId: string) => Promise<void>;
  approveAndMerge: (workspaceId: string, taskId?: string | null) => Promise<void>;
}

const emptyState: AppState = {
  projects: [],
  workspaces: [],
  activeProjectId: null,
};

function asError(e: unknown): Notice {
  return { tone: "error", message: String(e) };
}

export const useAppStore = create<AppStore>((set, get) => ({
  ...emptyState,
  loading: false,
  notice: null,
  selectedWorkspaceId: null,
  showDiff: false,
  showTasks: false,
  showKnowledge: false,
  showMailbox: false,
  diff: null,
  agents: [],
  tasks: [],
  knowledge: [],
  messages: [],
  createName: "",
  createRole: "builder",
  gridCols: 2,
  mcpStatus: null,

  setNotice: (notice) => set({ notice }),
  setError: (error) =>
    set({ notice: error ? { tone: "error", message: error } : null }),
  setCreateName: (createName) => set({ createName }),
  setCreateRole: (createRole) => set({ createRole }),
  setGridCols: (gridCols) => set({ gridCols }),
  setShowDiff: (showDiff) => set({ showDiff }),
  setShowTasks: (showTasks) => set({ showTasks }),
  setShowKnowledge: (showKnowledge) => set({ showKnowledge }),
  setShowMailbox: (showMailbox) => set({ showMailbox }),
  selectWorkspace: (selectedWorkspaceId) => set({ selectedWorkspaceId }),

  applyWorkspace: (workspace) =>
    set((s) => ({
      workspaces: s.workspaces.map((w) =>
        w.id === workspace.id ? workspace : w,
      ),
    })),

  refresh: async () => {
    set({ loading: true, notice: null });
    try {
      const [state, agents] = await Promise.all([
        api.getAppState(),
        api.listAgentBinaries(),
      ]);
      const selected =
        get().selectedWorkspaceId &&
        state.workspaces.some((w) => w.id === get().selectedWorkspaceId)
          ? get().selectedWorkspaceId
          : (state.workspaces.find(
              (w) => w.projectId === state.activeProjectId && !w.archived,
            )?.id ?? null);
      set({
        ...state,
        agents,
        selectedWorkspaceId: selected,
        loading: false,
      });
      if (state.activeProjectId) {
        void get().loadTasks();
        void get().loadKnowledge();
        void get().loadMessages();
      }
    } catch (e) {
      set({ loading: false, notice: asError(e) });
    }
  },

  openProjectPath: async (path) => {
    set({ loading: true, notice: null });
    try {
      await api.openProject(path);
      await get().refresh();
    } catch (e) {
      set({ loading: false, notice: asError(e) });
    }
  },

  selectProject: async (projectId) => {
    await api.setActiveProject(projectId);
    await get().refresh();
  },

  createWorkspace: async () => {
    const { activeProjectId, createName, createRole } = get();
    if (!activeProjectId || !createName.trim()) return;
    set({ loading: true, notice: null });
    try {
      const ws = await api.createWorkspace({
        projectId: activeProjectId,
        name: createName.trim(),
        role: createRole,
      });
      set({ createName: "", selectedWorkspaceId: ws.id });
      await get().refresh();
    } catch (e) {
      set({ loading: false, notice: asError(e) });
    }
  },

  archiveWorkspace: async (workspaceId) => {
    await api.archiveWorkspace(workspaceId);
    await get().refresh();
  },

  deleteWorkspace: async (workspaceId) => {
    await api.deleteWorkspace(workspaceId);
    if (get().selectedWorkspaceId === workspaceId) {
      set({ selectedWorkspaceId: null, showDiff: false, diff: null });
    }
    await get().refresh();
  },

  setAgent: async (workspaceId, agentType) => {
    const ws = await api.setWorkspaceAgent(workspaceId, agentType);
    get().applyWorkspace(ws);
  },

  setRole: async (workspaceId, role) => {
    const ws = await api.setWorkspaceRole(workspaceId, role);
    get().applyWorkspace(ws);
  },

  spawn: async (workspaceId, cols, rows) => {
    const ws = await api.spawnAgent(workspaceId, cols, rows);
    get().applyWorkspace(ws);
    return ws;
  },

  stop: async (workspaceId) => {
    const ws = await api.stopAgent(workspaceId);
    get().applyWorkspace(ws);
  },

  loadDiff: async (workspaceId) => {
    set({ notice: null });
    try {
      const diff = await api.getWorkspaceDiff(workspaceId);
      set({
        diff,
        showDiff: true,
        showTasks: false,
        showKnowledge: false,
        showMailbox: false,
        selectedWorkspaceId: workspaceId,
      });
    } catch (e) {
      set({ notice: asError(e) });
    }
  },

  onSessionExit: async (sessionId, workspaceId, code) => {
    await api.markSessionExited(sessionId, workspaceId, code);
    await get().refresh();
  },

  loadTasks: async () => {
    const projectId = get().activeProjectId;
    if (!projectId) {
      set({ tasks: [] });
      return;
    }
    try {
      const tasks = await api.listTasks(projectId);
      set({ tasks });
    } catch (e) {
      set({ notice: asError(e) });
    }
  },

  createTask: async (args) => {
    const projectId = get().activeProjectId;
    if (!projectId) return;
    try {
      await api.createTask({ projectId, ...args });
      await get().loadTasks();
    } catch (e) {
      set({ notice: asError(e) });
    }
  },

  updateTaskStatus: async (id, status) => {
    try {
      await api.updateTask({ id, status });
      await get().loadTasks();
    } catch (e) {
      set({ notice: asError(e) });
    }
  },

  assignTaskWorkspace: async (id, workspaceId) => {
    try {
      await api.updateTask({
        id,
        workspaceId,
        clearWorkspace: workspaceId == null,
      });
      await get().loadTasks();
    } catch (e) {
      set({ notice: asError(e) });
    }
  },

  loadKnowledge: async () => {
    const projectId = get().activeProjectId;
    if (!projectId) {
      set({ knowledge: [] });
      return;
    }
    try {
      const knowledge = await api.listKnowledge(projectId);
      set({ knowledge });
    } catch (e) {
      set({ notice: asError(e) });
    }
  },

  upsertKnowledge: async (key, content) => {
    const projectId = get().activeProjectId;
    if (!projectId) return;
    try {
      await api.upsertKnowledge(projectId, key, content);
      await get().loadKnowledge();
    } catch (e) {
      set({ notice: asError(e) });
    }
  },

  loadMcpStatus: async () => {
    try {
      const mcpStatus = await api.mcpServerStatus();
      set({ mcpStatus });
    } catch (e) {
      set({
        mcpStatus: {
          ready: false,
          entry: null,
          dbPath: null,
          message: String(e),
        },
      });
    }
  },

  registerWorkspaceMcp: async (workspaceId) => {
    try {
      await api.registerWorkspaceMcp(workspaceId);
      await get().loadMcpStatus();
    } catch (e) {
      set({ notice: asError(e) });
    }
  },

  loadMessages: async () => {
    const projectId = get().activeProjectId;
    if (!projectId) {
      set({ messages: [] });
      return;
    }
    try {
      const messages = await api.listMessages(projectId);
      set({ messages });
    } catch (e) {
      set({ notice: asError(e) });
    }
  },

  sendMessage: async ({ toWorkspaceId, content }) => {
    const projectId = get().activeProjectId;
    const from = get().selectedWorkspaceId;
    if (!projectId || !from) {
      set({
        notice: { tone: "error", message: "Select a workspace first" },
      });
      return;
    }
    try {
      await api.sendMessage({
        projectId,
        fromWorkspaceId: from,
        toWorkspaceId,
        content,
      });
      await get().loadMessages();
    } catch (e) {
      set({ notice: asError(e) });
    }
  },

  markMessageRead: async (messageId) => {
    try {
      await api.markMessageRead(messageId);
      await get().loadMessages();
    } catch (e) {
      set({ notice: asError(e) });
    }
  },

  dispatchTasks: async () => {
    const projectId = get().activeProjectId;
    if (!projectId) return;
    try {
      const result = await api.dispatchTasks(projectId);
      await get().loadTasks();
      await get().loadMessages();
      if (result.message) {
        set({
          notice: { tone: "success", message: result.message },
        });
      } else {
        set({ notice: null });
      }
    } catch (e) {
      set({ notice: asError(e) });
    }
  },

  submitForReview: async (taskId) => {
    const from = get().selectedWorkspaceId;
    if (!from) {
      set({
        notice: {
          tone: "error",
          message: "Select the builder workspace first",
        },
      });
      return;
    }
    try {
      await api.submitForReview(taskId, from);
      await get().loadTasks();
      await get().loadMessages();
    } catch (e) {
      set({ notice: asError(e) });
    }
  },

  approveAndMerge: async (workspaceId, taskId) => {
    try {
      const result = await api.approveAndMerge(workspaceId, taskId);
      await get().loadTasks();
      await get().loadMessages();
      set({
        notice: {
          tone: "success",
          message: result.output || "Merged successfully",
        },
      });
    } catch (e) {
      set({ notice: asError(e) });
    }
  },
}));
