export type AgentType = "opencode" | "claude";
export type WorkspaceStatus = "idle" | "running" | "exited" | "error";

export interface Project {
  id: string;
  name: string;
  repoPath: string;
  createdAt: string;
}

export interface Workspace {
  id: string;
  projectId: string;
  name: string;
  branch: string;
  worktreePath: string;
  agentType: AgentType;
  status: WorkspaceStatus;
  sessionId: string | null;
  lastError: string | null;
  createdAt: string;
  archived: boolean;
}

export interface AppState {
  projects: Project[];
  workspaces: Workspace[];
  activeProjectId: string | null;
}

export interface DiffFile {
  path: string;
  status: string;
  patch: string;
}

export interface WorkspaceDiff {
  workspaceId: string;
  branch: string;
  files: DiffFile[];
  stat: string;
}

export interface AgentBinaryInfo {
  agentType: AgentType;
  available: boolean;
  path: string | null;
}

export interface PtyDataEvent {
  sessionId: string;
  data: string;
}

export interface PtyExitEvent {
  sessionId: string;
  workspaceId: string | null;
  code: number | null;
}
