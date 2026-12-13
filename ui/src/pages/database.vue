<script setup lang="ts">
/**
 * 数据库页 — 左栏分类 + 右栏两张清单或秘境表；读盘、分组校验、脏标记与保存都在这页。
 * 对外：App 挂载；数据走 /database/load，保存走 /database/save。
 */

import { computed, inject, onMounted, reactive, ref, shallowRef } from "vue";
import Stage from "../ui/Stage.vue";
import { request, type DatabaseReply } from "../channel";
import { SHELL_KEY } from "../shell";
import type { DatabaseConfig, DatabaseOptions, Domain, DomainType, GroupKey } from "../config";

// =====  这一页的字与宽度  =====
/** 数据库页的全部文案与文字块宽度；改字只改这一块 */
const TEXT = {
  side: { title: "分类" },
  categories: [
    { id: "leyline" as DatabaseCat, name: "地脉花" },
    { id: "domain" as DatabaseCat, name: "秘境" }
  ],
  loading: "正在读取数据库…",
  loadFailed: "数据库读取失败：",
  /** 两张清单共用的字、表头字号与序号列宽 */
  list: {
    head: { size: 15, bar: 15 },
    noWidth: 20,
    placeholder: "—",
    add: "＋ 新增",
    del: "删除",
    lock: { on: "已解锁", off: "锁定中", iconOn: "🔓", iconOff: "🔒" }
  },
  /** 秘境表与行 */
  table: {
    head: { size: 15, bar: 15 },
    hint: "按国家筛；排序照地脉花的国家顺序，同国保持文件原序。",
    filter: { label: "国家", all: "全部", unit: " 个" },
    fold: { open: "折叠", closed: "展开" },
    add: "＋ 新增",
    empty: "这一类还没有条目",
    header: { no: "#", country: "国家", name: "秘境", rewards: "产出（两套）" },
    noWidth: 20,
    placeholder: { country: "未填", name: "秘境名", group: "—", rewards: "产物一 / 产物二" },
    del: "删除",
    lock: { on: "已解锁", off: "锁定中", iconOn: "🔓", iconOff: "🔒" }
  },
  err: {
    groupNotReward: (word: string): string => `「${word}」不是这个本的产出`,
    groupTwice: (word: string): string => `「${word}」占了两组`,
    groupIn: (name: string, error: string): string => `${name}：${error}`
  }
};

/** 左栏两个分类的 id；分类名与顺序在 TEXT 里 */
type DatabaseCat = "leyline" | "domain";

/** 两张清单：键即 `options` 的键，种子只在解锁时清单为空才铺 */
const LISTS: Array<{ key: keyof DatabaseOptions; title: string; seed: string[]; width: number }> = [
  { key: "leylineTypes", title: "花型", seed: ["启示之花", "藏金之花"], width: 120 },
  { key: "leylineCountries", title: "国家", seed: [""], width: 120 }
];

/** 秘境三类：`material` 为真才按开放组排三列材料 */
const TYPES: Array<{ type: DomainType; name: string; material: boolean }> = [
  { type: "MasteryDomain", name: "天赋秘境", material: true },
  { type: "ForgeryDomain", name: "武器素材秘境", material: true },
  { type: "BlessDomain", name: "祝圣秘境", material: false }
];

const GROUPS: Array<{ g: GroupKey; head: string }> = [
  { g: "1", head: "周一 / 周四" },
  { g: "2", head: "周二 / 周五" },
  { g: "3", head: "周三 / 周六" }
];

// =====  读存与脏标记  =====
const injected = inject(SHELL_KEY);
if (!injected) throw new Error("数据库页缺少 SHELL_KEY");
const shell = injected;

const db = shallowRef<DatabaseConfig | null>(null);
const cat = ref<DatabaseCat>("leyline");
const loading = ref(true);
const failed = ref("");
/** 载入 / 上次保存时的整份数据；与它一致就不算改动 */
const savedJson = ref("");

