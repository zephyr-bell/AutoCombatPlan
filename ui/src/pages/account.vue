<script setup lang="ts">
/**
 * 个人配置页 — 左栏账号列表 + 右栏五段配置；读盘、卡片折算、脏标记与保存都在这页。
 * 对外：App 挂载；数据走 /panel/init → /account/load，保存走 /account/save。
 */

import { computed, inject, onMounted, reactive, ref, shallowRef, watch } from "vue";
import Stage from "../ui/Stage.vue";
import SectionHead from "../ui/SectionHead.vue";
import Cell from "../ui/Cell.vue";
import Row from "../ui/Row.vue";
import Dialog from "../ui/Dialog.vue";
import { request, type AccountReply, type CreateAccountReply, type InitReply } from "../channel";
import { SHELL_KEY } from "../shell";
import {
  FIELD_RULE,
  PLAN_PREFERENCE,
  UID_LEN,
  clampField,
  rangeLabel,
  rangeValues,
  registerSource,
  shownDomain,
  shownField,
  sourceOptions
} from "../config";
import type {
  AccountCardFieldSpec,
  AccountCardKind,
  AccountCardSeed,
  AccountCardSpec,
  AccountConfig,
  AccountMeta,
  AccountTeam,
  ActivityState,
  CardDomain,
  CardSources,
  FieldOption,
  FightSettings,
  GlobalConfig,
  OtherState,
  PlanState,
  PriorityItem,
  RotationItem
} from "../config";

// =====  这一页的字与宽度  =====
/** 个人页的全部文案与文字块宽度；改字只改这一块 */
const TEXT = {
  side: { title: "账号", empty: "还没有账号", add: "＋ 新建账号" },
  loading: "正在读取账号…",
  loadFailed: "账号读取失败：",
  loaded: (uid: string): string => `已读取账号 ${uid}`,
  created: (uid: string): string => `已新建账号 ${uid}`,
  /** 标题与 UID 徽章的字号；徽章比标题低 badgeDrop */
  header: { size: 25, badgeDrop: 10 },
  /** 卡头与任务行序号列宽 */
  idxWidth: 20,
  team: {
    section: "默认队伍配置",
    combat: "战斗队伍",
    strategy: "战斗策略",
    friendship: "好感度队伍",
    width: 300
  },
  rotation: {
    title: "日常体力消耗",
    desc: "用于双倍日消耗3次后或日常挑战",
    adds: [
      { kind: "leyline" as AccountCardKind, label: "＋ 新增地脉花" },
      { kind: "bless" as AccountCardKind, label: "＋ 新增祝圣秘境" }
    ]
  },
  materials: {
    title: "角色材料养成",
    desc: "高优先级",
    adds: [{ kind: "material" as AccountCardKind, label: "＋ 新增秘境" }]
  },
  activity: {
    section: "活动日安排",
    cards: { leyline: "地脉移涌", material: "盛材移涌", bless: "祝圣移涌" },
    stygian: "幽境危战",
    stygianIndex: 4,
    bossPlaceholder: "选择场次",
    bossWidth: 170,
    materialsNote: "是否在幽境危战开放时获取 武器素材/天赋素材"
  },
  other: {
    section: "其他",
    desc: "地脉或幽境已执行后还有树脂，就用备选副本清空",
    card: "备选副本",
    salvage: "启用圣遗物分解",
    salvageStar: "分解星级上限",
    starWidth: 64,
    starPlaceholder: "星级",
    notice: "结束后树脂通知"
  },
  ops: { up: "上移", down: "下移", remove: "删除" },
  fight: {
    button: "战斗设置",
    tips: { done: "已配置：使用独立队伍配置", none: "未配置：使用默认队伍配置" },
    title: "战斗设置",
    combatLabel: "战斗队伍",
    strategyLabel: "战斗策略",
    combatPlaceholder: "填写队伍名",
    strategyPlaceholder: "选择战斗策略",
    width: 300,
    labelWidth: 62,
    hint: "请完整填写2项配置",
    buttons: { cancel: "取消", save: "保存" }
  },
  plan: {
    onLabel: "启用培养计划刷取",
    preferenceLabel: "刷取偏好",
    preferences: [
      { value: PLAN_PREFERENCE.values[0], label: "适量刷取，依靠合成天赋收益补足材料" },
      { value: PLAN_PREFERENCE.values[1], label: "充分刷取，直到满足培养计划需求" }
    ],
    width: 320,
    reserveLabel: "合成收益预留率（%）",
    reserveLabelWidth: 150,
    reserveWidth: 64,
    reservePlaceholder: rangeLabel(FIELD_RULE.planReserve)
  },
  played: {
    prefix: "本轮已打：",
    suffix: "（不可编辑）",
    notRun: "还没运行过。",
    empty: "本轮尚未开始，或已完成一轮，将于次日重新开始。",
    artifact: "圣遗物",
    leyline: "地脉"
  },
  newAccount: {
    title: "新建账号",
    nameLabel: "昵称",
    nameDefault: "旅行者",
    uidLabel: "UID",
    uidPlaceholder: "填写游戏UID",
    uidLength: UID_LEN,
    hint: "保存后不可更改",
    width: 200,
    labelWidth: 62,
    err: {
      uidEmpty: "请填 UID",
      uidShape: `UID 是 ${UID_LEN} 位数字`,
      uidTaken: (uid: string): string => `UID ${uid} 已存在`
    },
    buttons: { cancel: "取消", submit: "新建" }
  }
};

const MATERIAL_TYPES: FieldOption[] = [
  { value: "MasteryDomain", label: "精通秘境" },
  { value: "ForgeryDomain", label: "练武秘境" }
];

