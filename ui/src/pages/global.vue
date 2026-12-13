<script setup lang="ts">
/**
 * 全局配置页 — 左栏版本列表 + 右栏一个版本的活动日期表；读盘、脏标记与保存都在这页。
 * 对外：App 挂载；数据从 /panel/init 自己取，保存走 /panel/save。
 */

import { computed, inject, onMounted, ref, shallowRef, triggerRef } from "vue";
import Stage from "../ui/Stage.vue";
import SectionHead from "../ui/SectionHead.vue";
import TaskRow from "../ui/TaskRow.vue";
import Row from "../ui/Row.vue";
import Cell from "../ui/Cell.vue";
import Dialog from "../ui/Dialog.vue";
import { request, type InitReply } from "../channel";
import { SHELL_KEY } from "../shell";
import type {
  DoubleId,
  DoubleSlot,
  GlobalConfig,
  OpenPeriod,
  Period,
  RowValue,
  Version
} from "../config";

/** 一个版本的标准长度（天）：7.2 → 7.3 都是 42 天 */
const VERSION_DAYS = 42;

// =====  这一页的字与宽度  =====
/** 全局页的全部文案与文字块宽度；改字只改这一块 */
const TEXT = {
  side: { title: "版本", empty: "还没有版本", add: "＋ 新建版本" },
  loading: "正在读取配置…",
  loadFailed: "面板启动失败：",
  created: (key: string): string => `已新建 ${key}，保存后生效`,
  /** 标题与徽章的字号；徽章比标题低 badgeDrop */
  title: { size: 25, badgeDrop: 10 },
  badge: {
    none: "未填日期",
    inPeriod: "在期内 · 至 {day}",
    ended: "已结束 · 至 {day}",
    upcoming: "未开始 · {day} 起"
  },
  dateCard: {
    label: "版本日期",
    labelWidth: 78,
    width: 150,
    dash: "至",
    hint: "按起始日自动配置",
    hintHl: "幽境危战、限时全开、移涌期表",
    action: "自动配置"
  },
  sections: { tasks: "活动日期表", bosses: "幽境 BOSS" },
  rows: {
    leyline: { name: "地脉移涌", note: "地脉花" },
    weapon: { name: "盛材移涌", note: "武器 / 天赋" },
    artifact: { name: "祝圣移涌", note: "圣遗物" },
    stygian: { name: "幽境危战", note: "圣遗物" },
    openFirst: { name: "限时全开", note: "首期" },
    openSecond: { name: "限时全开", note: "二期" }
  },
  /** 任务行里的固定字：ui/ 下的件不写死字，由页面传 */
  taskRow: {
    dash: "至",
    times: "×",
    unit: "次",
    daily: "禁用日期判定，每日执行",
    dailyTitle: "三行移涌与幽境只能勾一项；勾上后不看日期，天天按这一项执行"
  },
  /** 保存前的活动日期校验：勾着的两行日期交叉就拦下 */
  overlap: (a: string, b: string, from: string, to: string): string =>
    `活动日期交叉：${a} 与 ${b} 在 ${from} ~ ${to} 重叠，改开日期再保存`,
  boss: {
    labels: ["第 1 个 BOSS 名称", "第 2 个 BOSS 名称", "第 3 个 BOSS 名称"],
    maxLength: 10
  },
  dialog: {
    title: "新建版本",
    keyLabel: "版本编号",
    keyPlaceholder: "7.3",
    keyWidth: 200,
    keyMaxLength: 12,
    dateLabel: "版本日期",
    dateWidth: 136,
    dash: "至",
    labelWidth: 62,
    cancel: "取消",
    submit: "新建",
    hint: {
      fromPrev: (end: string): string => `按上一版结束日 ${end} 接 ${VERSION_DAYS} 天，可改。`,
      fromToday: `还没有上一版，默认从今天起 ${VERSION_DAYS} 天，可改。`
    },
    err: {
      keyEmpty: "请填版本编号",
      keyTaken: (key: string): string => `版本编号 ${key} 已存在`,
      keyShape: "编号用数字，如 7.3",
      dateEmpty: "请填版本日期",
      dateOrder: "结束日不能早于起始日"
    }
  }
};

