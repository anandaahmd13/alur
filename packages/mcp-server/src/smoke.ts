import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { AlurDb } from "./db.js";

const tmp = path.join(
  os.tmpdir(),
  `alur-mcp-smoke-${Date.now()}.db`,
);

try {
  const db = new AlurDb(tmp);
  const task = db.createTask({
    id: "t1",
    projectId: "p1",
    title: "Smoke task",
    description: "desc",
    acceptanceCriteria: "passes",
  });
  if (task.status !== "todo") throw new Error("create status");

  const claimed = db.claimTask("t1", "ws1");
  if (claimed.status !== "in_progress" || claimed.workspaceId !== "ws1") {
    throw new Error("claim failed");
  }

  const review = db.updateTaskStatus("t1", "in_review");
  if (review.status !== "in_review") throw new Error("review failed");

  const done = db.updateTaskStatus("t1", "done");
  if (done.status !== "done") throw new Error("done failed");

  const k = db.upsertKnowledge({
    id: "k1",
    projectId: "p1",
    key: "acceptance",
    content: "must pass smoke",
  });
  if (k.key !== "acceptance") throw new Error("knowledge upsert");

  const found = db.searchKnowledge("p1", "smoke");
  if (found.length !== 1) throw new Error("knowledge search");

  db.close();
  console.log("smoke ok", { db: tmp, task: done.id, knowledge: found[0].key });
} finally {
  try {
    fs.unlinkSync(tmp);
    fs.unlinkSync(`${tmp}-wal`);
    fs.unlinkSync(`${tmp}-shm`);
  } catch {
    /* ignore */
  }
}
