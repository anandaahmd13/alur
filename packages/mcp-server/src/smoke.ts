import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { AlurDb, defaultDbPath } from "./db.js";

const tmp = path.join(
  os.tmpdir(),
  `alur-mcp-smoke-${Date.now()}.db`,
);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

try {
  // --- DB lifecycle ---
  const db = new AlurDb(tmp);
  const task = db.createTask({
    id: "t1",
    projectId: "p1",
    title: "Smoke task",
    description: "desc",
    acceptanceCriteria: "passes",
  });
  assert(task.status === "todo", "create status");

  const claimed = db.claimTask("t1", "ws1");
  assert(
    claimed.status === "in_progress" && claimed.workspaceId === "ws1",
    "claim failed",
  );

  let threw = false;
  try {
    db.updateTaskStatus("t1", "done");
  } catch {
    threw = true;
  }
  assert(threw, "expected invalid transition in_progress → done to throw");

  const review = db.updateTaskStatus("t1", "in_review");
  assert(review.status === "in_review", "review failed");

  const done = db.updateTaskStatus("t1", "done");
  assert(done.status === "done", "done failed");

  const listed = db.listTasks({ projectId: "p1", status: "done" });
  assert(listed.length === 1, "list filter");

  const k = db.upsertKnowledge({
    id: "k1",
    projectId: "p1",
    key: "acceptance",
    content: "must pass smoke",
  });
  assert(k.key === "acceptance", "knowledge upsert");

  const k2 = db.upsertKnowledge({
    id: "k2",
    projectId: "p1",
    key: "acceptance",
    content: "updated smoke note",
  });
  assert(k2.content.includes("updated"), "knowledge update");

  const found = db.searchKnowledge("p1", "smoke");
  assert(found.length === 1, "knowledge search");

  const msg = db.sendMessage({
    id: "m1",
    projectId: "p1",
    fromWorkspaceId: "ws1",
    toWorkspaceId: "ws2",
    content: "ready for review",
  });
  assert(msg.content.includes("review"), "send message");
  const inbox = db.listMessages({ projectId: "p1", workspaceId: "ws2" });
  assert(inbox.length >= 1, "list messages");
  db.markMessageRead("m1");
  assert(db.getMessage("m1")?.read === true, "mark read");

  db.close();

  // Re-open same file (WAL durability)
  const db2 = new AlurDb(tmp);
  assert(db2.getTask("t1")?.status === "done", "reopen task");
  assert(db2.getKnowledge("p1", "acceptance")?.content.includes("updated"), "reopen knowledge");
  db2.close();

  // Default path should prefer APPDATA on Windows (match Tauri dirs::data_dir)
  delete process.env.ALUR_DB_PATH;
  const def = defaultDbPath();
  if (process.platform === "win32" && process.env.APPDATA) {
    assert(
      def === path.join(process.env.APPDATA, "com.alur.app", "alur.db"),
      `default path should be Roaming, got ${def}`,
    );
  }

  // Built MCP entry must exist after build
  const entry = path.join(root, "dist", "index.js");
  assert(fs.existsSync(entry), `missing built entry: ${entry} (run pnpm mcp:build)`);

  // MCP process should at least start and stay alive briefly on stdio
  await new Promise<void>((resolve, reject) => {
    const child = spawn(process.execPath, [entry], {
      env: { ...process.env, ALUR_DB_PATH: tmp },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stderr = "";
    child.stderr?.on("data", (d) => {
      stderr += String(d);
    });
    const timer = setTimeout(() => {
      child.kill();
      resolve();
    }, 800);
    child.on("exit", (code, signal) => {
      clearTimeout(timer);
      // Spontaneous early exit is a crash
      if (code != null && code !== 0 && signal !== "SIGTERM" && signal !== "SIGKILL") {
        reject(new Error(`MCP crashed early code=${code} stderr=${stderr}`));
      } else {
        resolve();
      }
    });
    child.on("error", reject);
  });

  console.log("smoke ok", {
    db: tmp,
    task: done.id,
    knowledge: found[0].key,
    defaultDbPath: def,
    entry,
  });
} finally {
  for (const p of [tmp, `${tmp}-wal`, `${tmp}-shm`]) {
    try {
      fs.unlinkSync(p);
    } catch {
      /* ignore */
    }
  }
}
