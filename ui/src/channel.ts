/**
 * channel.ts — 与脚本侧的通道：发 `{ url, data }`，收 `{ url: "<url>:reply", data }`。
 * 对外：request 发一条请求并等回包，registerReceiver 把遮罩窗口的 onMessage 接进来。
 */

import type {
  AccountConfig,
  AccountMeta,
  CardSources,
  DatabaseConfig,
  GlobalConfig,
  RotationItem
} from "./config";

/** 所有回包的共同形状 */
export interface Reply {
  ok: boolean;
  msg?: string;
}

/** 版本状态：在期内 / 未开始或未填日期 / 已结束 */
export type VersionState = "active" | "idle" | "expired";

/** 首屏回包：全局配置、账号表、主题、下拉候选、卡片候选与页头信息 */
export interface InitReply extends Reply {
  data: {
    global: GlobalConfig;
    /** 左栏账号列表：只给 UID 与昵称，配置按需单独取 */
    accounts: AccountMeta[];
    /** 脚本侧已归一的主题，界面直接用它 */
    theme: "light" | "dark";
    /** `sources` 是给字段框用的库，键即 `sourceOptions` 读取的名字 */
    sources: Record<string, Array<string | { value: string; label: string }>>;
    /** 个人页卡片的候选：两张清单 + 材料本分组，脚本侧从 `assets/options.json` 取 */
    cardSources: CardSources;
  };
  meta: {
    today: { date: string; weekday: string };
    /** 版本状态由脚本侧统一判定：`active` 当前版本，`states` 各版本状态 */
    version: { active: string; states: Record<string, VersionState> };
  };
}

/** 账号回包：`cfg` 是整份账号配置，`played` 是 `.state.json` 的本轮已打（只读）；`null` 表示还没运行过 */
export interface AccountReply extends Reply {
  cfg?: AccountConfig;
  played?: RotationItem[] | null;
}

/** 新建账号回包：带落盘后的账号 */
export interface CreateAccountReply extends Reply {
  account?: AccountMeta;
}

/** 数据库回包：两张清单 + 秘境库 */
export interface DatabaseReply extends Reply {
  database?: DatabaseConfig;
}

/** 回包等待者：按 url 先进先出配对；不重试、不超时 */
const waiters = new Map<string, Array<(res: unknown) => void>>();

function post(url: string, data: unknown): boolean {
  const wv = (window as unknown as { chrome?: { webview?: { postMessage(s: string): void } } }).chrome?.webview;
  const payload = JSON.stringify({ url, data });
  if (wv?.postMessage) {
    wv.postMessage(payload);
    return true;
  }
  return false;
}

/**
 * 发一条请求并等回包
 * @param url 请求地址，回包按 `<url>:reply` 配对
 * @param data 请求数据
 * @returns 回包对象；没有通信通道时 reject
 */
export function request<T extends Reply = Reply>(url: string, data: unknown = {}): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    // 先登记再发：回包可能在 send 里同步回来，发完再登记就永远等不到
    const queue = waiters.get(url) ?? [];
    waiters.set(url, queue);
    queue.push(resolve as (res: unknown) => void);
    if (!post(url, data)) {
      queue.pop();
      if (!queue.length) waiters.delete(url);
      reject(new Error("没有可用的通信通道（不在 BGI 面板里）"));
    }
  });
}

function onMessage(raw: unknown): void {
  let msg = raw;
  if (typeof msg === "string") {
    try {
      msg = JSON.parse(msg);
    } catch {
      return;
    }
  }
  const box = msg as { url?: string; data?: unknown };
  if (!box?.url) return;
  const key = box.url.replace(/:reply$/, "");
  const queue = waiters.get(key);
  // 不认识的 url 直接丢弃
  if (!queue?.length) return;
  const hit = queue.shift()!;
  if (!queue.length) waiters.delete(key);
  hit(box.data);
}

/** 把遮罩窗口的 onMessage 接到本模块；BGI 注入 window.htmlMask 后即可收消息 */
export function registerReceiver(): void {
  const mask = (window as unknown as { htmlMask: { onMessage?: (m: unknown) => void } }).htmlMask;
  mask.onMessage = onMessage;
}
