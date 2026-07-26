import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { AlurDb, type TaskStatus } from "./db.js";

const taskStatusSchema = z.enum(["todo", "in_progress", "in_review", "done"]);

function text(data: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: typeof data === "string" ? data : JSON.stringify(data, null, 2),
      },
    ],
  };
}

export function createAlurMcpServer(db: AlurDb): McpServer {
  const server = new McpServer({
    name: "alur-shared-context",
    version: "0.1.0",
  });

  server.tool(
    "list_tasks",
    "List Alur tasks, optionally filtered by project, status, or workspace",
    {
      project_id: z.string().optional().describe("Filter by project id"),
      status: taskStatusSchema.optional(),
      workspace_id: z.string().optional(),
    },
    async (args) => {
      const tasks = db.listTasks({
        projectId: args.project_id,
        status: args.status as TaskStatus | undefined,
        workspaceId: args.workspace_id,
      });
      return text({ count: tasks.length, tasks });
    },
  );

  server.tool(
    "create_task",
    "Create a new task in the Alur shared task store",
    {
      project_id: z.string().describe("Project id this task belongs to"),
      title: z.string().min(1),
      description: z.string().optional(),
      acceptance_criteria: z.string().optional(),
      workspace_id: z.string().optional(),
    },
    async (args) => {
      const task = db.createTask({
        id: randomUUID(),
        projectId: args.project_id,
        title: args.title,
        description: args.description,
        acceptanceCriteria: args.acceptance_criteria,
        workspaceId: args.workspace_id ?? null,
      });
      return text(task);
    },
  );

  server.tool(
    "claim_task",
    "Claim a task for a workspace (sets status to in_progress)",
    {
      task_id: z.string(),
      workspace_id: z.string(),
      claimed_by: z
        .string()
        .optional()
        .describe("Optional agent/workspace label"),
    },
    async (args) => {
      const task = db.claimTask(
        args.task_id,
        args.workspace_id,
        args.claimed_by,
      );
      return text(task);
    },
  );

  server.tool(
    "update_task_status",
    "Update task status: todo → in_progress → in_review → done",
    {
      task_id: z.string(),
      status: taskStatusSchema,
      workspace_id: z.string().optional(),
    },
    async (args) => {
      const task = db.updateTaskStatus(
        args.task_id,
        args.status as TaskStatus,
        args.workspace_id,
      );
      return text(task);
    },
  );

  server.tool(
    "get_task",
    "Get a single task by id (includes acceptance criteria)",
    {
      task_id: z.string(),
    },
    async (args) => {
      const task = db.getTask(args.task_id);
      if (!task) throw new Error(`Task not found: ${args.task_id}`);
      return text(task);
    },
  );

  server.tool(
    "list_knowledge",
    "List project knowledge notes for a project",
    {
      project_id: z.string(),
    },
    async (args) => {
      const entries = db.listKnowledge(args.project_id);
      return text({ count: entries.length, entries });
    },
  );

  server.tool(
    "get_knowledge",
    "Get a project knowledge note by key",
    {
      project_id: z.string(),
      key: z.string(),
    },
    async (args) => {
      const entry = db.getKnowledge(args.project_id, args.key);
      if (!entry) {
        throw new Error(
          `Knowledge not found: ${args.project_id}/${args.key}`,
        );
      }
      return text(entry);
    },
  );

  server.tool(
    "upsert_knowledge",
    "Create or update a project knowledge note",
    {
      project_id: z.string(),
      key: z.string().min(1),
      content: z.string(),
    },
    async (args) => {
      const entry = db.upsertKnowledge({
        id: randomUUID(),
        projectId: args.project_id,
        key: args.key,
        content: args.content,
      });
      return text(entry);
    },
  );

  server.tool(
    "search_knowledge",
    "Search project knowledge notes by key/content substring",
    {
      project_id: z.string(),
      query: z.string().min(1),
    },
    async (args) => {
      const entries = db.searchKnowledge(args.project_id, args.query);
      return text({ count: entries.length, entries });
    },
  );

  server.tool(
    "send_message",
    "Send a mailbox message to another workspace (or broadcast if to_workspace_id omitted)",
    {
      project_id: z.string(),
      from_workspace_id: z.string(),
      to_workspace_id: z.string().optional(),
      content: z.string().min(1),
    },
    async (args) => {
      const msg = db.sendMessage({
        id: randomUUID(),
        projectId: args.project_id,
        fromWorkspaceId: args.from_workspace_id,
        toWorkspaceId: args.to_workspace_id ?? null,
        content: args.content,
      });
      return text(msg);
    },
  );

  server.tool(
    "read_messages",
    "Read mailbox messages for a project / workspace",
    {
      project_id: z.string(),
      workspace_id: z.string().optional(),
      unread_only: z.boolean().optional(),
    },
    async (args) => {
      const messages = db.listMessages({
        projectId: args.project_id,
        workspaceId: args.workspace_id,
        unreadOnly: args.unread_only,
      });
      return text({ count: messages.length, messages });
    },
  );

  server.tool(
    "mark_message_read",
    "Mark a mailbox message as read",
    {
      message_id: z.string(),
    },
    async (args) => {
      const msg = db.markMessageRead(args.message_id);
      return text(msg);
    },
  );

  return server;
}