const dirty = computed(() => !!db.value && JSON.stringify(db.value) !== savedJson.value);

shell.hold("database", { isDirty: () => dirty.value, save });

async function save(): Promise<string | void> {
  const current = db.value;
  if (!current) return;
  const error = domainsError(current.domains ?? []);
  if (error) throw new Error(error);
  const res = await request<{ ok: boolean; msg?: string }>("/database/save", {
    options: current.options,
    domains: current.domains
  });
  if (!res.ok) throw new Error(res.msg ?? "");
  savedJson.value = JSON.stringify(current);
  return res.msg;
}

async function load(): Promise<void> {
  loading.value = true;
  failed.value = "";
  try {
    const res = await request<DatabaseReply>("/database/load");
    if (!res.ok || !res.database) {
      failed.value = res.msg ?? "";
      db.value = null;
      return;
    }
    db.value = res.database;
    // 刚读回来的就是盘上的值，没有未保存的改动
    savedJson.value = JSON.stringify(db.value);
  } catch (e) {
    failed.value = (e as Error).message;
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void load();
});

const catName = computed(() => TEXT.categories.find((c) => c.id === cat.value)?.name ?? "");

// =====  两张清单  =====
/** 锁的状态只在本次停留期间有效；切走再回来重新锁上 */
const listLocked = reactive<Record<string, boolean>>({});

function rowsOf(key: keyof DatabaseOptions): string[] {
  return db.value?.options[key] ?? [];
}

function setList(key: keyof DatabaseOptions, value: string[]): void {
  const current = db.value;
  if (!current) return;
  db.value = { ...current, options: { ...current.options, [key]: value } };
}

/** 输入框候选：这份清单自己的当前值——清单是唯一事实源，代码里没有词表 */
function suggestionsOf(key: keyof DatabaseOptions): string[] {
  const out: string[] = [];
  for (const raw of rowsOf(key)) {
    const word = String(raw ?? "").trim();
    if (word && !out.includes(word)) out.push(word);
  }
  return out;
}

/** 锁着、清单还空着时也给一行空框：让人看得见「这儿有东西，只是锁着」 */
function shownRows(key: keyof DatabaseOptions): string[] {
  const rows = rowsOf(key);
  return rows.length ? rows : [""];
}

function lockHint(key: keyof DatabaseOptions): string {
  return listLocked[key] ? TEXT.list.lock.on : TEXT.list.lock.off;
}

function setListLock(key: keyof DatabaseOptions, event: Event): void {
  const on = (event.target as HTMLInputElement).checked;
  listLocked[key] = on;
  if (!on) return;
  const list = LISTS.find((l) => l.key === key);
  if (list && !rowsOf(key).length) setList(key, [...list.seed]);
}

function setListRow(key: keyof DatabaseOptions, index: number, event: Event): void {
  const next = rowsOf(key).length ? [...rowsOf(key)] : [""];
  next[index] = (event.target as HTMLInputElement).value;
  setList(key, next);
}

function addListRow(key: keyof DatabaseOptions): void {
  setList(key, [...rowsOf(key), ""]);
}

function delListRow(key: keyof DatabaseOptions, index: number): void {
  const next = [...rowsOf(key)];
  next.splice(index, 1);
  setList(key, next);
}

function listId(key: keyof DatabaseOptions, index: number): string {
  return `acp-db-${key}-${index}`;
}

// =====  秘境表  =====
interface Row {
  domain: Domain;
  /** 原数组下标：写回、记锁都用它，显示序号另算 */
  index: number;
}

/** 空串 = 全部 */
const countryFilter = ref("");

const filteredCount = computed(
  () => (db.value?.domains ?? []).filter((d) => !countryFilter.value || d.country === countryFilter.value).length
);

/** 三类各自折叠，默认全折上：一进来就是三行标题，点开才铺数据 */
const opened = reactive<Record<string, boolean>>({});

