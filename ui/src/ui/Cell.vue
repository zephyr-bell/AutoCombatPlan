<script setup lang="ts">
/**
 * Cell — 面板里最小的输入单元：类型、宽度、长度、范围、选项来源与标签列宽都由调用方给。
 * 对外：调用方给 modelValue，值以 update:modelValue 交回；宽度不传就用本件默认值。
 */

import { computed } from "vue";
import { normalizeOptions, type FieldOption, type FieldType } from "../config";

const props = withDefaults(
  defineProps<{
    modelValue: string | number | null;
    /** 可选标签，给了就显示在框左边 */
    label?: string;
    /** 标签列宽度，数字按 px；不给就用 68 */
    labelWidth?: number | string;
    /** 标签文字对齐；不给就右对齐 */
    labelAlign?: "left" | "center" | "right";
    type?: FieldType;
    /** 宽度，数字按 px */
    width?: number | string;
    /** 字数上限，超出的输入被浏览器直接挡住 */
    maxLength?: number;
    /** number 的取值范围与步长 */
    min?: number;
    max?: number;
    step?: number;
    /** 静态选项 */
    options?: (string | FieldOption)[];
    placeholder?: string;
    /** 下拉框是否始终保留空选项：选中后还能点回「未选」，卡片联动要能重来 */
    allowEmpty?: boolean;
    align?: "left" | "center";
    disabled?: boolean;
    /** 清空时回落的值；number 用 */
    fallback?: number;
    /** 每敲一个字就回传（默认只在 change/失焦时回传）；表单里要边打边校验时打开 */
    immediate?: boolean;
  }>(),
  { type: "text", align: "left", disabled: false }
);

const emit = defineEmits<{ "update:modelValue": [value: string | number] }>();

/** 标签列宽与对齐写在这里：styles.css 只管字号与颜色，不管文字块宽度 */
const labelStyle = computed(() => ({
  width:
    props.labelWidth === undefined
      ? "68px"
      : typeof props.labelWidth === "number"
        ? `${props.labelWidth}px`
        : props.labelWidth,
  textAlign: props.labelAlign ?? "right"
}));

const widthStyle = computed(() => {
  if (props.width === undefined) return undefined;
  return { width: typeof props.width === "number" ? `${props.width}px` : props.width };
});

const options = computed<FieldOption[]>(() => normalizeOptions(props.options ?? []));

const text = computed(() =>
  props.modelValue === null || props.modelValue === undefined ? "" : String(props.modelValue)
);

/** 逐键回传：只有 immediate 打开时才把 input 事件也当成一次改动 */
function onInput(event: Event): void {
  if (props.immediate) emitRaw(event);
}

function emitRaw(event: Event): void {
  const el = event.target as HTMLInputElement | HTMLSelectElement;
  if (props.type === "number") {
    const n = Number(el.value);
    emit("update:modelValue", el.value === "" || !Number.isFinite(n) ? (props.fallback ?? 0) : n);
    return;
  }
  emit("update:modelValue", el.value);
}

/** 失焦时把越界值收回范围内，别让 99 停在框里却不生效 */
function clamp(event: Event): void {
  if (props.type !== "number") return;
  const el = event.target as HTMLInputElement;
  const n = Number(el.value);
  if (!Number.isFinite(n)) {
    el.value = String(props.modelValue ?? props.fallback ?? 0);
    return;
  }
  const lo = props.min ?? n;
  const hi = props.max ?? n;
  const fixed = Math.min(hi, Math.max(lo, n));
  if (fixed !== n) el.value = String(fixed);
  emit("update:modelValue", fixed);
}
</script>

<template>
  <label class="field-wrap">
    <span v-if="label" class="k" :style="labelStyle">{{ label }}</span>

    <select
      v-if="type === 'select'"
      class="field"
      :class="['align-' + align, { 'is-empty': !text }]"
      :style="widthStyle"
      :disabled="disabled"
      :value="text"
      @change="emitRaw"
    >
      <option v-if="!text || allowEmpty" value="">{{ placeholder ?? "" }}</option>
      <option v-for="o in options" :key="o.value" :value="o.value">{{ o.label }}</option>
    </select>

    <input
      v-else
      class="field"
      :class="'align-' + align"
      :style="widthStyle"
      :type="type"
      :value="text"
      :maxlength="maxLength"
      :min="min"
      :max="max"
      :step="step"
      :placeholder="placeholder"
      :disabled="disabled"
      :inputmode="type === 'number' ? 'numeric' : undefined"
      @input="onInput"
      @change="emitRaw"
      @blur="clamp"
    />
  </label>
</template>
