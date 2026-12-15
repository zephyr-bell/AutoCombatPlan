/**
 * export-upstream.mjs — 从已提交内容导出上游目录：剔除非脚本文件，落到 bettergi-scripts-list 的 repo/js/AutoCombatPlan/。
 * 运行：node tools/export-upstream.mjs <bettergi-scripts-list 仓库路径>
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NAME = "AutoCombatPlan";
const EXCLUDES = ["ui", "docs", "tools", ".gitignore", ".gitattributes"];

const repo = process.argv[2];
if (!repo) {
  console.error("用法：node tools/export-upstream.mjs <bettergi-scripts-list 仓库路径>");
  process.exit(1);
}
const upstream = path.resolve(repo);
const jsDir = path.join(upstream, "repo", "js");
if (!fs.existsSync(jsDir)) {
  console.error(`找不到 ${jsDir}，路径不是 bettergi-scripts-list 仓库`);
  process.exit(1);
}

const status = execFileSync("git", ["status", "--porcelain"], { cwd: ROOT, encoding: "utf8" }).trim();
if (status) {
  console.error(`工作区不干净，先提交再导出：\n${status}`);
  process.exit(1);
}

const dest = path.join(jsDir, NAME);
const tarFile = path.join(os.tmpdir(), `export-upstream-${process.pid}.tar`);

const archiveArgs = [
  "archive",
  "HEAD",
  "--format=tar",
  `--output=${tarFile}`,
  "--",
  ".",
  ...EXCLUDES.map((p) => `:(exclude)${p}`),
];

try {
  execFileSync("git", archiveArgs, { cwd: ROOT, stdio: ["ignore", "inherit", "inherit"] });
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  execFileSync("tar", ["-xf", tarFile, "-C", dest], { stdio: "inherit" });
} finally {
  fs.rmSync(tarFile, { force: true });
}

const entries = fs.readdirSync(dest, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
console.log(`\n已导出 ${countFiles(dest)} 个文件 → ${dest}`);
for (const entry of entries) console.log(`  ${entry.name}${entry.isDirectory() ? "/" : ""}`);

function countFiles(dir) {
  let count = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    count += entry.isDirectory() ? countFiles(path.join(dir, entry.name)) : 1;
  }
  return count;
}