/** 徽章状态 → 配色档（未填日期灰、在期内绿、未开始 / 已结束橙） */
const BADGE_CLASS = { none: "", inPeriod: "in", ended: "warn", upcoming: "warn" } as const;

// =====  读存与脏标记  =====
const injected = inject(SHELL_KEY);
if (!injected) throw new Error("全局页缺少 SHELL_KEY");
const shell = injected;

const global = shallowRef<GlobalConfig | null>(null);
/** 左栏选中的版本号 */
const sel = ref("");
/** 当前编辑的版本；没有版本时为 null */
const version = shallowRef<Version | null>(null);
const today = ref("");
const loading = ref(true);
const failed = ref("");
/** 载入 / 上次保存时各版本的数据快照（键为版本号）：与它一致就不算改动 */
const versionsSaved = ref<Record<string, string>>({});
/** 载入 / 上次保存时的主题；主题随全局页的一次保存落盘 */
const themeSaved = ref<"light" | "dark">("light");

/** 左栏版本列表的键 */
const keys = computed(() => Object.keys(global.value?.versions ?? {}));

/**
 * 有没有未保存的改动：任一版本的数据或主题跟快照比对。
 * 切版本只是换编辑目标，不算改动（activeVersion 随保存带上当前选中项）。
 * 也不用「一碰就置脏」的标记：页面挂载时也会改一次 activeVersion，标记法会一开面板就显示未保存。
 */
const dirty = computed(() => {
  const versions = global.value?.versions;
  if (!version.value || !versions) return false;
  if (shell.theme !== themeSaved.value) return true;
  const saved = versionsSaved.value;
  return Object.keys(versions).some((key) => JSON.stringify(versions[key]) !== saved[key]);
});

// =====  保存前校验  =====
interface ChosenSpan {
  label: string;
  from: string;
  to: string;
}

function chosenSpans(v: Version): ChosenSpan[] {
  const spans: ChosenSpan[] = [];
  const add = (label: string, enabled: boolean, period?: Period): void => {
    if (!enabled || !period?.from || !period.to) return;
    spans.push({ label, from: period.from, to: period.to });
  };

  add(TEXT.rows.leyline.name, v.doubles.leyline.enabled, v.doubles.leyline.periods[0]);
  // 盛材的武器与天赋是同一行，按一份算，否则它跟自己交叉
  const material = v.doubles.weapon.enabled === true ? v.doubles.weapon : v.doubles.talent;
  add(TEXT.rows.weapon.name, material.enabled, material.periods[0]);
  add(TEXT.rows.artifact.name, v.doubles.artifact.enabled, v.doubles.artifact.periods[0]);
  add(TEXT.rows.stygian.name, v.stygian.enabled, v.stygian.periods[0]);
  add(`${TEXT.rows.openFirst.name}（${TEXT.rows.openFirst.note}）`, v.open.periods[0]?.enabled === true, v.open.periods[0]);
  add(`${TEXT.rows.openSecond.name}（${TEXT.rows.openSecond.note}）`, v.open.periods[1]?.enabled === true, v.open.periods[1]);
  return spans;
}

function overlapProblem(v: Version): string {
  const spans = chosenSpans(v);
  for (let i = 0; i < spans.length; i += 1) {
    for (let j = i + 1; j < spans.length; j += 1) {
      const a = spans[i];
      const b = spans[j];
      // to 是关闭日、不含当天，首尾相接不算交叉
      if (a.from >= b.to || b.from >= a.to) continue;
      return TEXT.overlap(a.label, b.label, shortDay(a.from > b.from ? a.from : b.from), shortDay(a.to < b.to ? a.to : b.to));
    }
  }
  return "";
}

