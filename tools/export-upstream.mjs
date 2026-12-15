/**
 * export-upstream.mjs — 从已提交内容导出上游目录：剔除非脚本文件，落到 bettergi-scripts-list 的 repo/js/AutoCombatPlan/。
 * 运行：node tools/export-upstream.mjs <bettergi-scripts-list 仓库路径>
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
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

const tracked = execFileSync("git", ["ls-tree", "-r", "-z", "--name-only", "HEAD"], { cwd: ROOT, encoding: "utf8" });
const files = tracked.split("\0").filter((file) => file && !EXCLUDES.some((p) => file === p || file.startsWith(`${p}/`)));

const dest = path.join(jsDir, NAME);
fs.rmSync(dest, { recursive: true, force: true });
for (const file of files) {
  const target = path.join(dest, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(ROOT, file), target);
}

const entries = fs.readdirSync(dest, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
console.log(`已导出 ${files.length} 个文件 → ${dest}`);
for (const entry of entries) console.log(`  ${entry.name}${entry.isDirectory() ? "/" : ""}`);
