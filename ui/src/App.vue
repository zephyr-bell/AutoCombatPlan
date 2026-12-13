<script setup lang="ts">
/**
 * App — 面板外壳：页签、主题、状态栏、保存按钮与切页；页面各自读存并登记脏标记与保存。
 * 对外：main.ts 挂这个组件；页面从 SHELL_KEY 取外壳状态与动作。
 */

import { computed, provide, reactive, ref, watch } from "vue";
import GlobalPage from "./pages/global.vue";
import AccountPage from "./pages/account.vue";
import DatabasePage from "./pages/database.vue";
import { request } from "./channel";
import { SHELL_KEY, type PageHooks, type PageId, type ShellState, type StatusKind } from "./shell";

// =====  外壳的字  =====
/** 外壳的全部文案：页签、品牌、按钮、状态栏与悬停提示；改字只改这一块 */
const SHELL = {
  brand: "ACP",
  brandNote: "配置面板",
  tabs: [
    { id: "global" as PageId, label: "全局配置" },
    { id: "account" as PageId, label: "个人配置" },
    { id: "database" as PageId, label: "数据库" }
  ],
  buttons: { save: "保存", refresh: "刷新", close: "关闭" },
  status: {
    dirty: "有未保存的改动",
    saving: "保存中…",
    saved: "已保存",
    saveFailed: "保存失败"
  },
  hint: {
    tab: (label: string): string => `切到${label}`,
    theme: (dark: boolean): string => (dark ? "当前深色，点击切浅色" : "当前浅色，点击切深色"),
    themeAria: (dark: boolean): string => (dark ? "切换到浅色" : "切换到深色"),
    refresh: "重载面板页面，未保存的改动会丢（构建后点它就能用新面板）"
  }
};

// =====  外壳状态  =====
const page = ref<PageId>("global");
const theme = ref<"light" | "dark">("light");
const status = ref<{ text: string; kind: StatusKind }>({ text: "", kind: "" });
/** 各页登记的脏标记与保存；reactive：登记后保存按钮要跟着亮 */
const hooks = reactive<Partial<Record<PageId, PageHooks>>>({});
/** 刷新用的键：换一次就让三页重新挂载、各自重读配置 */
const reloadKey = ref(0);

function setStatus(text: string, kind: StatusKind = ""): void {
  status.value = { text, kind };
}

/** 页脚跟着改动走：有改动提示「有未保存的改动」，改回原样就撤掉这一句 */
function showDirty(isDirty: boolean): void {
  if (isDirty) setStatus(SHELL.status.dirty, "warn");
  else if (status.value.text === SHELL.status.dirty) setStatus("");
  // 上一次保存的报错说的是旧数据，改回原样后一并撤掉
  else if (status.value.kind === "err") setStatus("");
}

/** 全局页启动时把盘上的主题交上来；之后只由 toggleTheme 改 */
function applyTheme(next: "light" | "dark"): void {
  theme.value = next;
  document.documentElement.dataset.theme = next;
}

/** 只改观感；主题随全局页的一次保存落盘，脏标记由全局页算 */
function toggleTheme(): void {
  applyTheme(theme.value === "dark" ? "light" : "dark");
}

function hold(id: PageId, pageHooks: PageHooks): void {
  hooks[id] = pageHooks;
}

// =====  页签  =====
function switchPage(next: PageId): void {
  page.value = next;
}

// =====  保存与外壳  =====
/** 当前页有没有未保存的改动：只驱动页脚那句提示，按钮不置灰 */
const canSave = computed(() => hooks[page.value]?.isDirty() ?? false);

watch(canSave, showDirty, { flush: "sync" });

/** 只提交当前页：页面自己保存，外壳只负责按钮与状态栏 */
async function save(): Promise<void> {
  const pageHooks = hooks[page.value];
  if (!pageHooks) return;
  setStatus(SHELL.status.saving, "");
  try {
    setStatus((await pageHooks.save()) || SHELL.status.saved, "ok");
  } catch (e) {
    setStatus((e as Error).message || SHELL.status.saveFailed, "err");
  }
}

/** Stage 从这里取页签、主题、状态与保存动作；页面只管自己的左栏与正文 */
const shell: ShellState = {
  get page() {
    return page.value;
  },
  get theme() {
    return theme.value;
  },
  get status() {
    return status.value;
  },
  get canSave() {
    return canSave.value;
  },
  text: SHELL,
  setPage: switchPage,
  toggleTheme,
  applyTheme,
  setStatus,
  reload,
  close,
  save: () => {
    void save();
  },
  hold
};

provide(SHELL_KEY, shell);

// =====  刷新与关窗  =====
/**
 * 刷新：整页重载，读取刚构建出来的 `assets/config.html`。
 * 页面是从文件路径加载的，`reload()` 会重新导航到同一个文件；若宿主是塞字符串而不是导航
 * （此时 href 是 about:blank），重载只会刷成白页，那就换一次挂载键，让三页自己重读配置。
 */
function reload(): void {
  if (location.href.startsWith("about:")) {
    reloadKey.value += 1;
    return;
  }
  location.reload();
}

async function close(): Promise<void> {
  try {
    await request("/panel/close");
  } catch {
    /* 窗口都没了，不必再说 */
  }
}
</script>

<template>
  <KeepAlive :key="reloadKey">
    <GlobalPage v-if="page === 'global'" />
    <AccountPage v-else-if="page === 'account'" />
    <DatabasePage v-else />
  </KeepAlive>
</template>