shell.hold("global", {
  isDirty: () => dirty.value,
  save: async (): Promise<string | void> => {
    const v = version.value;
    if (!v || !sel.value) return;
    const clash = overlapProblem(v);
    if (clash) throw new Error(clash);
    const res = await request<{ ok: boolean; msg?: string }>("/panel/save", {
      key: sel.value,
      version: v,
      activeVersion: sel.value,
      theme: shell.theme
    });
    if (!res.ok) throw new Error(res.msg ?? "");
    versionsSaved.value = { ...versionsSaved.value, [sel.value]: JSON.stringify(v) };
    themeSaved.value = shell.theme;
    return res.msg;
  }
});

/** 选中一个版本。左栏点的会顺手把它记成 activeVersion（只改内存，保存时落盘） */
function select(key: string): void {
  const g = global.value;
  if (!g || !g.versions[key]) return;
  sel.value = key;
  version.value = structuredClone(g.versions[key]) as Version;
  g.activeVersion = key;
}

/**
 * 页面改了：内存里的当前版本与 `versions[sel]` 一起换掉，脏标记按快照重算。
 * `versions` 是 shallowRef 的内层，换一项不会自动通知左栏状态球，得手动催一次。
 */
function onVersionChange(next: Version): void {
  const g = global.value;
  if (!g || !sel.value) return;
  version.value = next;
  g.versions[sel.value] = next;
  triggerRef(global);
  // 上一次保存的红字说的是旧数据，改了就不成立；留着会像没改回来
  if (shell.status.kind === "err") shell.setStatus("");
}

async function load(): Promise<void> {
  loading.value = true;
  failed.value = "";
  try {
    const res = await request<InitReply>("/panel/init");
    if (!res.ok) {
      failed.value = res.msg ?? "";
      return;
    }
    global.value = res.data.global;
    versionsSaved.value = Object.fromEntries(
      Object.entries(res.data.global.versions).map(([key, v]) => [key, JSON.stringify(v)])
    );
    today.value = res.meta.today.date;
    themeSaved.value = res.data.theme;
    // 主题存在 _global.json 里，由本页读出来交给外壳；切页后再进本页不会重读，未保存的切换不会被打回
    shell.applyTheme(res.data.theme);
    const first = res.data.global.activeVersion || Object.keys(res.data.global.versions)[0] || "";
    if (first) select(first);
  } catch (e) {
    failed.value = (e as Error).message;
  } finally {
    loading.value = false;
  }
}

// =====  左栏  =====
/** 今日落在期内=启用，过了结束日=过期，其余（未开始 / 没填日期）=未启用 */
function stateOf(key: string): "active" | "idle" | "expired" {
  const v = global.value?.versions[key];
  if (!v) return "idle";
  const spans = v.periods ?? [];
  if (spans.some((p) => p.from && p.to && today.value >= p.from && today.value <= p.to)) return "active";
  const end = lastEnd(spans);
  return end && today.value > end ? "expired" : "idle";
}

/** 上一版结束日：所有版本里最晚的结束日 */
const prevEnd = computed(() => {
  let max = "";
  for (const key of keys.value) {
    const end = lastEnd(global.value?.versions[key]?.periods ?? []);
    if (end > max) max = end;
  }
  return max;
});

/** 空白版本：形状必须与 Version 一致，四类双倍、幽境、全开两段都先占好位 */
function blankVersion(from: string, to: string): Version {
  const slot = (): DoubleSlot => ({ enabled: false, daily: false, rounds: 3, periods: [] });
  return {
    periods: [{ from, to }],
    doubles: { leyline: slot(), weapon: slot(), talent: slot(), artifact: slot() },
    stygian: {
      enabled: false,
      daily: false,
      periods: [],
      bosses: { first: "", second: "", third: "" }
    },
    open: {
      periods: [
        { from: "", to: "", enabled: false },
        { from: "", to: "", enabled: false }
      ]
    }
  };
}

/** 新建：空白版本先按起始日自动配置一次，写进内存并切过去，点保存才落盘 */
function createVersion(payload: { key: string; from: string; to: string }): void {
  const g = global.value;
  if (!g) return;
  g.versions[payload.key] = autoConfig(blankVersion(payload.from, payload.to));
  triggerRef(global);
  select(payload.key);
  shell.setStatus(TEXT.created(payload.key), "warn");
}