function isOpen(type: string): boolean {
  return opened[type] === true;
}

function toggleFold(type: string): void {
  opened[type] = !isOpen(type);
}

/** 某一类、当前筛选下的行：先按国家顺序，同国保持文件里的原序 */
const grouped = computed<Record<string, Row[]>>(() => {
  const out: Record<string, Row[]> = {};
  for (const t of TYPES) out[t.type] = [];

  const filter = countryFilter.value;
  (db.value?.domains ?? []).forEach((domain, index) => {
    const list = out[domain.type];
    if (!list) return;
    if (filter && domain.country !== filter) return;
    list.push({ domain, index });
  });

  const order = db.value?.options.leylineCountries ?? [];
  for (const t of TYPES) {
    out[t.type].sort((a, b) => countryRank(a.domain.country, order) - countryRank(b.domain.country, order));
  }
  return out;
});

/**
 * 行锁：按原数组下标记。新加的行默认解开，其余默认锁着；
 * 删除一行时，后面的锁整体前移一格，锁还是跟着原来那一行走。
 */
const unlocked = reactive<Record<number, boolean>>({});

function isOn(index: number): boolean {
  return unlocked[index] === true;
}

function toggleLock(index: number): void {
  unlocked[index] = !isOn(index);
}

/** 祝圣行的底色档位：按国家在清单里的位置取奇偶，同一个国家全表恒为一色 */
function toneOf(domain: Domain): number {
  const i = (db.value?.options.leylineCountries ?? []).indexOf(domain.country);
  return i < 0 ? 1 : i % 2;
}

function writeDomain(index: number, domain: Domain): void {
  const current = db.value;
  if (!current) return;
  const next = [...current.domains];
  next[index] = domain;
  db.value = { ...current, domains: next };
}

function addDomain(type: DomainType): void {
  const current = db.value;
  if (!current) return;
  const country = countryFilter.value || current.options.leylineCountries[0] || "";
  const next = [...current.domains, newDomain(type, country)];
  // 刚加的行一定是拿来填的，别让它一出生就锁着
  unlocked[next.length - 1] = true;
  db.value = { ...current, domains: next };
}

function delDomain(index: number): void {
  const current = db.value;
  if (!current) return;
  const next = current.domains.filter((_, i) => i !== index);
  const locks: Record<number, boolean> = {};
  for (const [key, on] of Object.entries(unlocked)) {
    const i = Number(key);
    if (i === index) continue;
    locks[i > index ? i - 1 : i] = on;
  }
  for (const key of Object.keys(unlocked)) delete unlocked[Number(key)];
  Object.assign(unlocked, locks);
  db.value = { ...current, domains: next };
}

/** 国家候选：清单外的旧值也补一条，免得下拉把现值吞成第一项 */
function countryList(domain: Domain): string[] {
  const list = [...(db.value?.options.leylineCountries ?? [])];
  const current = String(domain.country || "").trim();
  if (current && !list.includes(current)) list.unshift(current);
  return list;
}

function setCountry(index: number, event: Event): void {
  const domain = db.value?.domains[index];
  if (!domain) return;
  writeDomain(index, withPatch(domain, { country: (event.target as HTMLSelectElement).value }));
}

function setName(index: number, event: Event): void {
  const domain = db.value?.domains[index];
  if (!domain) return;
  writeDomain(index, withPatch(domain, { name: (event.target as HTMLInputElement).value }));
}

function setGroup(index: number, key: GroupKey, event: Event): void {
  const domain = db.value?.domains[index];
  if (!domain) return;
  writeDomain(index, withGroup(domain, key, (event.target as HTMLInputElement).value));
}

function setRewards(index: number, event: Event): void {
  const domain = db.value?.domains[index];
  if (!domain) return;
  writeDomain(index, withRewardsText(domain, (event.target as HTMLInputElement).value));
}

