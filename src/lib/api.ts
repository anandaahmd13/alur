import { invoke } from "@tauri-apps/api/core";
import type {
  AgentBinaryInfo,
  AgentMessage,
  AgentType,
  AppState,
  DispatchResult,
  KnowledgeEntry,
  MergeResult,
  McpServerStatus,
  Project,
  Task,
  TaskStatus,
  Workspace,
  WorkspaceDiff,
  WorkspaceRole,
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
    role?: WorkspaceRole;
    baseRef?: string;
  }) =>
    invoke<Workspace>("create_workspace", {
      req: {
        projectId: args.projectId,
        name: args.name,
        agentType: args.agentType ?? null,
        role: args.role ?? null,
        baseRef: args.baseRef ?? null,
      },
    }),
  archiveWorkspace: (workspaceId: string) =>
    invoke<void>("archive_workspace", { workspaceId }),
  deleteWorkspace: (workspaceId: string) =>
    invoke<void>("delete_workspace", { workspaceId }),
  setWorkspaceAgent: (workspaceId: string, agentType: AgentType) =>
    invoke<Workspace>("set_workspace_agent", { workspaceId, agentType }),
  setWorkspaceRole: (workspaceId: string, role: WorkspaceRole) =>
    invoke<Workspace>("set_workspace_role", { workspaceId, role }),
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
  listTasks: (projectId?: string | null, status?: TaskStatus | null) =>
    invoke<Task[]>("list_tasks", {
      projectId: projectId ?? null,
      status: status ?? null,
    }),
  createTask: (args: {
    projectId: string;
    title: string;
    description?: string;
    acceptanceCriteria?: string;
    workspaceId?: string | null;
  }) =>
    invoke<Task>("create_task", {
      req: {
        projectId: args.projectId,
        title: args.title,
        description: args.description ?? null,
        acceptanceCriteria: args.acceptanceCriteria ?? null,
        status: null,
        workspaceId: args.workspaceId ?? null,
      },
    }),
  updateTask: (args: {
    id: string;
    title?: string;
    description?: string;
    acceptanceCriteria?: string;
    status?: TaskStatus;
    workspaceId?: string | null;
    clearWorkspace?: boolean;
  }) =>
    invoke<Task>("update_task", {
      req: {
        id: args.id,
        title: args.title ?? null,
        description: args.description ?? null,
        acceptanceCriteria: args.acceptanceCriteria ?? null,
        status: args.status ?? null,
        workspaceId: args.workspaceId ?? null,
        clearWorkspace: args.clearWorkspace ?? false,
      },
    }),
  getTask: (taskId: string) => invoke<Task | null>("get_task", { taskId }),
  listKnowledge: (projectId: string) =>
    invoke<KnowledgeEntry[]>("list_knowledge", { projectId }),
  upsertKnowledge: (projectId: string, key: string, content: string) =>
    invoke<KnowledgeEntry>("upsert_knowledge", {
      req: { projectId, key, content },
    }),
  getSharedDbPath: () => invoke<string>("get_shared_db_path"),
  registerWorkspaceMcp: (workspaceId: string) =>
    invoke<string>("register_workspace_mcp", { workspaceId }),
  mcpServerStatus: () => invoke<McpServerStatus>("mcp_server_status"),
  sendMessage: (args: {
    projectId: string;
    fromWorkspaceId: string;
    toWorkspaceId?: string | null;
    content: string;
  }) =>
    invoke<AgentMessage>("send_message", {
      req: {
        projectId: args.projectId,
        fromWorkspaceId: args.fromWorkspaceId,
        toWorkspaceId: args.toWorkspaceId ?? null,
        content: args.content,
      },
    }),
  listMessages: (
    projectId: string,
    workspaceId?: string | null,
    unreadOnly?: boolean,
  ) =>
    invoke<AgentMessage[]>("list_messages", {
      projectId,
      workspaceId: workspaceId ?? null,
      unreadOnly: unreadOnly ?? false,
    }),
  markMessageRead: (messageId: string) =>
    invoke<AgentMessage>("mark_message_read", { messageId }),
  dispatchTasks: (projectId: string) =>
    invoke<DispatchResult>("dispatch_tasks", { projectId }),
  submitForReview: (taskId: string, fromWorkspaceId: string) =>
    invoke<Task>("submit_for_review", { taskId, fromWorkspaceId }),
  approveAndMerge: (workspaceId: string, taskId?: string | null) =>
    invoke<MergeResult>("approve_and_merge", {
      workspaceId,
      taskId: taskId ?? null,
    }),
};