/** 卡片模板表：卡片用几个框、每个框的候选来自哪、新增时克隆哪份初值 */
const SPECS: Record<AccountCardKind, AccountCardSpec> = {
  leyline: {
    kind: "leyline",
    name: "地脉花",
    fields: [
      { key: "flower", width: 120, source: "leylineTypes", placeholder: "选择地脉花", align: "left" },
      { key: "country", width: 100, source: "leylineCountries", placeholder: "选择国家", align: "left" }
    ],
    value: { flower: "", country: "" }
  },
  bless: {
    kind: "bless",
    name: "祝圣秘境",
    fields: [
      {
        key: "kind",
        width: 120,
        options: [{ value: "BlessDomain", label: "祝圣秘境" }],
        placeholder: "祝圣秘境",
        align: "left",
        disabled: true
      },
      { key: "country", width: 100, source: "leylineCountries", placeholder: "选择国家", align: "left" },
      { key: "domain", width: 125, source: "domains", placeholder: "选择秘境", align: "left" },
      { key: "material", width: 230, source: "materials", placeholder: "选择材料", align: "center" }
    ],
    value: { kind: "BlessDomain", country: "", domain: "", material: "" }
  },
  material: {
    kind: "material",
    name: "秘境",
    types: ["MasteryDomain", "ForgeryDomain"],
    fields: [
      { key: "kind", width: 120, options: MATERIAL_TYPES, placeholder: "选择秘境类型", align: "left" },
      { key: "country", width: 100, source: "leylineCountries", placeholder: "选择国家", align: "left" },
      { key: "domain", width: 125, source: "domains", placeholder: "选择秘境", align: "left" },
      { key: "material", width: 230, source: "materials", placeholder: "选择材料", align: "center" }
    ],
    value: { kind: "", country: "", domain: "", material: "" }
  },
  fallback: {
    kind: "fallback",
    name: "备选副本",
    fields: [
      {
        key: "kind",
        width: 120,
        options: [{ value: "BlessDomain", label: "祝圣秘境" }],
        placeholder: "祝圣秘境",
        align: "left",
        disabled: true
      },
      { key: "country", width: 100, source: "leylineCountries", placeholder: "选择国家", align: "left" },
      { key: "domain", width: 125, source: "domains", placeholder: "选择秘境", align: "left" },
      { key: "material", width: 230, source: "materials", placeholder: "选择材料", align: "center" }
    ],
    value: { kind: "BlessDomain", country: "", domain: "", material: "" }
  }
};

/** 活动日三张卡：#号、卡名与它用的模板 */
const ACTIVITY_CARDS: Array<{ key: AccountCardKind; index: number; name: string; spec: AccountCardSpec }> = [
  { key: "leyline", index: 1, name: TEXT.activity.cards.leyline, spec: SPECS.leyline },
  { key: "material", index: 2, name: TEXT.activity.cards.material, spec: SPECS.material },
  { key: "bless", index: 3, name: TEXT.activity.cards.bless, spec: SPECS.bless }
];

// =====  读存与脏标记  =====
const injected = inject(SHELL_KEY);
if (!injected) throw new Error("个人页缺少 SHELL_KEY");
const shell = injected;

const accounts = ref<AccountMeta[]>([]);
const selectedUid = ref("");
/** 当前账号；未载入为 null */
const cfg = shallowRef<AccountConfig | null>(null);
/** 执行端写的本轮已打，只读；null = 这个号还没运行过 */
const played = ref<RotationItem[] | null>(null);
/** 卡片候选：两张清单 + 秘境库，随 /panel/init 灌入 */
const cardSources = ref<CardSources>({ leylineTypes: [], leylineCountries: [], domains: [] });
/** 当前版本的幽境三场 BOSS 名，只给场次下拉显示 */
const bossNames = ref<string[]>([]);
const loading = ref(true);
const failed = ref("");
/** 载入 / 上次保存时的整份账号；与它一致就不算改动 */
const savedJson = ref("");

const dirty = computed(() => !!cfg.value && JSON.stringify(cfg.value) !== savedJson.value);

shell.hold("account", { isDirty: () => dirty.value, save });

/**
 * 保存账号：提交队伍三格、活动日四段、卡片的 `rotation`、角色材料养成的 `Materials`
 * 与「其他」的备选副本 / 圣遗物分解 / 树脂通知。其余字段由脚本侧读盘后原样写回。
 */
async function save(): Promise<string | void> {
  const a = cfg.value;
  if (!a) return;
  const g = a.teams?.global ?? {};
  // `activity` / `other` 是派生字段：保存时折回账号里的四段与三个键
  const activity = activityToJson(a.activity ?? activityOfAccount(a));
  const other = otherToJson(a.other ?? otherOfAccount(a));
  const res = await request<{ ok: boolean; msg?: string }>("/account/save", {
    uid: a.uid,
    teams: {
      global: {
        combat: String(g.combat ?? ""),
        friendship: String(g.friendship ?? ""),
        strategy: String(g.strategy ?? "")
      }
    },
    rotation: a.rotation ?? [],
    materials: a.Materials ?? [],
    activity,
    other,
    plan: a.plan ?? planOf(a)
  });
  if (!res.ok) throw new Error(res.msg ?? "");
  savedJson.value = JSON.stringify(cfg.value);
  return res.msg;
}

async function loadInit(): Promise<void> {
  loading.value = true;
  failed.value = "";
  try {
    const res = await request<InitReply>("/panel/init");
    if (!res.ok) {
      failed.value = res.msg ?? "";
      return;
    }
    accounts.value = res.data.accounts ?? [];
    for (const [name, list] of Object.entries(res.data.sources ?? {})) registerSource(name, list);
    if (res.data.cardSources) cardSources.value = res.data.cardSources;
    bossNames.value = bossNamesOf(res.data.global, res.meta.version.active);
    const first = accounts.value[0]?.uid ?? "";
    if (first) await selectAccount(first);
  } catch (e) {
    failed.value = (e as Error).message;
  } finally {
    loading.value = false;
  }
}

/** 选中一个账号：读整份配置，队伍段归一后页面才有地方落笔 */
async function selectAccount(uid: string): Promise<void> {
  if (!uid) return;
  selectedUid.value = uid;
  loading.value = true;
  failed.value = "";
  try {
    const res = await request<AccountReply>("/account/load", { uid });
    if (!res.ok || !res.cfg) {
      failed.value = res.msg ?? "";
      cfg.value = null;
      return;
    }
    cfg.value = normalizeAccount(res.cfg);
    // 脚本侧回 null = 没有状态文件，界面显示「还没运行过」
    played.value = Array.isArray(res.played) ? res.played : null;
    // 刚读回来的就是盘上的值，没有未保存的改动
    savedJson.value = JSON.stringify(cfg.value);
    resetCards(cfg.value);
    shell.setStatus(TEXT.loaded(uid), "");
  } catch (e) {
    failed.value = (e as Error).message;
  } finally {
    loading.value = false;
  }
}

/** 新建：落盘 `config/{uid}.json`，把新账号补进左栏并切过去 */
async function createAccount(payload: { uid: string; name: string }): Promise<void> {
  const res = await request<CreateAccountReply>("/account/create", payload);
  if (!res.ok) throw new Error(res.msg ?? "");
  const meta = res.account ?? { uid: payload.uid, name: payload.name };
  if (!accounts.value.some((a) => a.uid === meta.uid)) {
    accounts.value = [...accounts.value, meta].sort((a, b) => (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0));
  }
  await selectAccount(meta.uid);
}

function setCfg(patch: Partial<AccountConfig>): void {
  const current = cfg.value;
  if (!current) return;
  cfg.value = { ...current, ...patch };
}

onMounted(() => {
  void loadInit();
});

// =====  左栏  =====
const creating = ref(false);
const draftName = ref(TEXT.newAccount.nameDefault);
const draftUid = ref("");