// =====  标题  =====
/** 标题与徽章并排；徽章的四种状态按今日与日期段算 */
function badgeFor(periods: Period[], day: string): { cls: string; text: string } {
  const spans = periods.filter((p) => p.from && p.to);
  if (!spans.length) return { cls: BADGE_CLASS.none, text: TEXT.badge.none };
  const last = lastEnd(spans);
  const day_ = shortDay(last);
  if (spans.some((p) => day >= p.from && day <= p.to)) {
    return { cls: BADGE_CLASS.inPeriod, text: TEXT.badge.inPeriod.replace("{day}", day_) };
  }
  if (day > last) return { cls: BADGE_CLASS.ended, text: TEXT.badge.ended.replace("{day}", day_) };
  return { cls: BADGE_CLASS.upcoming, text: TEXT.badge.upcoming.replace("{day}", shortDay(firstStart(spans))) };
}

const title = computed(() => `\u202F\u202F${sel.value}\u202F`);
const badge = computed(() => badgeFor(version.value?.periods ?? [], today.value));

// =====  日期卡  =====
const periodFrom = computed(() => version.value?.periods[0]?.from ?? "");
const periodTo = computed(() => version.value?.periods[0]?.to ?? "");

/** 日期卡只改第一段，后面的段原样丢掉（版本日期只有一段） */
function setPeriod(patch: { from?: string; to?: string }): void {
  const v = version.value;
  if (!v) return;
  onVersionChange({ ...v, periods: [{ from: patch.from ?? periodFrom.value, to: patch.to ?? periodTo.value }] });
}

// =====  活动日期  =====
/** 第一段日期取出来平铺；多段只显示第一段。幽境那份没有次数，取默认 3 */
function rowOf(slot: Pick<DoubleSlot, "periods" | "enabled" | "daily"> & { rounds?: number }): RowValue {
  return {
    from: slot.periods[0]?.from ?? "",
    to: slot.periods[0]?.to ?? "",
    enabled: slot.enabled === true,
    daily: slot.daily === true,
    rounds: typeof slot.rounds === "number" ? slot.rounds : 3
  };
}

/** 改第一段日期时保留后面的段；只改开关 / 次数时日期原样不动 */
function mergePeriods(patch: Partial<RowValue>, periods: Period[]): Period[] {
  if (patch.from === undefined && patch.to === undefined) return periods;
  return [
    { from: patch.from ?? periods[0]?.from ?? "", to: patch.to ?? periods[0]?.to ?? "" },
    ...periods.slice(1)
  ];
}

function dailyExclusive(next: Version, keep: Array<DoubleId | "stygian">, daily?: boolean): Version {
  // 互斥定在数据上：三行移涌与幽境只勾一项，执行端不再判
  if (daily !== true) return next;
  const doubles = { ...next.doubles };
  for (const id of Object.keys(doubles) as DoubleId[]) {
    if (keep.includes(id) || doubles[id].daily !== true) continue;
    doubles[id] = { ...doubles[id], daily: false };
  }
  const stygian = !keep.includes("stygian") && next.stygian.daily === true
    ? { ...next.stygian, daily: false }
    : next.stygian;
  return { ...next, doubles, stygian };
}

function patchSlot(id: DoubleId, patch: Partial<RowValue>, mirror?: DoubleId): void {
  const v = version.value;
  if (!v) return;
  const slot = v.doubles[id];
  const next: DoubleSlot = {
    ...slot,
    enabled: patch.enabled ?? slot.enabled,
    daily: patch.daily ?? slot.daily,
    rounds: patch.rounds ?? slot.rounds,
    periods: mergePeriods(patch, slot.periods)
  };
  const doubles = { ...v.doubles, [id]: next };
  // 盛材移涌的武器与天赋共用一行：改一份就当两份都改
  if (mirror) doubles[mirror] = { ...next };
  onVersionChange(dailyExclusive({ ...v, doubles }, mirror ? [id, mirror] : [id], patch.daily));
}

