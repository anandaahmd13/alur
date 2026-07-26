export type AgentType = "opencode" | "claude" | "codex";
export type WorkspaceStatus = "idle" | "running" | "exited" | "error";
export type WorkspaceRole = "builder" | "reviewer" | "scout" | "coordinator";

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
  role: WorkspaceRole;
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

export type TaskStatus = "todo" | "in_progress" | "in_review" | "done";

export interface Task {
  id: string;
  projectId: string;
  title: string;
  description: string;
  acceptanceCriteria: string;
  status: TaskStatus;
  workspaceId: string | null;
  claimedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeEntry {
  id: string;
  projectId: string;
  key: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface McpServerStatus {
  ready: boolean;
  entry: string | null;
  dbPath: string | null;
  message: string | null;
}

export interface AgentMessage {
  id: string;
  projectId: string;
  fromWorkspaceId: string;
  toWorkspaceId: string | null;
  content: string;
  read: boolean;
  createdAt: string;
}

export interface DispatchResult {
  assigned: Task[];
  skipped: number;
  message: string;
}

export interface MergeResult {
  workspaceId: string;
  branch: string;
  baseBranch: string;
  merged: boolean;
  output: string;
}