/** 只留数字并截到 UID 位数：UID 全数字，粘贴带空格或字母时直接剔掉 */
watch(draftUid, (v) => {
  const clean = v.replace(/\D/g, "").slice(0, TEXT.newAccount.uidLength);
  if (clean !== v) draftUid.value = clean;
});

/** 校验：返回第一条问题，全通过则空串 */
const newAccountProblem = computed(() => {
  if (!draftUid.value) return TEXT.newAccount.err.uidEmpty;
  if (draftUid.value.length !== TEXT.newAccount.uidLength) return TEXT.newAccount.err.uidShape;
  if (accounts.value.some((a) => a.uid === draftUid.value)) return TEXT.newAccount.err.uidTaken(draftUid.value);
  return "";
});

const newAccountName = computed(() => draftName.value.trim() || TEXT.newAccount.nameDefault);

function openNewAccount(): void {
  draftName.value = TEXT.newAccount.nameDefault;
  draftUid.value = "";
  creating.value = true;
}

async function submitNewAccount(): Promise<void> {
  if (newAccountProblem.value) return;
  creating.value = false;
  try {
    await createAccount({ uid: draftUid.value, name: newAccountName.value });
    shell.setStatus(TEXT.created(draftUid.value), "ok");
  } catch (e) {
    shell.setStatus((e as Error).message, "err");
  }
}

// =====  队伍  =====
/** 策略候选：文件被改名或删掉后，旧值仍看得见，不会静默变成空选项 */
const strategyOptions = computed<FieldOption[]>(() => {
  const base = sourceOptions("fightStrategies");
  const value = String(cfg.value?.teams?.global?.strategy ?? "").trim();
  if (!value || base.some((o) => o.value === value)) return base;
  return [...base, { value, label: value }];
});

function setTeam(field: keyof AccountTeam, value: string | number): void {
  const current = cfg.value;
  if (!current) return;
  const teams = current.teams ?? {};
  const global = teams.global ?? {};
  setCfg({ teams: { ...teams, global: { ...global, [field]: String(value) } } });
}

// =====  卡片列表  =====
/** 一张摆出来的卡：模板 + 自己那份值 + 战斗设置；uid 只给列表当 key */
interface CardInstance {
  uid: number;
  spec: AccountCardSpec;
  value: Record<string, string>;
  fight: FightSettings;
}

const rotationCards = reactive<CardInstance[]>([]);
const materialCards = reactive<CardInstance[]>([]);
let seq = 0;

function makeCard(seed: AccountCardSeed): CardInstance {
  const spec = SPECS[seed.kind];
  return { uid: ++seq, spec, value: { ...spec.value, ...seed.value }, fight: { ...seed.fight } };
}

/** 换账号时按读盘结果重建两张列表 */
function resetCards(a: AccountConfig): void {
  const rotation = cardsOfRotation(a.rotation ?? []).map(makeCard);
  const materials = cardsOfMaterials(a.Materials ?? [], cardSources.value.domains).map(makeCard);
  rotationCards.splice(0, rotationCards.length, ...rotation);
  materialCards.splice(0, materialCards.length, ...materials);
}

/** 把当前列表摊成纯数据交给账号：保存时按它写 `rotation` / `Materials` */
function seedsOf(list: CardInstance[]): AccountCardSeed[] {
  return list.map((c) => ({ kind: c.spec.kind, value: { ...c.value }, fight: { ...c.fight } }));
}

function snapshotRotation(): void {
  setCfg({ rotation: rotationOfCards(seedsOf(rotationCards)) });
}

function snapshotMaterials(): void {
  setCfg({ Materials: materialsOfCards(seedsOf(materialCards)) });
}

function addCard(list: CardInstance[], kind: AccountCardKind, snapshot: () => void): void {
  list.push(makeCard({ kind, value: SPECS[kind].value, fight: {} }));
  snapshot();
}

/** 上移 / 下移一格；到头就不动 */
function moveCard(list: CardInstance[], index: number, step: -1 | 1, snapshot: () => void): void {
  const to = index + step;
  if (to < 0 || to >= list.length) return;
  const [moved] = list.splice(index, 1);
  list.splice(to, 0, moved);
  snapshot();
}

function removeCard(list: CardInstance[], index: number, snapshot: () => void): void {
  list.splice(index, 1);
  snapshot();
}

function setCardValue(
  list: CardInstance[],
  index: number,
  fieldKey: string,
  value: string,
  snapshot: () => void
): void {
  const card = list[index];
  if (!card) return;
  const next: Record<string, string> = { ...card.value, [fieldKey]: value };
  if (card.spec.kind !== "leyline") settle(next, fieldKey, card.spec);
  card.value = next;
  snapshot();
}

// =====  卡片字段联动  =====
function toOption(value: string): FieldOption {
  return { value, label: value };
}

/** 国家排序照清单顺序；清单外的国家排最后，同国保持文件原序 */
function byCountryOrder(a: string, b: string): number {
  const order = cardSources.value.leylineCountries;
  const ia = order.indexOf(a);
  const ib = order.indexOf(b);
  if (ia < 0 && ib < 0) return 0;
  if (ia < 0) return 1;
  if (ib < 0) return -1;
  return ia - ib;
}

/** 卡片允许的秘境类型；模板没写 `types` 就是全库 */
function allowedDomains(spec: AccountCardSpec): CardDomain[] {
  const types = spec.types;
  return types && types.length
    ? cardSources.value.domains.filter((d) => types.includes(d.type))
    : cardSources.value.domains;
}

/** 国家候选：地脉花卡读清单本身；秘境卡只看已选类型下的本，一类都没选就退回卡片允许的那些类 */
function countryOptions(spec: AccountCardSpec, v: Record<string, string>): FieldOption[] {
  if (spec.kind === "leyline") return cardSources.value.leylineCountries.map(toOption);
  const kind = v.kind ?? "";
  const pool = kind ? cardSources.value.domains.filter((d) => d.type === kind) : allowedDomains(spec);
  const countries = [...new Set(pool.map((d) => d.country).filter(Boolean))].sort(byCountryOrder);
  return countries.map(toOption);
}

/** 秘境候选：先按已选类型、再按已选国家收窄；只列本名，产物在后面的材料框里选 */
function domainOptions(spec: AccountCardSpec, v: Record<string, string>): FieldOption[] {
  const kind = v.kind ?? "";
  const country = v.country ?? "";
  return allowedDomains(spec)
    .filter((d) => (!kind || d.type === kind) && (!country || d.country === country))
    .map((d) => toOption(d.name));
}

/** 当前选中的秘境；没选、库里查不到、或类型不在卡片允许范围时都是 undefined */
function selectedDomain(spec: AccountCardSpec, key: string): CardDomain | undefined {
  if (!key) return undefined;
  const hit = cardSources.value.domains.find((d) => d.name === key);
  if (!hit) return undefined;
  const types = spec.types;
  return types && !types.includes(hit.type) ? undefined : hit;
}

