#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { AlurDb, defaultDbPath } from "./db.js";
import { createAlurMcpServer } from "./server.js";

async function main() {
  const dbPath = defaultDbPath();
  const db = new AlurDb(dbPath);
  const server = createAlurMcpServer(db);
  const transport = new StdioServerTransport();

  const shutdown = () => {
    try {
      db.close();
    } catch {
      /* ignore */
    }
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  await server.connect(transport);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