function groupId(index: number, key: GroupKey): string {
  return `acp-grp-${index}-${key}`;
}

// =====  校验与折算  =====
/** 组号的固定遍历顺序 */
const GROUP_KEYS: GroupKey[] = ["1", "2", "3"];

/** 材料本三组的冲突：材料不属于本产出，或同一份材料占了两组 */
function groupError(d: Domain): string {
  const groups = d.groups;
  if (!groups || typeof groups !== "object") return "";
  const rewards = Array.isArray(d.rewards) ? d.rewards.map((x) => String(x ?? "").trim()) : [];
  const seen = new Set<string>();
  for (const key of GROUP_KEYS) {
    const word = String(groups[key] ?? "").trim();
    if (!word) continue;
    if (rewards.length && !rewards.includes(word)) return TEXT.err.groupNotReward(word);
    if (seen.has(word)) return TEXT.err.groupTwice(word);
    seen.add(word);
  }
  return "";
}

/** 秘境库里第一条分组冲突，带本名作前缀；保存前只查这一样（两张清单以文件为准） */
function domainsError(list: Domain[]): string {
  for (const d of Array.isArray(list) ? list : []) {
    const error = groupError(d);
    if (error) return TEXT.err.groupIn(String(d.name || "").trim() || "有一条秘境", error);
  }
  return "";
}

/** 新建一条秘境：材料本带空分组，祝圣本不带 */
function newDomain(type: DomainType, country: string): Domain {
  const d: Domain = { type, name: "", country, rewards: [] };
  if (type === "MasteryDomain" || type === "ForgeryDomain") d.groups = {};
  return d;
}

/** 国家在清单里的顺序；清单外的国家排最后 */
function countryRank(country: string, order: string[]): number {
  const i = order.indexOf(country);
  return i < 0 ? order.length + 1 : i;
}

/**
 * 手填分组前的产出快照。WeakMap 认对象本身：只在第一次改这一行时记一份，
 * 之后 `rewards` 一律由它 + 三组现场拼出来——边打字边并进 `rewards` 才不会把
 * 半截名字（「自」「自由」…）一层层攒下来；清空一组也不会把原有产出洗掉。
 */
const baseRewards = new WeakMap<Domain, string[]>();

function baseOf(d: Domain): string[] {
  let base = baseRewards.get(d);
  if (!base) {
    base = Array.isArray(d.rewards) ? [...d.rewards] : [];
    baseRewards.set(d, base);
  }
  return base;
}

/** 只换字段，不重算产出；已记下的快照跟着新对象走 */
function withPatch(d: Domain, patch: Partial<Domain>): Domain {
  const next = { ...d, ...patch };
  const base = baseRewards.get(d);
  if (base) baseRewards.set(next, base);
  return next;
}

/** 改某一组用哪份材料：清空就删掉这个键；产出 = 原始产出 ∪ 三组（去重，原始顺序在前） */
function withGroup(d: Domain, key: GroupKey, value: string): Domain {
  const base = baseOf(d);
  const groups = { ...(d.groups ?? {}) };
  const word = value.trim();
  if (word) groups[key] = word;
  else delete groups[key];

  const rewards = [...base];
  for (const g of GROUP_KEYS) {
    const v = groups[g];
    if (v && !rewards.includes(v)) rewards.push(v);
  }
  const next: Domain = { ...d, groups, rewards };
  baseRewards.set(next, base);
  return next;
}

/** 祝圣本的产出：一格两套名字，`/`、`、`、`,` 都当分隔 */
function withRewardsText(d: Domain, text: string): Domain {
  const out: string[] = [];
  for (const part of String(text ?? "").split(/[/\\、,，;；]/)) {
    const word = part.trim();
    if (word && !out.includes(word)) out.push(word);
  }
  return withPatch(d, { rewards: out });
}