/**
 * 材料候选：秘境名定了才有。
 * 祝圣本两套圣遗物一起掉，不拆开选，拼成一条；其余本列该本的几份最高级材料。
 */
function materialOptions(spec: AccountCardSpec, v: Record<string, string>): FieldOption[] {
  const d = selectedDomain(spec, v.domain ?? "");
  if (!d) return [];
  if (d.type === "BlessDomain") {
    const joined = d.rewards.join("/");
    return joined ? [{ value: joined, label: joined }] : [];
  }
  return d.rewards.map(toOption);
}

/** 每个框的候选：按字段的 `source` 取库，静态表直接给 */
function optionsOf(spec: AccountCardSpec, v: Record<string, string>, field: AccountCardFieldSpec): FieldOption[] {
  if (field.source === "leylineTypes") return cardSources.value.leylineTypes.map(toOption);
  if (field.source === "leylineCountries") return countryOptions(spec, v);
  if (field.source === "domains") return domainOptions(spec, v);
  if (field.source === "materials") return materialOptions(spec, v);
  return field.options ?? [];
}

/**
 * 秘境类卡的联动：只在改完一个框之后收口，不负责发事件。
 * 选秘境把类型（没选时）与国家反填，祝圣本的可选材料只有拼好的那一条，直接填进去；
 * 换国家后，不匹配的秘境与材料会被清掉，免得留下矛盾组合。
 */
function settle(v: Record<string, string>, key: string, spec: AccountCardSpec): void {
  if (key === "domain") {
    const hit = selectedDomain(spec, v.domain ?? "");
    if (hit) {
      // 类型没选时按选中的本补上，免得材料条目的 kind 空着、执行端跳过
      if (!v.kind) v.kind = hit.type;
      if (hit.country) v.country = hit.country;
      v.material = hit.type === "BlessDomain" ? hit.rewards.join("/") : "";
    } else {
      v.material = "";
    }
    return;
  }
  // 换类型后国家可能不在新类型的候选里：先清掉，免得下拉显示一个不存在的值
  if (key === "kind" && v.country && !countryOptions(spec, v).some((o) => o.value === v.country)) {
    v.country = "";
  }
  if (v.domain && !domainOptions(spec, v).some((o) => o.value === v.domain)) {
    v.domain = "";
    v.material = "";
  }
  if (v.material && !materialOptions(spec, v).some((o) => o.value === v.material)) {
    v.material = "";
  }
}

// =====  活动日  =====
const activity = computed<ActivityState>(() => cfg.value?.activity ?? blankActivity());

function setActivity(next: ActivityState): void {
  setCfg({ activity: next });
}

function setActivityCard(key: AccountCardKind, fieldKey: string, value: string): void {
  const a = activity.value;
  const spec = SPECS[key];
  const next: Record<string, string> = { ...(a.cards[key] ?? {}), [fieldKey]: value };
  if (spec.kind !== "leyline") settle(next, fieldKey, spec);
  setActivity({ ...a, cards: { ...a.cards, [key]: next } });
}

function setFight(key: string, fight: FightSettings): void {
  const a = activity.value;
  setActivity({ ...a, fights: { ...a.fights, [key]: fight } });
}

function setBoss(value: string | number): void {
  const n = clampField(value, FIELD_RULE.boss);
  if (n !== null) setActivity({ ...activity.value, boss: n });
}

function setActivityMaterials(on: boolean): void {
  setActivity({ ...activity.value, materials: on });
}

/** 场次下拉：全局配了 BOSS 名就写「2·名字」，没配就只显示数字 */
const bossOptions = computed<FieldOption[]>(() =>
  rangeValues(FIELD_RULE.boss).map((n) => {
    const name = String(bossNames.value[n - 1] ?? "").trim();
    return { value: String(n), label: name ? `${n}·${name}` : String(n) };
  })
);

// =====  其他  =====
const other = computed<OtherState>(() => cfg.value?.other ?? blankOther());

function setOther(next: OtherState): void {
  setCfg({ other: next });
}

function setFallbackValue(fieldKey: string, value: string): void {
  const current = other.value;
  const spec = SPECS.fallback;
  const next: Record<string, string> = { ...current.card, [fieldKey]: value };
  if (spec.kind !== "leyline") settle(next, fieldKey, spec);
  setOther({ ...current, card: next });
}

function setSalvage(on: boolean): void {
  setOther({ ...other.value, salvage: on });
}

/** 星级手打的越界值当场夹回来 */
function setStar(value: string | number): void {
  const n = clampField(value, FIELD_RULE.maxStar);
  if (n !== null) setOther({ ...other.value, maxStar: n });
}

function setNotice(on: boolean): void {
  setOther({ ...other.value, notice: on });
}

// =====  培养计划  =====
const planValue = computed<PlanState>(() => planOf(cfg.value ?? undefined));

function setPlan(patch: Partial<PlanState>): void {
  setCfg({ plan: { ...planValue.value, ...patch } });
}

function setReserve(value: string | number): void {
  const n = clampField(value, FIELD_RULE.planReserve);
  if (n !== null) setPlan({ reservePercent: n });
}

// =====  战斗设置弹窗  =====
/** 弹窗对着哪张卡；只存位置，值在打开时取 */
type FightTarget =
  | { section: "rotation" | "materials"; index: number }
  | { section: "activity"; key: string }
  | { section: "fallback" };

const fightTarget = ref<FightTarget | null>(null);
const fightDraft = reactive({ combat: "", strategy: "" });

/** 弹窗里的策略候选：库里没有当前值时补一条，文件改名后旧值仍看得见 */
const fightStrategyOptions = computed<FieldOption[]>(() => {
  const base = sourceOptions("fightStrategies");
  const cur = fightDraft.strategy.trim();
  if (!cur || base.some((o) => o.value === cur)) return base;
  return [...base, { value: cur, label: cur }];
});

/** 只填一项算没填完：保存按钮置灰，值不回传；两项都空是清除配置，可以保存 */
const fightHalfFilled = computed(() => !!fightDraft.combat.trim() !== !!fightDraft.strategy.trim());

function openFight(target: FightTarget, current: FightSettings): void {
  fightTarget.value = target;
  fightDraft.combat = String(current.combat ?? "");
  fightDraft.strategy = String(current.strategy ?? "");
}

