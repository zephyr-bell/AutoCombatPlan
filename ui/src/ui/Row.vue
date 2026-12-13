<script setup lang="ts">
/**
 * Row — 单值行：一个名称（或序号 + 名称）接一个输入框；列宽默认值在本件，页面要不一样才传。
 * 对外：调用方给 label / value，改动以 update 交回新值。
 */

import Cell from "./Cell.vue";
import type { FieldOption, FieldType } from "../config";

const props = defineProps<{
  /** 给了序号就按任务行的排法：`#序号` + 名称提示 + 框 */
  index?: number;
  label: string;
  value: string | number | null;
  /** 名称提示列宽度，数字按 px */
  labelWidth?: number | string;
  labelAlign?: "left" | "center" | "right";
  type?: FieldType;
  width?: number | string;
  maxLength?: number;
  min?: number;
  max?: number;
  step?: number;
  options?: FieldOption[];
  placeholder?: string;
  align?: "left" | "center";
}>();

const emit = defineEmits<{ update: [value: string | number] }>();

/** 序号列宽：与 TaskRow 同一个口径 */
const INDEX_WIDTH = 20;
</script>

<template>
  <div v-if="props.index !== undefined" class="task-row boss-row">
    <span class="idx" :style="{ width: INDEX_WIDTH + 'px' }">#{{ props.index }}</span>
    <Cell
      :label="props.label"
      :label-width="props.labelWidth ?? 150"
      :label-align="props.labelAlign ?? 'center'"
      :model-value="props.value"
      :type="props.type ?? 'text'"
      :width="props.width ?? '200px'"
      :max-length="props.maxLength"
      :min="props.min"
      :max="props.max"
      :step="props.step"
      :options="props.options"
      :placeholder="props.placeholder"
      :align="props.align ?? 'center'"
      @update:model-value="(v) => emit('update', v)"
    />
  </div>

  <Cell
    v-else
    :label="props.label"
    :label-width="props.labelWidth ?? 100"
    :label-align="props.labelAlign ?? 'left'"
    :model-value="props.value"
    :type="props.type ?? 'text'"
    :width="props.width ?? 220"
    :max-length="props.maxLength"
    :min="props.min"
    :max="props.max"
    :step="props.step"
    :options="props.options"
    :placeholder="props.placeholder"
    :align="props.align ?? 'left'"
    @update:model-value="(v) => emit('update', v)"
  />
</template>