function patchStygian(patch: Partial<RowValue>): void {
  const v = version.value;
  if (!v) return;
  const s = v.stygian;
  const stygian = {
    ...s,
    enabled: patch.enabled ?? s.enabled,
    daily: patch.daily ?? s.daily,
    periods: mergePeriods(patch, s.periods)
  };
  onVersionChange(dailyExclusive({ ...v, stygian }, ["stygian"], patch.daily));
}

/** 限时全开的两段：数组项本身就是一段，没有 `periods` 外层 */
function openRow(index: number): RowValue {
  const p: OpenPeriod | undefined = version.value?.open.periods[index];
  return {
    from: p?.from ?? "",
    to: p?.to ?? "",
    enabled: p?.enabled === true,
    daily: false,
    rounds: 3
  };
}

function patchOpen(index: number, patch: Partial<RowValue>): void {
  const v = version.value;
  if (!v) return;
  const periods = [...v.open.periods];
  while (periods.length <= index) periods.push({ from: "", to: "", enabled: false });
  const p = periods[index];
  periods[index] = {
    from: patch.from ?? p.from,
    to: patch.to ?? p.to,
    enabled: patch.enabled ?? p.enabled
  };
  onVersionChange({ ...v, open: { periods } });
}

// =====  幽境 BOSS  =====
function patchBoss(slot: "first" | "second" | "third", value: string | number): void {
  const v = version.value;
  if (!v) return;
  onVersionChange({
    ...v,
    stygian: { ...v.stygian, bosses: { ...v.stygian.bosses, [slot]: String(value) } }
  });
}

// =====  新建版本弹窗  =====
const creating = ref(false);
const draftKey = ref("");
const draftFrom = ref("");
const draftTo = ref("");

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 下个编号：取最大的「主.次」，次位 +1（7.2 → 7.3）；都不像版本号就留空 */
function suggestKey(list: string[]): string {
  let major = -1;
  let minor = -1;
  for (const k of list) {
    const m = /^(\d+)\.(\d+)$/.exec(k.trim());
    if (!m) continue;
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a > major || (a === major && b > minor)) {
      major = a;
      minor = b;
    }
  }
  return major < 0 ? "" : `${major}.${minor + 1}`;
}

/** 校验：返回第一条问题，全通过则空串 */
const dialogProblem = computed(() => {
  const key = draftKey.value.trim();
  if (!key) return TEXT.dialog.err.keyEmpty;
  if (keys.value.includes(key)) return TEXT.dialog.err.keyTaken(key);
  if (!/^\d+(\.\d+)*$/.test(key)) return TEXT.dialog.err.keyShape;
  if (!draftFrom.value || !draftTo.value) return TEXT.dialog.err.dateEmpty;
  if (draftFrom.value > draftTo.value) return TEXT.dialog.err.dateOrder;
  return "";
});

const dialogHint = computed(() =>
  prevEnd.value ? TEXT.dialog.hint.fromPrev(prevEnd.value) : TEXT.dialog.hint.fromToday
);

function openDialog(): void {
  draftKey.value = suggestKey(keys.value);
  draftFrom.value = prevEnd.value || todayIso();
  draftTo.value = addDays(draftFrom.value, VERSION_DAYS) || "";
  creating.value = true;
}

function submitVersion(): void {
  if (dialogProblem.value) return;
  creating.value = false;
  createVersion({ key: draftKey.value.trim(), from: draftFrom.value, to: draftTo.value });
}

onMounted(() => {
  void load();
});

// =====  日期  =====
/**
 * 日期加天数；`YYYY-MM-DD` 按 UTC 算（避开夏令时），不是真实日期时返回空串
 * @param day 起始日期
 * @param days 加多少天，可为负
 * @returns 新日期；起始日非法时是空串
 */
function addDays(day: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day.trim());
  if (!m) return "";
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d0 = Number(m[3]);
  const d = new Date(Date.UTC(y, mo, d0));
  if (d.getUTCFullYear() !== y || d.getUTCMonth() !== mo || d.getUTCDate() !== d0) return "";
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 去掉年份前缀：2026-11-04 → 11-04 */
function shortDay(day: string): string {
  return day.replace(/^\d{4}-/, "");
}