/** 产出数组 → 一格文本 */
function rewardsText(rewards: string[]): string {
  return (Array.isArray(rewards) ? rewards : []).join(" / ");
}
</script>

<template>
  <Stage>
    <template #side>
      <div class="side-title">{{ TEXT.side.title }}</div>
      <div class="side-list">
        <button
          v-for="c in TEXT.categories"
          :key="c.id"
          class="side-item"
          :class="{ on: c.id === cat }"
          @click="cat = c.id"
        >
          <span class="nm">{{ c.name }}</span>
        </button>
      </div>
    </template>

    <div v-if="loading" class="dim pad">{{ TEXT.loading }}</div>
    <div v-else-if="failed" class="banner err">{{ TEXT.loadFailed }}{{ failed }}</div>
    <div v-else-if="db" class="page">
      <div class="vhead"><b>{{ catName }}</b></div>

      <template v-if="cat === 'leyline'">
        <div v-for="list in LISTS" :key="list.key" class="db-list">
          <div class="db-head" :style="{ fontSize: TEXT.list.head.size + 'px', '--bar-h': TEXT.list.head.bar + 'px' }">
            <span class="db-title">{{ list.title }}</span>
            <span class="spacer" />
            <label class="db-lock" :title="lockHint(list.key)">
              <input type="checkbox" :checked="listLocked[list.key] === true" @change="setListLock(list.key, $event)" />
              <span>{{ listLocked[list.key] ? TEXT.list.lock.iconOn : TEXT.list.lock.iconOff }}</span>
            </label>
          </div>

          <div v-for="(word, i) in shownRows(list.key)" :key="i" class="db-row">
            <span class="db-no" :style="{ width: TEXT.list.noWidth + 'px' }">{{ i + 1 }}</span>
            <span class="combo-cell" :style="{ width: list.width + 'px' }">
              <input
                class="field"
                type="text"
                :value="word"
                :list="listId(list.key, i)"
                :placeholder="TEXT.list.placeholder"
                :disabled="!listLocked[list.key]"
                autocomplete="off"
                spellcheck="false"
                @change="setListRow(list.key, i, $event)"
              />
              <datalist :id="listId(list.key, i)">
                <option v-for="s in suggestionsOf(list.key)" :key="s" :value="s">{{ s }}</option>
              </datalist>
            </span>
            <button class="db-mini" type="button" :disabled="!listLocked[list.key]" @click="delListRow(list.key, i)">
              {{ TEXT.list.del }}
            </button>
          </div>

          <button class="db-add" type="button" :disabled="!listLocked[list.key]" @click="addListRow(list.key)">
            {{ TEXT.list.add }}
          </button>
        </div>
      </template>

      <div v-else class="db-domain">
        <div class="db-hint">{{ TEXT.table.hint }}</div>

        <div class="db-filter">
          <span class="k">{{ TEXT.table.filter.label }}</span>
          <select v-model="countryFilter" class="field">
            <option value="">{{ TEXT.table.filter.all }}</option>
            <option v-for="c in db.options.leylineCountries" :key="c" :value="c">{{ c }}</option>
          </select>
          <span class="db-count">{{ filteredCount }}{{ TEXT.table.filter.unit }}</span>
        </div>

        <div v-for="t in TYPES" :key="t.type" class="db-sec">
          <div class="db-head" :style="{ fontSize: TEXT.table.head.size + 'px', '--bar-h': TEXT.table.head.bar + 'px' }">
            <span class="db-title">{{ t.name }}</span>
            <em class="db-count">{{ grouped[t.type].length }}{{ TEXT.table.filter.unit }}</em>
            <span class="spacer" />
            <button class="db-mini" type="button" @click="toggleFold(t.type)">
              {{ isOpen(t.type) ? TEXT.table.fold.open : TEXT.table.fold.closed }}
            </button>
          </div>

          <div v-show="isOpen(t.type)">
            <table class="db-table" :class="{ ctry: !t.material }">
              <colgroup>
                <col class="c-no" />
                <col class="c-ctry" />
                <col class="c-name" />
                <col class="c-g" />
                <col class="c-g" />
                <col class="c-g" />
                <col class="c-act" />
              </colgroup>
              <thead>
                <tr>
                  <th>{{ TEXT.table.header.no }}</th>
                  <th>{{ TEXT.table.header.country }}</th>
                  <th>{{ TEXT.table.header.name }}</th>
                  <template v-if="t.material">
                    <th v-for="g in GROUPS" :key="g.g">{{ g.head }}</th>
                  </template>
                  <th v-else colspan="3">{{ TEXT.table.header.rewards }}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(r, i) in grouped[t.type]"
                  :key="r.index"
                  :class="[t.material ? '' : `ctry${toneOf(r.domain)}`, { bad: !!groupError(r.domain) }]"
                  :title="groupError(r.domain)"
                >
                  <td class="no">{{ i + 1 }}</td>

                  <td>
                    <select class="field" :value="r.domain.country" :disabled="!isOn(r.index)" @change="setCountry(r.index, $event)">
                      <option v-if="!r.domain.country" value="">{{ TEXT.table.placeholder.country }}</option>
                      <option v-for="c in countryList(r.domain)" :key="c" :value="c">{{ c }}</option>
                    </select>
                  </td>

                  <td>
                    <input
                      class="field"
                      type="text"
                      :value="r.domain.name"
                      :placeholder="TEXT.table.placeholder.name"
                      :disabled="!isOn(r.index)"
                      @change="setName(r.index, $event)"
                    />
                  </td>

                  <!-- 材料本：三列各选一份材料，候选就是本产出；新建的本还没产出，允许手填 -->
                  <template v-if="t.material">
                    <td v-for="g in GROUPS" :key="g.g">
                      <span class="combo-cell">
                        <input
                          class="field"
                          type="text"
                          :value="r.domain.groups?.[g.g] ?? ''"
                          :list="groupId(r.index, g.g)"
                          :placeholder="TEXT.table.placeholder.group"
                          :disabled="!isOn(r.index)"
                          autocomplete="off"
                          spellcheck="false"
                          @change="setGroup(r.index, g.g, $event)"
                        />
                        <datalist :id="groupId(r.index, g.g)">
                          <option v-for="w in r.domain.rewards" :key="w" :value="w">{{ w }}</option>
                        </datalist>
                      </span>
                    </td>
                  </template>

                  <!-- 祝圣天天开、没有组：三列并成一格，两套产物名直接改（`/` 分隔） -->
                  <td v-else colspan="3">
                    <input
                      class="field"
                      type="text"
                      :value="rewardsText(r.domain.rewards)"
                      :placeholder="TEXT.table.placeholder.rewards"
                      :disabled="!isOn(r.index)"
                      @change="setRewards(r.index, $event)"
                    />
                  </td>

                  <td class="act">
                    <button
                      class="db-mini lock"
                      type="button"
                      :title="isOn(r.index) ? TEXT.table.lock.on : TEXT.table.lock.off"
                      @click="toggleLock(r.index)"
                    >
                      {{ isOn(r.index) ? TEXT.table.lock.iconOn : TEXT.table.lock.iconOff }}
                    </button>
                    <button class="db-mini" type="button" :disabled="!isOn(r.index)" @click="delDomain(r.index)">
                      {{ TEXT.table.del }}
                    </button>
                  </td>
                </tr>
                <tr v-if="!grouped[t.type].length">
                  <td class="db-empty" colspan="7">{{ TEXT.table.empty }}</td>
                </tr>
              </tbody>
            </table>

            <button class="db-add" type="button" @click="addDomain(t.type)">{{ TEXT.table.add }}</button>
          </div>
        </div>
      </div>
    </div>
  </Stage>
</template>
