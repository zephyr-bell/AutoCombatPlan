/**
 * main.ts — 面板入口：把遮罩窗口的消息通道装上，再挂 App。
 * 对外：ui/config.html 引用这一个入口。
 */

import { createApp } from "vue";
import App from "./App.vue";
import "./styles.css";
import { registerReceiver } from "./channel";

/** 等 #app 出现：产物内联在 head 里，defer 之前也可能查不到节点，所以再等一次 DOMContentLoaded */
function boot(): void {
  registerReceiver();
  createApp(App).mount("#app");
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}
