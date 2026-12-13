<script setup lang="ts">
/**
 * Stage — 面板外壳的 DOM：画布缩放、左栏、顶栏、正文、页脚与弹窗位。
 * 对外：页面把它当根组件，用 #side / 默认槽 / #dialogs 填内容；字与动作从 SHELL_KEY 取。
 */

import { computed, inject, onMounted, onUnmounted, ref } from "vue";
import { SHELL_KEY } from "../shell";

const shell = inject(SHELL_KEY);
if (!shell) throw new Error("Stage 缺少 SHELL_KEY");

// =====  画布  =====
/** 画布尺寸与缩放只在这一处改；styles.css 只管它怎么居中 */
const STAGE = { w: 1200, h: 800 };
/** 面板占窗口的比例：0.95 = 四周各留 2.5% */
const WINDOW_FIT = 0.95;

const viewport = ref({
  w: document.documentElement.clientWidth,
  h: document.documentElement.clientHeight
});

/** 内接（contain）：宽高两边都别超窗口，再乘 WINDOW_FIT */
const zoom = computed(() => {
  const { w, h } = viewport.value;
  return Math.min(w / STAGE.w, h / STAGE.h) * WINDOW_FIT;
});

const shellStyle = computed(() => ({
  width: `${STAGE.w}px`,
  height: `${STAGE.h}px`,
  zoom: String(zoom.value)
}));

let viewportObserver: ResizeObserver | null = null;

onMounted(() => {
  // ResizeObserver 比 resize 事件可靠：WebView2 首次显示、DPI 变化、窗口带动画缩放都会报
  viewportObserver = new ResizeObserver(() => {
    const el = document.documentElement;
    viewport.value = { w: el.clientWidth, h: el.clientHeight };
  });
  viewportObserver.observe(document.documentElement);
});

onUnmounted(() => viewportObserver?.disconnect());
</script>

<template>
  <div class="stage">
    <div class="shell" :style="shellStyle">
      <div class="body">
        <aside class="side">
          <div class="brand">
            <h1>{{ shell.text.brand }}</h1>
            <span class="dim">{{ shell.text.brandNote }}</span>
          </div>
          <slot name="side" />
        </aside>

        <div class="right">
          <header class="head">
            <nav class="tabs">
              <button
                v-for="p in shell.text.tabs"
                :key="p.id"
                class="tab"
                :class="{ on: shell.page === p.id }"
                :title="shell.text.hint.tab(p.label)"
                @click="shell.setPage(p.id)"
              >
                {{ p.label }}
              </button>
            </nav>

            <span class="spacer" />

            <button
              class="ghost icon"
              :title="shell.text.hint.theme(shell.theme === 'dark')"
              :aria-label="shell.text.hint.themeAria(shell.theme === 'dark')"
              @click="shell.toggleTheme"
            >
              <!-- 深色时给月亮，浅色时给太阳：图标表示当前是什么 -->
              <svg v-if="shell.theme === 'dark'" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">
                <path d="M13.2 9.6A5.4 5.4 0 0 1 6.4 2.8a5.4 5.4 0 1 0 6.8 6.8Z" />
              </svg>
              <svg v-else viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round">
                <circle cx="8" cy="8" r="3.1" />
                <path d="M8 1.4v1.5M8 13.1v1.5M1.4 8h1.5M13.1 8h1.5M3.3 3.3l1 1M11.7 11.7l1 1M12.7 3.3l-1 1M4.3 11.7l-1 1" />
              </svg>
            </button>

            <button class="ghost" :title="shell.text.hint.refresh" @click="shell.reload">
              {{ shell.text.buttons.refresh }}
            </button>
            <button class="ghost" @click="shell.close">{{ shell.text.buttons.close }}</button>
          </header>

          <main class="main">
            <slot />
          </main>

          <footer class="foot">
            <span class="status" :class="shell.status.kind">{{ shell.status.text }}</span>
            <span class="spacer" />
            <!-- 保存按钮不置灰：灰着点不动时分不清是没改动还是坏了，有没有改动看左边状态栏 -->
            <button class="primary" @click="shell.save">
              {{ shell.text.buttons.save }}
            </button>
          </footer>
        </div>
      </div>

      <slot name="dialogs" />
    </div>
  </div>
</template>
