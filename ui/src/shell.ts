/**
 * shell.ts — 外壳与页面之间的契约：页签、主题、状态栏、保存与页面登记。
 * 对外：SHELL_KEY 注入键，ShellState / PageHooks / ShellText 类型。
 */

import type { InjectionKey } from "vue";

// =====  页签  =====
/** 三个页签的 id；页签名与顺序在外壳的字里（App.vue 的 SHELL） */
export type PageId = "global" | "account" | "database";

/** 状态栏那句话的档位 */
export type StatusKind = "" | "ok" | "warn" | "err";

// =====  契约  =====
/** 页面向外壳登记的脏标记与保存：保存失败抛错，消息由外壳显示 */
export interface PageHooks {
  /** 这页有没有未保存的改动；页脚按它提示「有未保存的改动」 */
  isDirty: () => boolean;
  /** 保存这一页，返回状态栏那句话；不返回就用外壳的「已保存」 */
  save: () => Promise<string | void>;
}

/** 外壳自己的字：Stage 只摆位置，字全从这里取，换页面不用动它 */
export interface ShellText {
  brand: string;
  brandNote: string;
  /** 顶栏页签；数组顺序即显示顺序 */
  tabs: Array<{ id: PageId; label: string }>;
  buttons: { save: string; refresh: string; close: string };
  /** 悬停提示（title / aria-label），参数决定当前是哪一档 */
  hint: {
    tab: (label: string) => string;
    theme: (dark: boolean) => string;
    themeAria: (dark: boolean) => string;
    refresh: string;
  };
}

/** Stage 从 App 取的壳状态与动作 */
export interface ShellState {
  /** 当前页签 */
  page: PageId;
  /** 当前主题 */
  theme: "light" | "dark";
  /** 页脚状态栏 */
  status: { text: string; kind: StatusKind };
  /** 当前页有没有未保存的改动 */
  canSave: boolean;
  /** 外壳的文案 */
  text: ShellText;
  setPage: (page: PageId) => void;
  toggleTheme: () => void;
  /** 全局页启动时把盘上的主题交上来；之后只由 toggleTheme 改 */
  applyTheme: (theme: "light" | "dark") => void;
  setStatus: (text: string, kind?: StatusKind) => void;
  reload: () => void;
  close: () => void;
  save: () => void;
  /** 页面挂载时登记自己的脏标记与保存 */
  hold: (page: PageId, hooks: PageHooks) => void;
}

export const SHELL_KEY: InjectionKey<ShellState> = Symbol("acp-shell");