/** 一组日期段的最后结束日；ISO 字符串按字典序即按时间序，空串表示没有 */
function lastEnd(periods: Array<{ to: string }>): string {
  let max = "";
  for (const p of periods) if (p.to > max) max = p.to;
  return max;
}

/** 一组日期段的第一个开始日；空串表示没有 */
function firstStart(periods: Array<{ from: string }>): string {
  let min = "";
  for (const p of periods) if (p.from && (!min || p.from < min)) min = p.from;
  return min;
}

/**
 * 自动配置：按版本起始日重算三块派生日期。
 *   幽境爆发期   [起始+7, 起始+17]
 *   限时全开首期 [起始, 起始+7]、二期 [起始+20, 起始+27]
 *   移涌三类     [起始+33, 起始+40]（三类共用同一段）
 * @param current 当前版本
 * @returns 重算后的版本；起始日为空或不是日期时原样返回
 */
function autoConfig(current: Version): Version {
  const base = addDays(current.periods?.[0]?.from ?? "", 0);
  if (!base) return current;
  const span = (from: number, to: number): Period => ({
    from: addDays(base, from),
    to: addDays(base, to)
  });
  const doubles = { ...current.doubles };
  for (const id of Object.keys(doubles) as DoubleId[]) {
    doubles[id] = { ...doubles[id], periods: [span(33, 40)] };
  }
  const open = current.open?.periods ?? [];
  return {
    ...current,
    stygian: { ...current.stygian, periods: [span(7, 17)] },
    open: {
      periods: [
        { ...span(0, 7), enabled: open[0]?.enabled === true },
        { ...span(20, 27), enabled: open[1]?.enabled === true }
      ]
    },
    doubles
  };
}
</script>