function saveFight(): void {
  const target = fightTarget.value;
  if (!target || fightHalfFilled.value) return;
  const fight: FightSettings = { combat: fightDraft.combat.trim(), strategy: fightDraft.strategy.trim() };
  fightTarget.value = null;
  if (target.section === "rotation" || target.section === "materials") {
    const list = target.section === "rotation" ? rotationCards : materialCards;
    const card = list[target.index];
    if (!card) return;
    card.fight = fight;
    if (target.section === "rotation") snapshotRotation();
    else snapshotMaterials();
    return;
  }
  if (target.section === "activity") {
    setFight(target.key, fight);
    return;
  }
  setOther({ ...other.value, fight: { ...fight } });
}

// =====  已打  =====
const playedLine = computed(() => playedText(played.value, cardSources.value.domains));

// =====  折算（账号文件 ↔ 界面状态）  =====
/** 卡片自己的战斗设置归一：只留非空的队伍与策略，整份空就是没配 */
function fightOf(v: unknown): FightSettings {
  const src = v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  const out: FightSettings = {};
  const combat = String(src.combat ?? "").trim();
  const strategy = String(src.strategy ?? "").trim();
  if (combat) out.combat = combat;
  if (strategy) out.strategy = strategy;
  return out;
}

/** 配好的判据：队伍与策略都填了。缺一项仍按未配置显示，按钮不变绿 */
function fightConfigured(fight: FightSettings | undefined): boolean {
  return !!(String(fight?.combat ?? "").trim() && String(fight?.strategy ?? "").trim());
}

function cardsOfRotation(rotation: RotationItem[]): AccountCardSeed[] {
  const out: AccountCardSeed[] = [];
  for (const r of rotation) {
    const kind = String(r.kind ?? "").trim();
    if (kind === "artifact") {
      const name = String(r.domain ?? "").trim();
      if (!name) continue;
      out.push({
        kind: "bless",
        value: {
          kind: "BlessDomain",
          country: String(r.country ?? "").trim(),
          domain: name,
          material: String(r.material ?? "").trim()
        },
        fight: fightOf(r.fight)
      });
      continue;
    }
    const flower = String(r.type ?? "").trim();
    if (kind === "leyline" || flower) {
      out.push({
        kind: "leyline",
        value: { flower, country: String(r.country ?? "").trim() },
        fight: fightOf(r.fight)
      });
    }
  }
  return out;
}

function rotationOfCards(cards: AccountCardSeed[]): RotationItem[] {
  const out: RotationItem[] = [];
  for (const c of cards) {
    if (c.kind === "bless") {
      const item: RotationItem = {
        kind: "artifact",
        domain: String(c.value.domain ?? "").trim(),
        country: String(c.value.country ?? "").trim(),
        material: String(c.value.material ?? "").trim()
      };
      const fight = fightOf(c.fight);
      if (fightConfigured(fight)) item.fight = fight;
      if (item.domain || item.country || item.material) out.push(item);
      continue;
    }
    const item: RotationItem = {
      kind: "leyline",
      type: String(c.value.flower ?? "").trim(),
      country: String(c.value.country ?? "").trim()
    };
    const fight = fightOf(c.fight);
    if (fightConfigured(fight)) item.fight = fight;
    if (item.type || item.country) out.push(item);
  }
  return out;
}

/** 卡片类型 ↔ 执行端的 `Materials.kind`：卡片用秘境类型，账号文件用天赋 / 武器 */
const GROWTH_KINDS: Record<string, string> = { MasteryDomain: "talent", ForgeryDomain: "weapon" };
const GROWTH_CARD_KINDS: Record<string, string> = { talent: "MasteryDomain", weapon: "ForgeryDomain" };

/**
 * 账号里的 `Materials` → 卡片初值：执行端只存 `kind`（天赋 / 武器）+ `material`，
 * 卡片按类型 / 国家 / 秘境 / 材料四格铺开。旧数据没有国家与本名时按材料名从秘境库补一次。
 */
function cardsOfMaterials(materials: PriorityItem[], domains: CardDomain[]): AccountCardSeed[] {
  const out: AccountCardSeed[] = [];
  for (const item of materials) {
    const kind = GROWTH_CARD_KINDS[String(item.kind ?? "").trim()] ?? "";
    const material = String(item.material ?? "").trim();
    let country = String(item.country ?? "").trim();
    let domain = String(item.domain ?? "").trim();
    if (material && (!country || !domain)) {
      const hit = domains.find((d) => d.rewards.includes(material) && d.type === kind);
      if (hit) {
        if (!country) country = hit.country;
        if (!domain) domain = hit.name;
      }
    }
    out.push({ kind: "material", value: { kind, country, domain, material }, fight: fightOf(item.fight) });
  }
  return out;
}

/** 卡片 → 账号里的 `Materials`：界面上的四格原样落盘，空行也留着（所见即所得） */
function materialsOfCards(cards: AccountCardSeed[]): PriorityItem[] {
  const out: PriorityItem[] = [];
  for (const c of cards) {
    if (c.kind !== "material") continue;
    const item: PriorityItem = {
      kind: GROWTH_KINDS[String(c.value.kind ?? "").trim()] ?? "",
      material: String(c.value.material ?? "").trim()
    };
    const country = String(c.value.country ?? "").trim();
    const domain = String(c.value.domain ?? "").trim();
    if (country) item.country = country;
    if (domain) item.domain = domain;
    const fight = fightOf(c.fight);
    if (fightConfigured(fight)) item.fight = fight;
    out.push(item);
  }
  return out;
}

/** 账号里的 `plan` → 界面状态：缺字段或非法值按规则展示缺省 */
function planOf(a: AccountConfig | undefined): PlanState {
  const p = a?.plan ?? {};
  return {
    on: p.on === true,
    preference: shownDomain(p.preference, PLAN_PREFERENCE),
    reservePercent: shownField(p.reservePercent, FIELD_RULE.planReserve)
  };
}

/** 一条已打记录的名字：圣遗物带国家与本名，地脉是花型·国家 */
function playedName(item: RotationItem, domains: CardDomain[]): string {
  if (String(item.kind ?? "").trim() === "artifact") {
    const name = String(item.domain ?? "").trim();
    if (!name) return TEXT.played.artifact;
    const country = domains.find((d) => d.name === name)?.country ?? "";
    return country ? `${TEXT.played.artifact}·${country}·${name}` : `${TEXT.played.artifact}·${name}`;
  }
  const type = String(item.type ?? "").trim() || TEXT.played.leyline;
  const country = String(item.country ?? "").trim();
  return country ? `${type}·${country}` : type;
}

/** 「本轮已打」那行的整句话；一条都没打时是空态说明 */
function playedText(items: RotationItem[] | null, domains: CardDomain[]): string {
  if (items === null) return TEXT.played.notRun;
  if (!items.length) return TEXT.played.empty;
  return `${TEXT.played.prefix}${items.map((item) => `【${playedName(item, domains)}】`).join("")}${TEXT.played.suffix}`;
}

