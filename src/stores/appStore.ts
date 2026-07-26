import { create } from "zustand";
import { api } from "../lib/api";
import type {
  AgentBinaryInfo,
  AgentType,
  AppState,
  Workspace,
  WorkspaceDiff,
} from "../lib/types";

interface UiState {
  loading: boolean;
  error: string | null;
  selectedWorkspaceId: string | null;
  showArchived: boolean;
  showDiff: boolean;
  diff: WorkspaceDiff | null;
  agents: AgentBinaryInfo[];
  createName: string;
  gridCols: 1 | 2 | 3;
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
  spawn: (workspaceId: string, cols: number, rows: number) => Promise<Workspace>;
  stop: (workspaceId: string) => Promise<void>;
  loadDiff: (workspaceId: string) => Promise<void>;
  setShowDiff: (show: boolean) => void;
  setCreateName: (name: string) => void;
  setGridCols: (cols: 1 | 2 | 3) => void;
  setError: (error: string | null) => void;
  applyWorkspace: (workspace: Workspace) => void;
  onSessionExit: (
    sessionId: string,
    workspaceId: string | null,
    code: number | null,
  ) => Promise<void>;
}

const emptyState: AppState = {
  projects: [],
  workspaces: [],
  activeProjectId: null,
};

export const useAppStore = create<AppStore>((set, get) => ({
  ...emptyState,
  loading: false,
  error: null,
  selectedWorkspaceId: null,
  showArchived: false,
  showDiff: false,
  diff: null,
  agents: [],
  createName: "",
  gridCols: 2,

  setError: (error) => set({ error }),
  setCreateName: (createName) => set({ createName }),
  setGridCols: (gridCols) => set({ gridCols }),
  setShowDiff: (showDiff) => set({ showDiff }),
  selectWorkspace: (selectedWorkspaceId) => set({ selectedWorkspaceId }),

  applyWorkspace: (workspace) =>
    set((s) => ({
      workspaces: s.workspaces.map((w) =>
        w.id === workspace.id ? workspace : w,
      ),
    })),

  refresh: async () => {
    set({ loading: true, error: null });
    try {
      const [state, agents] = await Promise.all([
        api.getAppState(),
        api.listAgentBinaries(),
      ]);
      const selected =
        get().selectedWorkspaceId &&
        state.workspaces.some((w) => w.id === get().selectedWorkspaceId)
          ? get().selectedWorkspaceId
          : state.workspaces.find(
              (w) =>
                w.projectId === state.activeProjectId && !w.archived,
            )?.id ?? null;
      set({ ...state, agents, selectedWorkspaceId: selected, loading: false });
    } catch (e) {
      set({ loading: false, error: String(e) });
    }
  },

  openProjectPath: async (path) => {
    set({ loading: true, error: null });
    try {
      await api.openProject(path);
      await get().refresh();
    } catch (e) {
      set({ loading: false, error: String(e) });
    }
  },

  selectProject: async (projectId) => {
    await api.setActiveProject(projectId);
    await get().refresh();
  },

  createWorkspace: async () => {
    const { activeProjectId, createName } = get();
    if (!activeProjectId || !createName.trim()) return;
    set({ loading: true, error: null });
    try {
      const ws = await api.createWorkspace({
        projectId: activeProjectId,
        name: createName.trim(),
      });
      set({ createName: "", selectedWorkspaceId: ws.id });
      await get().refresh();
    } catch (e) {
      set({ loading: false, error: String(e) });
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
    set({ error: null });
    try {
      const diff = await api.getWorkspaceDiff(workspaceId);
      set({ diff, showDiff: true, selectedWorkspaceId: workspaceId });
    } catch (e) {
      set({ error: String(e) });
    }
  },

  onSessionExit: async (sessionId, workspaceId, code) => {
    await api.markSessionExited(sessionId, workspaceId, code);
    await get().refresh();
  },
}));
