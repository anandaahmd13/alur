import { invoke } from "@tauri-apps/api/core";
import type {
  AgentBinaryInfo,
  AgentType,
  AppState,
  Project,
  Workspace,
  WorkspaceDiff,
} from "./types";

export const api = {
  getAppState: () => invoke<AppState>("get_app_state"),
  openProject: (path: string) => invoke<Project>("open_project", { path }),
  setActiveProject: (projectId: string) =>
    invoke<void>("set_active_project", { projectId }),
  createWorkspace: (args: {
    projectId: string;
    name: string;
    agentType?: AgentType;
    baseRef?: string;
  }) =>
    invoke<Workspace>("create_workspace", {
      req: {
        projectId: args.projectId,
        name: args.name,
        agentType: args.agentType ?? null,
        baseRef: args.baseRef ?? null,
      },
    }),
  archiveWorkspace: (workspaceId: string) =>
    invoke<void>("archive_workspace", { workspaceId }),
  deleteWorkspace: (workspaceId: string) =>
    invoke<void>("delete_workspace", { workspaceId }),
  setWorkspaceAgent: (workspaceId: string, agentType: AgentType) =>
    invoke<Workspace>("set_workspace_agent", { workspaceId, agentType }),
  spawnAgent: (workspaceId: string, cols: number, rows: number) =>
    invoke<Workspace>("spawn_agent", {
      req: { workspaceId, cols, rows },
    }),
  stopAgent: (workspaceId: string) =>
    invoke<Workspace>("stop_agent", { workspaceId }),
  ptyWrite: (sessionId: string, data: string) =>
    invoke<void>("pty_write", { sessionId, dataIn: data }),
  ptyResize: (sessionId: string, cols: number, rows: number) =>
    invoke<void>("pty_resize", { sessionId, cols, rows }),
  markSessionExited: (
    sessionId: string,
    workspaceId: string | null,
    code: number | null,
  ) =>
    invoke<void>("mark_session_exited", { sessionId, workspaceId, code }),
  getWorkspaceDiff: (workspaceId: string) =>
    invoke<WorkspaceDiff>("get_workspace_diff", { workspaceId }),
  listAgentBinaries: () => invoke<AgentBinaryInfo[]>("list_agent_binaries"),
};