<template>
  <Stage>
    <template #side>
      <div class="side-title">{{ TEXT.side.title }}</div>
      <div class="side-list">
        <button
          v-for="key in keys"
          :key="key"
          class="side-item"
          :class="{ on: key === sel }"
          @click="select(key)"
        >
          <span class="dot" :class="stateOf(key)" />
          {{ key }}
        </button>
        <div v-if="!keys.length && !loading" class="dim pad">{{ TEXT.side.empty }}</div>
      </div>
      <div class="side-foot">
        <button class="ghost side-add" @click="openDialog">{{ TEXT.side.add }}</button>
      </div>
    </template>

    <div v-if="loading" class="dim pad">{{ TEXT.loading }}</div>
    <div v-else-if="failed" class="banner err">{{ TEXT.loadFailed }}{{ failed }}</div>
    <div v-else-if="version" class="page">
      <div class="vhead">
        <b :style="{ fontSize: TEXT.title.size + 'px' }">{{ title }}</b>
        <span class="badge" :class="badge.cls" :style="{ fontSize: TEXT.title.size - TEXT.title.badgeDrop + 'px' }">
          {{ badge.text }}
        </span>
      </div>

      <div class="version-card">
        <span class="vc-label" :style="{ width: TEXT.dateCard.labelWidth + 'px' }">{{ TEXT.dateCard.label }}</span>
        <Cell
          type="date"
          align="center"
          :width="TEXT.dateCard.width"
          :model-value="periodFrom"
          @update:model-value="(v) => setPeriod({ from: String(v) })"
        />
        <span class="dash">{{ TEXT.dateCard.dash }}</span>
        <Cell
          type="date"
          align="center"
          :width="TEXT.dateCard.width"
          :model-value="periodTo"
          @update:model-value="(v) => setPeriod({ to: String(v) })"
        />
        <span class="vc-hint">{{ TEXT.dateCard.hint }}<span class="hl">{{ TEXT.dateCard.hintHl }}</span></span>
        <button type="button" class="vc-auto" :disabled="!periodFrom" @click="onVersionChange(autoConfig(version))">
          {{ TEXT.dateCard.action }}
        </button>
      </div>

      <SectionHead :title="TEXT.sections.tasks" />

      <TaskRow
        :index="1"
        :name="TEXT.rows.leyline.name"
        :note="TEXT.rows.leyline.note"
        :words="TEXT.taskRow"
        :value="rowOf(version.doubles.leyline)"
        @update="(p) => patchSlot('leyline', p)"
      />
      <TaskRow
        :index="2"
        :name="TEXT.rows.weapon.name"
        :note="TEXT.rows.weapon.note"
        :words="TEXT.taskRow"
        :value="rowOf(version.doubles.weapon)"
        @update="(p) => patchSlot('weapon', p, 'talent')"
      />
      <TaskRow
        :index="3"
        :name="TEXT.rows.artifact.name"
        :note="TEXT.rows.artifact.note"
        :words="TEXT.taskRow"
        :value="rowOf(version.doubles.artifact)"
        @update="(p) => patchSlot('artifact', p)"
      />
      <TaskRow
        :index="4"
        :name="TEXT.rows.stygian.name"
        :note="TEXT.rows.stygian.note"
        :words="TEXT.taskRow"
        :show-rounds="false"
        :value="rowOf(version.stygian)"
        @update="patchStygian"
      />
      <TaskRow
        :index="5"
        :name="TEXT.rows.openFirst.name"
        :note="TEXT.rows.openFirst.note"
        :words="TEXT.taskRow"
        :show-rounds="false"
        :show-daily="false"
        :value="openRow(0)"
        @update="(p) => patchOpen(0, p)"
      />
      <TaskRow
        :index="6"
        :name="TEXT.rows.openSecond.name"
        :note="TEXT.rows.openSecond.note"
        :words="TEXT.taskRow"
        :show-rounds="false"
        :show-daily="false"
        :value="openRow(1)"
        @update="(p) => patchOpen(1, p)"
      />

      <SectionHead :title="TEXT.sections.bosses" />

      <Row
        :index="1"
        :label="TEXT.boss.labels[0]"
        :value="version.stygian.bosses.first"
        :max-length="TEXT.boss.maxLength"
        @update="(v) => patchBoss('first', v)"
      />
      <Row
        :index="2"
        :label="TEXT.boss.labels[1]"
        :value="version.stygian.bosses.second"
        :max-length="TEXT.boss.maxLength"
        @update="(v) => patchBoss('second', v)"
      />
      <Row
        :index="3"
        :label="TEXT.boss.labels[2]"
        :value="version.stygian.bosses.third"
        :max-length="TEXT.boss.maxLength"
        @update="(v) => patchBoss('third', v)"
      />
    </div>

    <template #dialogs>
      <Dialog
        v-if="creating"
        :title="TEXT.dialog.title"
        :hint="dialogProblem || dialogHint"
        :err="!!dialogProblem"
        focus-in
        @cancel="creating = false"
      >
        <div class="dlg-row dlg-main">
          <span class="dlg-label" :style="{ width: TEXT.dialog.labelWidth + 'px' }">{{ TEXT.dialog.keyLabel }}</span>
          <Cell
            v-model="draftKey"
            immediate
            :width="TEXT.dialog.keyWidth"
            align="center"
            :max-length="TEXT.dialog.keyMaxLength"
            :placeholder="TEXT.dialog.keyPlaceholder"
          />
        </div>

        <div class="dlg-row">
          <span class="dlg-label" :style="{ width: TEXT.dialog.labelWidth + 'px' }">{{ TEXT.dialog.dateLabel }}</span>
          <Cell v-model="draftFrom" type="date" :width="TEXT.dialog.dateWidth" align="center" />
          <span class="dlg-dash">{{ TEXT.dialog.dash }}</span>
          <Cell v-model="draftTo" type="date" :width="TEXT.dialog.dateWidth" align="center" />
        </div>

        <template #foot>
          <button class="ghost" @click="creating = false">{{ TEXT.dialog.cancel }}</button>
          <button class="primary" :disabled="!!dialogProblem" @click="submitVersion">{{ TEXT.dialog.submit }}</button>
        </template>
      </Dialog>
    </template>
  </Stage>
</template>
