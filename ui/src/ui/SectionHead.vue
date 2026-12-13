<script setup lang="ts">
/**
 * 分组小标题：左边一条竖条 + 标题，右边可跟一行灰字说明。
 *
 * 单元顺序：
 *   小标题   竖条 + 标题 + 可选说明
 */
import { computed } from "vue";

// =====  小标题  =====
// 职责：画段标题与可选说明
// 返回：无；字号与竖条由调用方给
// 边界：不含页面顺序，不读写数据
const props = withDefaults(
  defineProps<{
    /** 标题文字 */
    title: string;
    /** 说明：跟在标题右边的一行灰字；不给就只有标题 */
    desc?: string;
    /** 标题字号（px） */
    size?: number;
    /** 竖条高度（px），跟字号同步 */
    bar?: number;
  }>(),
  { size: 15, bar: 15 }
);

/** 字号与竖条都由调用方给；样式表里只留缺省值 */
const style = computed(() => ({ fontSize: `${props.size}px`, "--bar-h": `${props.bar}px` }));
</script>

<template>
  <div class="section-head" :style="style">
    <span class="section-title">{{ title }}</span>
    <span v-if="desc" class="section-desc">{{ desc }}</span>
  </div>
</template>
