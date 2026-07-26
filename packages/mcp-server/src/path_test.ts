import path from "node:path";
import { defaultDbPath } from "./db.js";

const expectedRoaming = process.env.APPDATA
  ? path.join(process.env.APPDATA, "com.alur.app", "alur.db")
  : null;

delete process.env.ALUR_DB_PATH;
const got = defaultDbPath();

if (process.platform === "win32" && expectedRoaming) {
  if (got !== expectedRoaming) {
    console.error("FAIL defaultDbPath mismatch");
    console.error(" got:", got);
    console.error(" exp:", expectedRoaming);
    process.exit(1);
  }
}

console.log("path ok", got);
