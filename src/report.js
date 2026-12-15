/**
 * report.js — 生成通知文本：按 ctx 拼接各段，缺失字段跳过。
 * 入口：render()。
 */

/** dayType → 完整活动名 */
export const DAY_CN = {
  leyline: "地脉移涌",
  material: "盛材移涌",
  artifact: "祝圣移涌",
  stygian: "幽境危战",
  normal: "日常",
  guide: "培养指南",
};

/** 双倍日型：仅这三日输出「双倍」次数 */
const DOUBLE_DAYS = ["leyline", "material", "artifact"];

/** today.index 0 周日 … 6 周六 */
const WEEK_CN = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

/** 仅原粹、浓缩存在固定上限；须臾上限随持有天数变化，脆弱无上限，均不输出分母 */
const RESIN_CAP = { original: 200, condensed: 5 };

/** 原粹 20 为一轮；每日最低消耗 6 轮（120 树脂） */
const RESIN_PER_ROUND = 20;
const DAILY_ROUNDS_MIN = 6;

/**
 * 生成通知文本。
 * @param {object} ctx 运行上下文，读 snapshot / version / dayType / today / rounds / doubles / resin / runs / failed / aborted
 * @returns {string} 通知正文
 */
export function render(ctx) {
  if (ctx.aborted) return `已中止：${ctx.aborted}`;

  const full = ctx.resin.full;
  const lines = [head(ctx), versionLine(ctx), identity(ctx), beforeLine(ctx, full)];
  if (full) lines.push(afterLine(full));
  for (const run of ctx.runs) lines.push(runLine(run));
  const short = shortLine(ctx);
  if (short) lines.push(short);
  for (const fail of ctx.failed) lines.push(`✗ ${fail.label}：${fail.error}`);
  return lines.filter(Boolean).join("\n");
}

/**
 * 失败判定：存在任务失败、中止或当日消耗不足时返回 true，通知走 error；否则走 send。
 * @param {object} ctx 运行上下文，读 failed / aborted / resin
 * @returns {boolean} 存在失败、中止或消耗不足时为 true
 */
export function isFailed(ctx) {
  return ctx.failed.length > 0 || !!ctx.aborted || shortLine(ctx) !== "";
}

// =====  行  =====

/** 首行：脚本名；存在失败时追加「· 有失败」 */
function head(ctx) {
  return `自动战斗计划（ACP）${isFailed(ctx) ? " · 有失败" : ""}`;
}

/** 身份行：昵称：uid；昵称缺失时仅输出 uid */
function identity(ctx) {
  const name = ctx.snapshot.account.name;
  return name ? `${name}：${ctx.snapshot.uid}` : ctx.snapshot.uid;
}

/** 第二行：版本与日型以「 | 」连接；日型未判定时仅输出版本 */
function versionLine(ctx) {
  const ver = `游戏版本：${ctx.version || "?"}`;
  const day = dayLine(ctx);
  return day ? `${ver} | ${day}` : ver;
}

/** 日型行：双倍日型追加「双倍 done/total」；培养指南承接盛材日同样追加；日型未判定时返回空串 */
function dayLine(ctx) {
  if (!ctx.today) return "";
  const name = ctx.baseDayType === "material" ? `${DAY_CN.guide}（${DAY_CN.material}）` : DAY_CN[ctx.dayType];
  const day = `${name}（${WEEK_CN[ctx.today.index]}）`;
  return DOUBLE_DAYS.includes(ctx.dayType) || ctx.baseDayType === "material" ? `${day}：双倍 ${num(ctx.doubles.done)}/${num(ctx.doubles.total)}` : day;
}

/** 原粹行：起始→结束/200 · 浓缩 x/5；终点读数缺失时仅输出起始→结束 */
function beforeLine(ctx, full) {
  const base = `原粹：${num(ctx.resin.before)} → ${num(ctx.resin.after)}`;
  return full ? `${base}/200 · 浓缩 ${count("condensed", full.condensed)}` : base;
}

/** 须臾与脆弱行；须臾数量未读到时省略天数括号 */
function afterLine(full) {
  const days = full.transient !== null && full.stats.transientDays !== null
    ? `（余 ${full.stats.transientDays} 天）`
    : "";
  return `须臾 ${count("transient", full.transient)}${days} · 脆弱 ${count("fragile", full.fragile)}`;
}

/** 当日消耗不足 6 轮（120 原粹）时返回提示；按原粹差 /20 四舍五入计次，任一读数缺失时不判定 */
function shortLine(ctx) {
  const { before, after } = ctx.resin;
  if (before === null || after === null) return "";
  const rounds = Math.round((before - after) / RESIN_PER_ROUND);
  return rounds < DAILY_ROUNDS_MIN
    ? `今日体力消耗不足${DAILY_ROUNDS_MIN * RESIN_PER_ROUND}树脂，请检查每日委托是否完成`
    : "";
}

/** 目标行：阶段：目标；双倍段追加次数，日常 / 幽境 / 备选耗尽模式不输出次数 */
function runLine(run) {
  return `${run.tag}：${run.label}${run.rounds > 0 ? ` ×${run.rounds}` : ""}`;
}

function num(value) {
  return value === null || value === undefined ? "?" : String(value);
}

/** 有上限输出「12/200」，无上限输出数值，缺失时输出「未知」 */
function count(kind, value) {
  if (value === null || value === undefined) return "未知";
  const cap = RESIN_CAP[kind];
  return cap ? `${value}/${cap}` : String(value);
}