/** 活动日安排的空状态：三张卡都是空框、没有战斗设置，幽境与取材料按展示缺省 */
function blankActivity(): ActivityState {
  return {
    cards: {
      leyline: { flower: "", country: "" },
      material: { kind: "", country: "", domain: "", material: "" },
      bless: { kind: "BlessDomain", country: "", domain: "", material: "" }
    },
    fights: { leyline: {}, material: {}, bless: {} },
    boss: FIELD_RULE.boss.fallback,
    materials: false
  };
}

/** 账号里的活动日四段 → 界面状态：缺的段落用空卡补上；幽境场次按规则取展示值 */
function activityOfAccount(a: AccountConfig): ActivityState {
  const out = blankActivity();
  const text = (v: unknown): string => String(v ?? "").trim();

  const l = a.leyline ?? {};
  out.cards.leyline = { flower: text(l.type), country: text(l.country) };

  const m = a.material ?? {};
  out.cards.material = { kind: text(m.type), country: text(m.country), domain: text(m.domain), material: text(m.material) };

  const art = a.artifact ?? {};
  out.cards.bless = { kind: "BlessDomain", country: text(art.country), domain: text(art.domain), material: text(art.material) };

  out.fights = { leyline: fightOf(l.fight), material: fightOf(m.fight), bless: fightOf(art.fight) };

  out.boss = shownField(a.stygian?.boss, FIELD_RULE.boss);
  out.materials = a.stygian?.materials === true;
  return out;
}

/** 界面状态 → 账号里的四段：界面看得见的值原样写进去；每段的 `fight` 两项都填好才挂上 */
function activityToJson(state: ActivityState): Record<string, unknown> {
  const card = (key: string): Record<string, string> => state.cards[key] ?? {};
  /** 一段目标：两项都填好才挂 `fight`，只填一项就不带这个键 */
  const withFight = (seg: Record<string, unknown>, key: string): Record<string, unknown> => {
    const fight = fightOf(state.fights?.[key]);
    if (fightConfigured(fight)) seg.fight = fight;
    return seg;
  };
  const l = card("leyline");
  const m = card("material");
  const b = card("bless");
  return {
    leyline: withFight({ type: l.flower ?? "", country: l.country ?? "" }, "leyline"),
    material: withFight(
      { type: m.kind ?? "", country: m.country ?? "", domain: m.domain ?? "", material: m.material ?? "" },
      "material"
    ),
    artifact: withFight({ country: b.country ?? "", domain: b.domain ?? "", material: b.material ?? "" }, "bless"),
    stygian: { boss: state.boss, materials: state.materials }
  };
}

/** 「其他」段的空状态：备选副本空卡、分解关、星级上限按展示缺省、不发通知 */
function blankOther(): OtherState {
  return {
    card: { kind: "BlessDomain", country: "", domain: "", material: "" },
    fight: {},
    salvage: false,
    maxStar: FIELD_RULE.maxStar.fallback,
    notice: false
  };
}

/** 账号里的 `fallback` / `salvage` / `resinAfterRun` → 界面状态；旧文件的星级字符串统一折成数字 */
function otherOfAccount(a: AccountConfig): OtherState {
  const out = blankOther();
  const text = (v: unknown): string => String(v ?? "").trim();

  const f = a.fallback ?? {};
  // 备选副本只打圣遗物本：类型恒为 BlessDomain，读盘时忽略文件里可能残留的其它类型
  out.card = { kind: "BlessDomain", country: text(f.country), domain: text(f.domain), material: text(f.material) };
  out.fight = fightOf(f.fight);

  // 只有明确写了 on: true 才算开：分解不可逆，缺字段、老文件都按不开
  out.salvage = a.salvage?.on === true;
  out.maxStar = shownField(a.salvage?.maxStar, FIELD_RULE.maxStar);
  out.notice = a.resinAfterRun === true;
  return out;
}

/** 界面状态 → 账号里的三个键：`fallback`（没选秘境就整段不写）、`salvage`、`resinAfterRun` */
function otherToJson(state: OtherState): Record<string, unknown> {
  const text = (v: unknown): string => String(v ?? "").trim();
  const out: Record<string, unknown> = {
    salvage: {
      on: state.salvage === true,
      maxStar: state.maxStar
    },
    resinAfterRun: state.notice === true
  };
  const domain = text(state.card?.domain);
  if (domain) {
    const fallback: Record<string, unknown> = {
      type: "BlessDomain",
      country: text(state.card?.country),
      domain,
      material: text(state.card?.material)
    };
    const fight = fightOf(state.fight);
    if (fightConfigured(fight)) fallback.fight = fight;
    out.fallback = fallback;
  }
  return out;
}

/** 把账号配置归一成页面能直接绑的形状：队伍三格必须是字符串，活动日 / 其他 / 计划折成派生字段 */
function normalizeAccount(a: AccountConfig): AccountConfig {
  const teams = a.teams && typeof a.teams === "object" ? { ...a.teams } : {};
  const g = teams.global && typeof teams.global === "object" ? teams.global : {};
  teams.global = {
    combat: String(g.combat ?? ""),
    friendship: String(g.friendship ?? ""),
    strategy: String(g.strategy ?? "")
  };
  return { ...a, teams, activity: activityOfAccount(a), other: otherOfAccount(a), plan: planOf(a) };
}

/** 幽境三场的 BOSS 名：版本号取首屏接口给当前版本，页面不判日期 */
function bossNamesOf(global: GlobalConfig, key: string): string[] {
  const b = global.versions?.[key]?.stygian?.bosses;
  return [String(b?.first ?? ""), String(b?.second ?? ""), String(b?.third ?? "")];
}
</script>

