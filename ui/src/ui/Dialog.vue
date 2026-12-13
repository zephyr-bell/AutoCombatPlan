<script setup lang="ts">
/**
 * Dialog — 弹窗壳：遮罩、Esc / 点遮罩取消、标题、提示与底部按钮；内容与按钮由页面给。
 * 对外：页面用默认槽放几行控件、#foot 放按钮；取消以 cancel 交回。
 */

import { nextTick, onMounted, onUnmounted, ref } from "vue";

const props = withDefaults(
  defineProps<{
    title: string;
    /** 标题下那一行说明；给了 err 就按错误色显示 */
    hint?: string;
    err?: boolean;
    /** 打开时选中第一个输入框；编辑类弹窗用 */
    focusIn?: boolean;
  }>(),
  { hint: "", err: false, focusIn: false }
);

const emit = defineEmits<{ cancel: [] }>();

const root = ref<HTMLElement | null>(null);

function onKeydown(event: KeyboardEvent): void {
  if (event.key !== "Escape") return;
  event.stopPropagation();
  emit("cancel");
}

onMounted(() => {
  window.addEventListener("keydown", onKeydown);
  // 唯一要手打的那个框选中，打开就能改
  if (!props.focusIn) return;
  void nextTick(() => {
    const el = root.value?.querySelector<HTMLInputElement>(".dlg-main input");
    el?.focus();
    el?.select();
  });
});

onUnmounted(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
  <div class="modal" @mousedown.self="emit('cancel')">
    <section ref="root" class="dialog" role="dialog" :aria-label="props.title">
      <h2 class="dlg-title">{{ props.title }}</h2>

      <slot />

      <p v-if="props.hint" class="dlg-hint" :class="{ err: props.err }">{{ props.hint }}</p>

      <div class="dlg-foot">
        <slot name="foot" />
      </div>
    </section>
  </div>
</template>
