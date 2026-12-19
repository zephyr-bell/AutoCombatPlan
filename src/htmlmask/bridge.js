/**
 * bridge.js — 遮罩窗口的最小封装
 *
 * 单元顺序：
 *   常量      遮罩窗口 id 与 html 路径
 *   窗口      showWindow / raiseWindow / windowExists
 *   消息      receive / reply
 *   关闭      closeAll
 *   错误文本  errorText
 */

// =====  常量  =====
// 职责：遮罩窗口 id 与 html 路径
// 返回：纯数据
// 边界：不含窗口状态
const WIN_ID = "acp-config";
const HTML_PATH = "assets/config.html";

// =====  窗口  =====
// 职责：开窗、提层与查窗口，BGI 的 htmlMask 只在这一处出现
// 返回：窗口句柄或布尔值
// 边界：不解析消息内容，不判业务
/**
 * 开窗并关掉点击穿透
 * @//returns/{object} 窗口句柄；创建失败时抛出
 */
export function showWindow() {
  const win = htmlMask.show(HTML_PATH, WIN_ID);
  if (!win) throw new Error("遮罩窗口创建失败（WebView2 运行时可能缺失）");
  // 遮罩默认点击穿透，不关掉面板点不动
  htmlMask.setClickThrough(win, false);
  return win;
}

/**
 * 提层：BGI 的遮罩窗口和面板都是 Topmost，谁最后激活谁在上。
 * 先开穿透再关掉，切回可交互时窗口会重新获得焦点，层级也就跟到最前。
 * @//param/{object} win 窗口句柄
 * @//returns/{void}
 */
export function raiseWindow(win) {
  try {
    htmlMask.setClickThrough(win, true);
    htmlMask.setClickThrough(win, false);
  } catch (e) {
    log.warn(`提升窗口层级失败：${errorText(e)}`);
  }
}

/**
 * 窗口还在不在
 * @//param/{object} win 窗口句柄
 * @//returns/{boolean} 还在为 true；读接口抛错按已关闭处理
 */
export function windowExists(win) {
  try {
    return htmlMask.exists(win);
  } catch (e) {
    return false;
  }
}

// =====  消息  =====
// 职责：收一条消息、按 `<url>:reply` 回包
// 返回：消息原文或 null；回包无返回
// 边界：不解析消息内容，不判业务
/**
 * 收一条消息（带超时）
 * @//param/{object} win 窗口句柄
 * @//param/{number} timeoutMs 等待毫秒数
 * @//returns/{Promise<string|null>} 消息原文；超时为 null，窗口关闭时抛错
 */
export async function receive(win, timeoutMs) {
  return await htmlMask.receive(win, timeoutMs);
}

/**
 * 按 `<url>:reply` 回包
 * @//param/{object} win 窗口句柄
 * @//param/{string} url 请求地址
 * @//param/{unknown} payload 回包对象
 * @//returns/{void}
 */
export function reply(win, url, payload) {
  try {
    htmlMask.send(win, `${url}:reply`, JSON.stringify(payload));
  } catch (e) {
    // 窗口已关闭时回包失败属正常
    if (windowExists(win)) log.warn(`回包失败：${errorText(e)}`);
  }
}

// =====  关闭  =====
// 职责：收掉所有遮罩
// 返回：无
// 边界：关闭失败只记日志
export function closeAll() {
  try {
    htmlMask.closeAll();
  } catch (e) {
    log.warn(`关闭遮罩失败：${errorText(e)}`);
  }
}

// =====  错误文本  =====
// 职责：异常 → 一行文本
// 返回：字符串
// 边界：不打印、不吞异常
function errorText(e) {
  return String((e && e.message) || e || "未知错误");
}