<template>
  <Stage>
    <template #side>
      <div class="side-title">{{ TEXT.side.title }}</div>
      <div class="side-list">
        <button
          v-for="a in accounts"
          :key="a.uid"
          class="side-item acct"
          :class="{ on: a.uid === selectedUid }"
          :title="`${a.name} ${a.uid}`"
          @click="selectAccount(a.uid)"
        >
          <span class="acct-name">{{ a.name }}</span>
          <span class="acct-uid">{{ a.uid }}</span>
        </button>
        <div v-if="!accounts.length && !loading" class="dim pad">{{ TEXT.side.empty }}</div>
      </div>
      <div class="side-foot">
        <button class="ghost side-add" @click="openNewAccount">{{ TEXT.side.add }}</button>
      </div>
    </template>

    <div v-if="loading" class="dim pad">{{ TEXT.loading }}</div>
    <div v-else-if="failed" class="banner err">{{ TEXT.loadFailed }}{{ failed }}</div>
    <div v-else-if="cfg" class="page">
      <div class="vhead">
        <b :style="{ fontSize: TEXT.header.size + 'px' }">{{ cfg.name }}</b>
        <span class="badge" :style="{ fontSize: TEXT.header.size - TEXT.header.badgeDrop + 'px' }">{{ cfg.uid }}</span>
      </div>

      <SectionHead :title="TEXT.team.section" />
      <Row
        :label="TEXT.team.combat"
        :value="cfg.teams?.global?.combat ?? ''"
        :width="TEXT.team.width"
        align="center"
        @update="(v) => setTeam('combat', v)"
      />
      <Row
        :label="TEXT.team.strategy"
        type="select"
        :options="strategyOptions"
        :value="cfg.teams?.global?.strategy ?? ''"
        :width="TEXT.team.width"
        align="center"
        @update="(v) => setTeam('strategy', v)"
      />
      <Row
        :label="TEXT.team.friendship"
        :value="cfg.teams?.global?.friendship ?? ''"
        :width="TEXT.team.width"
        align="center"
        @update="(v) => setTeam('friendship', v)"
      />

      <div class="task-cards">
        <SectionHead :title="TEXT.rotation.title" :desc="TEXT.rotation.desc" />

        <div v-for="(card, i) in rotationCards" :key="card.uid" class="task-card">
          <div class="card-head">
            <span class="idx" :style="{ width: TEXT.idxWidth + 'px' }">#{{ i + 1 }}</span>
            <span class="tag">{{ card.spec.name }}</span>
          </div>

          <div class="card-fields">
            <Cell
              v-for="field in card.spec.fields"
              :key="field.key"
              type="select"
              :allow-empty="!field.disabled"
              :align="field.align"
              :width="field.width"
              :disabled="field.disabled"
              :model-value="card.value[field.key] ?? ''"
              :options="optionsOf(card.spec, card.value, field)"
              :placeholder="field.placeholder"
              @update:model-value="(v) => setCardValue(rotationCards, i, field.key, String(v), snapshotRotation)"
            />
            <button
              class="card-fight"
              :class="{ ok: fightConfigured(card.fight) }"
              :title="fightConfigured(card.fight) ? TEXT.fight.tips.done : TEXT.fight.tips.none"
              @click="openFight({ section: 'rotation', index: i }, card.fight)"
            >
              {{ TEXT.fight.button }}
            </button>
          </div>

          <div class="card-ops">
            <button class="icon" :disabled="i === 0" :title="TEXT.ops.up" @click="moveCard(rotationCards, i, -1, snapshotRotation)">
              ↑
            </button>
            <button
              class="icon"
              :disabled="i === rotationCards.length - 1"
              :title="TEXT.ops.down"
              @click="moveCard(rotationCards, i, 1, snapshotRotation)"
            >
              ↓
            </button>
            <button class="icon" :title="TEXT.ops.remove" @click="removeCard(rotationCards, i, snapshotRotation)">×</button>
          </div>
        </div>

        <div class="card-adds">
          <button v-for="add in TEXT.rotation.adds" :key="add.kind" class="card-add" @click="addCard(rotationCards, add.kind, snapshotRotation)">
            {{ add.label }}
          </button>
        </div>

        <div class="card-played">{{ playedLine }}</div>
      </div>

      <div class="task-cards">
        <SectionHead :title="TEXT.materials.title" :desc="TEXT.materials.desc" />

        <div class="task-card">
          <div class="card-head"><span class="idx" :style="{ width: TEXT.idxWidth + 'px' }">#1</span></div>
          <label class="chk-line">
            <input
              type="checkbox"
              class="chk"
              :checked="planValue.on"
              @change="setPlan({ on: ($event.target as HTMLInputElement).checked })"
            />
            {{ TEXT.plan.onLabel }}
          </label>
          <Cell
            type="select"
            align="left"
            :model-value="planValue.preference"
            :label="TEXT.plan.preferenceLabel"
            :width="TEXT.plan.width"
            :options="TEXT.plan.preferences"
            @update:model-value="(v) => setPlan({ preference: String(v) })"
          />
          <Cell
            type="number"
            align="center"
            :model-value="planValue.reservePercent"
            :label="TEXT.plan.reserveLabel"
            :label-width="TEXT.plan.reserveLabelWidth"
            :min="FIELD_RULE.planReserve.min"
            :max="FIELD_RULE.planReserve.max"
            :step="FIELD_RULE.planReserve.step"
            :width="TEXT.plan.reserveWidth"
            :placeholder="TEXT.plan.reservePlaceholder"
            @update:model-value="setReserve"
          />
        </div>

        <div v-for="(card, i) in materialCards" :key="card.uid" class="task-card">
          <div class="card-head">
            <span class="idx" :style="{ width: TEXT.idxWidth + 'px' }">#{{ i + 2 }}</span>
            <span class="tag">{{ card.spec.name }}</span>
          </div>

          <div class="card-fields">
            <Cell
              v-for="field in card.spec.fields"
              :key="field.key"
              type="select"
              :allow-empty="!field.disabled"
              :align="field.align"
              :width="field.width"
              :disabled="field.disabled"
              :model-value="card.value[field.key] ?? ''"
              :options="optionsOf(card.spec, card.value, field)"
              :placeholder="field.placeholder"
              @update:model-value="(v) => setCardValue(materialCards, i, field.key, String(v), snapshotMaterials)"
            />
            <button
              class="card-fight"
              :class="{ ok: fightConfigured(card.fight) }"
              :title="fightConfigured(card.fight) ? TEXT.fight.tips.done : TEXT.fight.tips.none"
              @click="openFight({ section: 'materials', index: i }, card.fight)"
            >
              {{ TEXT.fight.button }}
            </button>
          </div>

          <div class="card-ops">
            <button class="icon" :disabled="i === 0" :title="TEXT.ops.up" @click="moveCard(materialCards, i, -1, snapshotMaterials)">
              ↑
            </button>
            <button
              class="icon"
              :disabled="i === materialCards.length - 1"
              :title="TEXT.ops.down"
              @click="moveCard(materialCards, i, 1, snapshotMaterials)"
            >
              ↓
            </button>
            <button class="icon" :title="TEXT.ops.remove" @click="removeCard(materialCards, i, snapshotMaterials)">×</button>
          </div>
        </div>

        <div class="card-adds">
          <button v-for="add in TEXT.materials.adds" :key="add.kind" class="card-add" @click="addCard(materialCards, add.kind, snapshotMaterials)">
            {{ add.label }}
          </button>
        </div>
      </div>

      <SectionHead :title="TEXT.activity.section" />

      <div v-for="item in ACTIVITY_CARDS" :key="item.key" class="task-card">
        <div class="card-head">
          <span class="idx" :style="{ width: TEXT.idxWidth + 'px' }">#{{ item.index }}</span>
          <span class="tag">{{ item.name }}</span>
        </div>
        <div class="card-fields">
          <Cell
            v-for="field in item.spec.fields"
            :key="field.key"
            type="select"
            :allow-empty="!field.disabled"
            :align="field.align"
            :width="field.width"
            :disabled="field.disabled"
            :model-value="(activity.cards[item.key] ?? {})[field.key] ?? ''"
            :options="optionsOf(item.spec, activity.cards[item.key] ?? {}, field)"
            :placeholder="field.placeholder"
            @update:model-value="(v) => setActivityCard(item.key, field.key, String(v))"
          />
          <button
            class="card-fight"
            :class="{ ok: fightConfigured(activity.fights[item.key]) }"
            :title="fightConfigured(activity.fights[item.key]) ? TEXT.fight.tips.done : TEXT.fight.tips.none"
            @click="openFight({ section: 'activity', key: item.key }, activity.fights[item.key] ?? {})"
          >
            {{ TEXT.fight.button }}
          </button>
        </div>
      </div>

      <div class="task-card">
        <div class="card-head">
          <span class="idx" :style="{ width: TEXT.idxWidth + 'px' }">#{{ TEXT.activity.stygianIndex }}</span>
          <span class="tag">{{ TEXT.activity.stygian }}</span>
        </div>
        <Cell
          type="select"
          align="left"
          :model-value="String(activity.boss)"
          :width="TEXT.activity.bossWidth"
          :options="bossOptions"
          :placeholder="TEXT.activity.bossPlaceholder"
          @update:model-value="setBoss"
        />
        <label class="chk-line">
          <input
            type="checkbox"
            class="chk"
            :checked="activity.materials"
            @change="setActivityMaterials(($event.target as HTMLInputElement).checked)"
          />
          {{ TEXT.activity.materialsNote }}
        </label>
      </div>

      <SectionHead :title="TEXT.other.section" :desc="TEXT.other.desc" />

      <div class="task-card">
        <div class="card-head">
          <span class="idx" :style="{ width: TEXT.idxWidth + 'px' }">#1</span>
          <span class="tag">{{ TEXT.other.card }}</span>
        </div>
        <div class="card-fields">
          <Cell
            v-for="field in SPECS.fallback.fields"
            :key="field.key"
            type="select"
            :allow-empty="!field.disabled"
            :align="field.align"
            :width="field.width"
            :disabled="field.disabled"
            :model-value="other.card[field.key] ?? ''"
            :options="optionsOf(SPECS.fallback, other.card, field)"
            :placeholder="field.placeholder"
            @update:model-value="(v) => setFallbackValue(field.key, String(v))"
          />
          <button
            class="card-fight"
            :class="{ ok: fightConfigured(other.fight) }"
            :title="fightConfigured(other.fight) ? TEXT.fight.tips.done : TEXT.fight.tips.none"
            @click="openFight({ section: 'fallback' }, other.fight)"
          >
            {{ TEXT.fight.button }}
          </button>
        </div>
      </div>

      <div class="task-card">
        <div class="card-head"><span class="idx" :style="{ width: TEXT.idxWidth + 'px' }">#2</span></div>
        <label class="chk-line">
          <input type="checkbox" class="chk" :checked="other.salvage" @change="setSalvage(($event.target as HTMLInputElement).checked)" />
          {{ TEXT.other.salvage }}
        </label>
        <Cell
          type="number"
          align="center"
          :model-value="other.maxStar"
          :label="TEXT.other.salvageStar"
          :min="FIELD_RULE.maxStar.min"
          :max="FIELD_RULE.maxStar.max"
          :width="TEXT.other.starWidth"
          :placeholder="TEXT.other.starPlaceholder"
          @update:model-value="setStar"
        />
      </div>

      <div class="task-card">
        <div class="card-head"><span class="idx" :style="{ width: TEXT.idxWidth + 'px' }">#3</span></div>
        <label class="chk-line">
          <input type="checkbox" class="chk" :checked="other.notice" @change="setNotice(($event.target as HTMLInputElement).checked)" />
          {{ TEXT.other.notice }}
        </label>
      </div>
    </div>
    <div v-else class="dim pad">{{ TEXT.side.empty }}</div>

    <template #dialogs>
      <Dialog
        v-if="creating"
        :title="TEXT.newAccount.title"
        :hint="newAccountProblem || TEXT.newAccount.hint"
        :err="!!newAccountProblem"
        focus-in
        @cancel="creating = false"
      >
        <div class="dlg-row">
          <span class="dlg-label" :style="{ width: TEXT.newAccount.labelWidth + 'px' }">{{ TEXT.newAccount.nameLabel }}</span>
          <Cell v-model="draftName" immediate :width="TEXT.newAccount.width" align="center" :placeholder="TEXT.newAccount.nameDefault" />
        </div>
        <div class="dlg-row dlg-main">
          <span class="dlg-label" :style="{ width: TEXT.newAccount.labelWidth + 'px' }">{{ TEXT.newAccount.uidLabel }}</span>
          <Cell
            v-model="draftUid"
            immediate
            :width="TEXT.newAccount.width"
            align="center"
            :max-length="TEXT.newAccount.uidLength"
            :placeholder="TEXT.newAccount.uidPlaceholder"
          />
        </div>
        <template #foot>
          <button class="ghost" @click="creating = false">{{ TEXT.newAccount.buttons.cancel }}</button>
          <button class="primary" :disabled="!!newAccountProblem" @click="submitNewAccount">{{ TEXT.newAccount.buttons.submit }}</button>
        </template>
      </Dialog>

      <Dialog
        v-if="fightTarget"
        :title="TEXT.fight.title"
        :hint="TEXT.fight.hint"
        :err="fightHalfFilled"
        focus-in
        @cancel="fightTarget = null"
      >
        <div class="dlg-row dlg-main">
          <span class="dlg-label" :style="{ width: TEXT.fight.labelWidth + 'px' }">{{ TEXT.fight.combatLabel }}</span>
          <Cell v-model="fightDraft.combat" immediate :width="TEXT.fight.width" align="center" :placeholder="TEXT.fight.combatPlaceholder" />
        </div>
        <div class="dlg-row">
          <span class="dlg-label" :style="{ width: TEXT.fight.labelWidth + 'px' }">{{ TEXT.fight.strategyLabel }}</span>
          <Cell
            v-model="fightDraft.strategy"
            type="select"
            allow-empty
            :width="TEXT.fight.width"
            align="center"
            :options="fightStrategyOptions"
            :placeholder="TEXT.fight.strategyPlaceholder"
          />
        </div>
        <template #foot>
          <button class="ghost" @click="fightTarget = null">{{ TEXT.fight.buttons.cancel }}</button>
          <button class="primary" :disabled="fightHalfFilled" @click="saveFight">{{ TEXT.fight.buttons.save }}</button>
        </template>
      </Dialog>
    </template>
  </Stage>
</template>
