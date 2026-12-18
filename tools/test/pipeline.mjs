/**
 * pipeline.mjs — 完整通路测试：夹具 JSON → 读盘 → 判日型 → 执行日型 → 写 played → 通知输出。
 * 运行：node tools/test/pipeline.mjs
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const FIXTURES = path.join(HERE, "fixtures");
const UID = "100000001";

// =====  BGI 桩  =====

let vfs = new Map();

function normalize(p) {
  return String(p).replace(/\\/g, "/");
}

globalThis.file = {
  isFile(p) {
    return vfs.has(normalize(p));
  },
  readTextSync(p) {
    const key = normalize(p);
    if (!vfs.has(key)) throw new Error(`文件不存在：${key}`);
    return vfs.get(key);
  },
  writeTextSync(p, text) {
    vfs.set(normalize(p), text);
    return true;
  },
  readPathSync(dir) {
    const prefix = normalize(dir) + "/";
    return [...vfs.keys()].filter((key) => key.startsWith(prefix));
  },
};

let logs = [];

globalThis.log = {
  info(message) {
    logs.push(`[INFO] ${message}`);
  },
  warn(message) {
    logs.push(`[WARN] ${message}`);
  },
  error(message) {
    logs.push(`[ERROR] ${message}`);
  },
};
globalThis.genshin = { returnMainUi: async () => {} };
globalThis.settings = { uid: UID, mode: "直接运行" };

class AutoDomainParam {
  constructor() {
    this.DomainName = "";
    this.PartyName = "";
    this.DomainRoundNum = 9999;
    this.SundaySelectedValue = "";
    this.AutoArtifactSalvage = false;
    this.MaxArtifactStar = "4";
    this.CombatStrategyPath = "";
    this.SpecifyResinUse = false;
    this.OriginalResin20UseCount = 0;
  }
  SetCombatStrategyPath(name) {
    this.CombatStrategyName = name;
    return `${name}.txt`;
  }
}

class AutoLeyLineOutcropParam {
  constructor() {
    this.Country = "";
    this.LeyLineOutcropType = "";
    this.Team = "";
    this.FriendshipTeam = "";
    this.IsResinExhaustionMode = false;
    this.Count = 0;
    this.OpenModeCountMin = false;
    this.UseFragileResin = false;
    this.UseTransientResin = false;
    this.FightConfig = { StrategyName: "" };
  }
}

class AutoStygianOnslaughtParam {
  constructor() {
    this.BossNum = 1;
    this.FightTeamName = "";
    this.AutoArtifactSalvage = false;
    this.SpecifyResinUse = false;
    this.CombatScriptBagPath = "";
  }
  SetCombatStrategyPath(name) {
    this.CombatStrategyPath = name;
  }
}

globalThis.AutoDomainParam = AutoDomainParam;
globalThis.AutoLeyLineOutcropParam = AutoLeyLineOutcropParam;
globalThis.AutoStygianOnslaughtParam = AutoStygianOnslaughtParam;

let currentRun = null;

function deductTask() {
  const run = currentRun;
  const cost = run.deductions[Math.min(run.taskIndex, run.deductions.length - 1)];
  run.taskIndex++;
  run.resin.original = Math.max(0, run.resin.original - cost);
}

globalThis.dispatcher = {
  async runAutoDomainTask() {
    deductTask();
  },
  async runAutoLeyLineOutcropTask() {
    deductTask();
  },
  async runAutoStygianOnslaughtTask() {
    deductTask();
  },
};

// =====  项目模块  =====

const { loadSnapshot, savePlayed } = await import(pathToFileURL(path.join(ROOT, "src/config.js")).href);
const { resolveDay } = await import(pathToFileURL(path.join(ROOT, "src/gameclock.js")).href);
const { runDay } = await import(pathToFileURL(path.join(ROOT, "src/stages.js")).href);
const { render, isFailed } = await import(pathToFileURL(path.join(ROOT, "src/report.js")).href);

// =====  通路  =====

function mountFixture(name) {
  const dir = path.join(FIXTURES, name);
  vfs = new Map();
  vfs.set("assets/options.json", fs.readFileSync(path.join(ROOT, "assets/options.json"), "utf8"));
  for (const file of fs.readdirSync(dir)) {
    const target = file === "_global.json" ? "config/_global.json" : `config/${file}`;
    vfs.set(target, fs.readFileSync(path.join(dir, file), "utf8"));
  }
}

async function fakeReadResin(original, condensed, transient, fragile) {
  const s = currentRun.resin;
  return {
    original: original ? s.original : null,
    condensed: condensed ? s.condensed : null,
    transient: transient ? s.transient : null,
    fragile: fragile ? s.fragile : null,
    stats: {
      success: true,
      reason: "",
      unknown: [],
      uid: UID,
      openSecret: "done",
      clickPlus: "done",
      dialogClosed: "done",
      transientDays: transient ? s.transientDays : null,
      elapsedMs: 0,
    },
    message: "mock",
  };
}

async function runCase({ fixture, now, before, deductions, guide }) {
  mountFixture(fixture);
  logs = [];
  currentRun = {
    resin: { original: before, condensed: 0, transient: 1, fragile: 32, transientDays: 12 },
    deductions,
    taskIndex: 0,
  };

  const ctx = {
    startedAt: Date.now(),
    snapshot: loadSnapshot(),
    version: "",
    today: null,
    dayType: "",
    baseDayType: "",
    allOpen: false,
    rounds: 0,
    bosses: [],
    doubles: { done: 0, total: 0 },
    resin: { before: null, after: null, full: null },
    runs: [],
    failed: [],
    aborted: "",
  };

  const first = await fakeReadResin(true, true, true, true);
  ctx.resin.before = first.original;
  ctx.resin.full = first;
  if (first.original !== null && first.original < 20 && first.condensed === 0) return finish(ctx);

  Object.assign(ctx, resolveDay(ctx.snapshot, new Date(now)));
  ctx.doubles.total = ctx.rounds;
  if (guide) {
    ctx.baseDayType = ctx.dayType;
    ctx.dayType = "guide";
  }
  await runDay(ctx, fakeReadResin);
  return finish(ctx);
}

async function finish(ctx) {
  await genshin.returnMainUi();
  if (ctx.runs.length > 0) {
    const pack = await fakeReadResin(true, true, true, true);
    ctx.resin.full = pack;
    ctx.resin.after = pack.original;
    if (!pack.stats.success) ctx.failed.push({ label: "树脂读取", error: pack.stats.reason });
  }
  savePlayed(ctx.snapshot.state.played);
  return { text: render(ctx), channel: isFailed(ctx) ? "error" : "send", logs };
}

// =====  夹具用例  =====

const CASES = [
  {
    name: "日常 · 消耗不足",
    fixture: "normal-short",
    now: "2026-12-15T12:00:00",
    before: 119,
    deductions: [100],
    channel: "error",
    expected: [
      "自动战斗计划（ACP） · 有失败",
      "游戏版本：7.2 | 日常（周二）",
      "旅行者：100000001",
      "原粹：119 → 19/200 · 浓缩 0/5",
      "须臾 1（余 12 天） · 脆弱 32",
      "日常：山风的荆冕",
      "注意：今日体力消耗不足120树脂，请检查每日委托是否完成！！！",
    ].join("\n"),
  },
  {
    name: "盛材移涌 · 双倍次数",
    fixture: "double-material",
    now: "2026-12-10T12:00:00",
    before: 200,
    deductions: [60, 121],
    channel: "send",
    expected: [
      "自动战斗计划（ACP）",
      "游戏版本：7.2 | 盛材移涌（周四）：双倍 3/3",
      "旅行者：100000001",
      "原粹：200 → 19/200 · 浓缩 0/5",
      "须臾 1（余 12 天） · 脆弱 32",
      "盛材移涌：太山府 ×3",
      "日常：蒙德 / 藏金之花",
    ].join("\n"),
  },
  {
    name: "幽境危战 · 备选副本",
    fixture: "stygian",
    now: "2026-11-16T12:00:00",
    before: 200,
    deductions: [100, 81],
    channel: "send",
    expected: [
      "自动战斗计划（ACP）",
      "游戏版本：7.2 | 幽境危战（周一）",
      "旅行者：100000001",
      "原粹：200 → 19/200 · 浓缩 0/5",
      "须臾 1（余 12 天） · 脆弱 32",
      "幽境危战：第 2 场 · 铁甲熔火帝皇",
      "备选副本：铭记之谷",
    ].join("\n"),
  },
  {
    name: "培养指南 · 备选提示",
    fixture: "guide-fallback",
    now: "2026-11-25T12:00:00",
    before: 200,
    deductions: [179, 20],
    guide: true,
    channel: "send",
    expected: [
      "自动战斗计划（ACP）",
      "游戏版本：7.2 | 培养指南（周三）",
      "旅行者：100000001",
      "原粹：200 → 1/200 · 浓缩 0/5",
      "须臾 1（余 12 天） · 脆弱 32",
      "培养指南：按提升指南",
      "备选副本：山风的荆冕（来自培养指南：请检查提升指南需求是否已满足）",
    ].join("\n"),
  },
];

let failed = 0;
for (const item of CASES) {
  console.log(`------${item.name}------`);
  let result = null;
  try {
    result = await runCase(item);
    for (const line of result.logs) console.log(line);
    console.log(`[通知] 通道：${result.channel}`);
    console.log(result.text);
    assert.equal(result.text, item.expected);
    assert.equal(result.channel, item.channel);
    console.log(`\n[result] PASS，${item.name}\n`);
  } catch (e) {
    if (!result) {
      for (const line of logs) console.log(line);
    }
    failed++;
    console.log(`\n[result] FAIL，${item.name}\n${e.message}\n`);
  }
}

console.log(`\n${CASES.length - failed}/${CASES.length} 通过`);
if (failed > 0) process.exitCode = 1;
