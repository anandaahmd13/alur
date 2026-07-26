import { spawn } from "node:child_process";
import path from "node:path";
import os from "node:os";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(root, "package.json"));
const cargoBin = path.join(os.homedir(), ".cargo", "bin");
const cargoExe =
  process.platform === "win32"
    ? path.join(cargoBin, "cargo.exe")
    : path.join(cargoBin, "cargo");

if (!fs.existsSync(cargoExe)) {
  console.error(
    `cargo not found at ${cargoExe}\nInstall Rust: https://rustup.rs\nThen open a new terminal.`,
  );
  process.exit(1);
}

const pathKey = process.env.Path !== undefined ? "Path" : "PATH";
process.env[pathKey] = `${cargoBin}${path.delimiter}${process.env[pathKey] ?? ""}`;

const args = process.argv.slice(2);
if (args.length === 0) {
  console.error("usage: node scripts/with-cargo.mjs <command> [args...]");
  process.exit(1);
}

let command = args[0];
let commandArgs = args.slice(1);

// Prefer running Tauri CLI as a Node module (avoids .cmd spawn issues on Windows).
if (command === "tauri") {
  const cliPkg = path.dirname(require.resolve("@tauri-apps/cli/package.json"));
  const cliEntry = path.join(cliPkg, "tauri.js");
  command = process.execPath;
  commandArgs = [cliEntry, ...commandArgs];
}

const child = spawn(command, commandArgs, {
  stdio: "inherit",
  shell: false,
  env: process.env,
  cwd: root,
  windowsHide: true,
});

child.on("error", (err) => {
  console.error(err.message);
  process.exit(1);
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});
