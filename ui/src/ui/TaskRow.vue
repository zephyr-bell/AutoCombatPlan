<script setup lang="ts">
/**
 * TaskRow — 任务行：序号、勾选、名字、日期、次数与每日开关；固定字与名称列宽度由页面给。
 * 对外：页面传 value / words，改动以 update 交回要改的那几个字段。
 */

import Cell from "./Cell.vue";
import { FIELD_RULE, type RowValue } from "../config";

/** 缺省值必须给 true：Boolean 型 prop 不写 default 会被 Vue 补成 false，`!== false` 的判法就永远不成立 */
const props = withDefaults(
  defineProps<{
    index: number;
    name: string;
    /** 名字后的括号说明，如「地脉花」 */
    note?: string;
    value: RowValue;
    /** 行内固定字（至 / × / 次 / 每日那条说明与它的悬停提示）：ui/ 下的件不写死字 */
    words: { dash: string; times: string; unit: string; daily: string; dailyTitle?: string };
    /** 名称列宽度（px）；默认 145，只有这一行确实要不一样才传 */
    nameWidth?: number;
    /** 显示次数；默认显示，传 false 隐藏 */
    showRounds?: boolean;
    /** 显示「每日执行」；默认显示，传 false 隐藏 */
    showDaily?: boolean;
  }>(),
  { nameWidth: 145, showRounds: true, showDaily: true }
);

const emit = defineEmits<{ update: [patch: Partial<RowValue>] }>();

/** 框宽与序号列宽：所有任务行共用 */
const DATE_WIDTH = 142;
const NUM_WIDTH = 62;
const INDEX_WIDTH = 20;

function write(patch: Partial<RowValue>): void {
  emit("update", patch);
}

function writeRange(from: string, to: string): void {
  write({ from, to });
}

function checkedOf(event: Event): boolean {
  return (event.target as HTMLInputElement).checked;
}
</script>

<template>
  <div class="task-row" :class="{ off: !props.value.enabled }">
    <span class="idx" :style="{ width: INDEX_WIDTH + 'px' }">#{{ props.index }}</span>

    <input class="chk" type="checkbox" :checked="props.value.enabled" @change="write({ enabled: checkedOf($event) })" />

    <span class="lid" :style="{ width: props.nameWidth + 'px' }">
      <span class="nm">{{ props.name }}</span>
      <span v-if="props.note" class="note">（{{ props.note }}）</span>
    </span>

    <Cell
      type="date"
      align="center"
      :width="DATE_WIDTH"
      :model-value="props.value.from"
      @update:model-value="(v) => writeRange(String(v), props.value.to)"
    />
    <span class="to">{{ props.words.dash }}</span>
    <Cell
      type="date"
      align="center"
      :width="DATE_WIDTH"
      :model-value="props.value.to"
      @update:model-value="(v) => writeRange(props.value.from, String(v))"
    />

    <template v-if="props.showRounds !== false">
      <span class="x">{{ props.words.times }}</span>
      <Cell
        type="number"
        align="center"
        :width="NUM_WIDTH"
        :min="FIELD_RULE.rounds.min"
        :max="FIELD_RULE.rounds.max"
        :step="FIELD_RULE.rounds.step"
        :fallback="props.value.rounds"
        :model-value="props.value.rounds"
        @update:model-value="(v) => write({ rounds: Number(v) })"
      />
      <span class="unit">{{ props.words.unit }}</span>
    </template>

    <label v-if="props.showDaily !== false" class="daily" :title="props.words.dailyTitle">
      <input type="checkbox" :checked="props.value.daily" @change="write({ daily: checkedOf($event) })" />
      <span>{{ props.words.daily }}</span>
    </label>
  </div>
</template>
