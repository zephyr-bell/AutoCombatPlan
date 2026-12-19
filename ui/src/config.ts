/**
 * config.ts — 三份配置的唯一形状来源：全局 `_global.json`、账号 `{uid}.json`、数据库 `options.json`，
 * 外加字段框的选项注册表。对外：页面与脚本侧都从这里取类型，字段候选走 registerSource / sourceOptions。
 */

// =====  日期  =====

/** `YYYY-MM-DD`；未填为空串 */
export type DateStr = string;

/** 一段日期；`from` 含当日，`to` 是关闭日、不含当天（游戏日 04:00 换日，见 `docs/rules.md`） */
export interface Period {
  from: DateStr;
  to: DateStr;
}

/** 限时全开的一段：日期 + 这一段是否启用 */
export interface OpenPeriod extends Period {
  enabled: boolean;
}

// =====  任务  =====

/** 双倍对应的四类材料本 */
export type DoubleId = "leyline" | "weapon" | "talent" | "artifact";

/** 一类双倍的配置；`periods` 为空数组表示不限日期 */
export interface DoubleSlot {
  enabled: boolean;
  daily: boolean;
  rounds: number;
  periods: Period[];
}

/** 幽境三场的 BOSS 名；留空表示这一场不打 */
export interface StygianBosses {
  first: string;
  second: string;
  third: string;
}

export interface Stygian {
  enabled: boolean;
  daily: boolean;
  periods: Period[];
  bosses: StygianBosses;
}

/** 一个版本的完整配置 */
export interface Version {
  periods: Period[];
  doubles: Record<DoubleId, DoubleSlot>;
  stygian: Stygian;
  open: { periods: OpenPeriod[] };
}

/** 任务行当前显示的值：日期段取第一段，开关与次数平铺 */
export interface RowValue {
  from: string;
  to: string;
  enabled: boolean;
  daily: boolean;
  rounds: number;
}

// =====  全局  =====

export type Theme = "light" | "dark";

/** `config/_global.json` 的整体形状 */
export interface GlobalConfig {
  activeVersion: string;
  versions: Record<string, Version>;
  ui?: { theme?: Theme };
}

// =====  账号  =====

/** 一支队伍的三个名字；空串表示没填，执行端按场景回落 */
export interface AccountTeam {
  combat?: string;
  friendship?: string;
  strategy?: string;
}

/** 一张卡自己的战斗设置：队伍 + 策略都填才算配好，空串表示沿用默认队伍配置 */
export interface FightSettings {
  /** 战斗队伍名 */
  combat?: string;
  /** 战斗策略文件名 */
  strategy?: string;
}

/** 培养计划刷取：开关 + 刷取偏好（适中 / 充分）+ 合成收益预留率 */
export interface PlanSettings {
  /** 是否启用培养计划刷取；缺字段按不启用 */
  on?: boolean;
  /** 刷取偏好的值；允许值与缺省见 `PLAN_PREFERENCE` */
  preference?: string;
  /** 合成收益预留率（%）；范围与展示缺省见 `FIELD_RULE.planReserve` */
  reservePercent?: number;
}

/** 培养计划刷取那行的当前值（界面态） */
export interface PlanState {
  /** 是否启用 */
  on: boolean;
  /** 刷取偏好；允许值见 `PLAN_PREFERENCE` */
  preference: string;
  /** 合成收益预留率（%）；范围见 `FIELD_RULE.planReserve` */
  reservePercent: number;
}

/** 一个账号的配置；界面读 `uid`、`name`、活动日四段、`Materials` 与 `rotation`，写队伍三格与它们 */
export interface AccountConfig {
  uid: string;
  name?: string;
  /** 队伍：`global` 是默认行，其余场景行原样留在对象里（个人页只编辑 global） */
  teams?: Record<string, AccountTeam | undefined>;
  /** 地脉移涌：双倍日打哪种花 */
  leyline?: LeylineTarget;
  /** 盛材移涌：双倍日打哪个材料本（只到天赋 / 武器两类） */
  material?: DomainTarget;
  /** 祝圣移涌：双倍日打哪个祝圣本 */
  artifact?: DomainTarget;
  /** 幽境危战：场次与「开放时是否取武器 / 天赋素材」 */
  stygian?: StygianTarget;
  /** 角色养成材料：角色材料养成段的卡就是它，顺序即优先；旧文件里可能没有这一段 */
  Materials?: PriorityItem[];
  /** 轮换列表（日常体力消耗的卡就是它）；旧文件里可能没有这一段 */
  rotation?: RotationItem[];
  /** 备选副本：地脉 / 幽境已执行后还有树脂时用来清空；只认圣遗物本，`type` 恒为 `BlessDomain`。没选秘境时整个键不存在 */
  fallback?: DomainTarget;
  /** 圣遗物分解：开关与星级上限 */
  salvage?: SalvageSettings;
  /** 结束后是否把树脂读数写进通知；缺字段按不发（读数照样记录） */
  resinAfterRun?: boolean;
  /** 培养计划刷取：开关与刷取偏好 */
  plan?: PlanSettings;
  /** 「其他」段的派生状态：读盘时从 `fallback / salvage / resinAfterRun` 折出来，账号文件里不存这个键 */
  other?: OtherState;
  /** 活动日安排的派生状态：读盘时从 `leyline / material / artifact / stygian` 四段折出来，账号文件里不存这个键 */
  activity?: ActivityState;
}

/**
 * 一条角色养成材料。执行端只认 `kind`（天赋 / 武器）与 `material`（材料名），
 * 面板额外存 `country` / `domain`，让卡片重开时不用按材料名反查秘境库。
 */
export interface PriorityItem {
  /** `talent`（天赋）/ `weapon`（武器）；空串是还没选类型的占位行 */
  kind?: string;
  /** 材料名；空串是还没选材料的占位行 */
  material?: string;
  /** 所属国家；旧数据没有，面板读到旧数据时按材料名补 */
  country?: string;
  /** 秘境本名；旧数据没有，面板读到旧数据时按材料名补 */
  domain?: string;
  /** 这张卡的战斗设置；没有就是沿用默认队伍配置 */
  fight?: FightSettings;
}

/** 地脉移涌：花型 + 国家 */
export interface LeylineTarget {
  /** 花型，取自 `leylineTypes` */
  type?: string;
  /** 国家，取自 `leylineCountries` */
  country?: string;
  /** 活动日这张卡的战斗设置；没有就是沿用默认队伍配置 */
  fight?: FightSettings;
}

/**
 * 秘境类目标（盛材移涌 / 祝圣移涌 / 备选副本）：界面上的四个框原样存进来。
 * 盛材移涌的类型是天赋 / 武器本，祝圣移涌与备选副本固定 `BlessDomain`。
 */
export interface DomainTarget {
  /** 秘境类型（`MasteryDomain` / `ForgeryDomain` / `BlessDomain`） */
  type?: string;
  /** 国家 */
  country?: string;
  /** 秘境本名 */
  domain?: string;
  /** 材料框里那串产物（祝圣本是 `圣遗物A/圣遗物B`） */
  material?: string;
  /** 活动日这张卡的战斗设置；没有就是沿用默认队伍配置 */
  fight?: FightSettings;
}

/** 圣遗物分解：开关 + 星级上限 */
export interface SalvageSettings {
  /** 是否启用分解；缺字段按不启用（分解不可逆，新号不默认拆） */
  on?: boolean;
  /** 分解星级上限；范围见 `FIELD_RULE.maxStar`；旧文件里是字符串，读的时候都归一成数字 */
  maxStar?: string | number;
}

/** 「其他」段整段的界面状态：备选副本卡、圣遗物分解与结束后的树脂通知 */
export interface OtherState {
  /** 备选副本卡的值，键同个人页 `SPECS.fallback` 的字段 */
  card: Record<string, string>;
  /** 这张卡的战斗设置；空对象就是沿用默认队伍配置 */
  fight: FightSettings;
  /** 是否启用圣遗物分解 */
  salvage: boolean;
  /** 分解星级上限；范围见 `FIELD_RULE.maxStar` */
  maxStar: number;
  /** 结束后是否把树脂读数写进通知；不勾也记录读数，只是不发这条通知 */
  notice: boolean;
}

/** 幽境危战：场次 + 开放时是否顺路取材料 */
export interface StygianTarget {
  /** 打第几场；范围见 `FIELD_RULE.boss` */
  boss?: number;
  /** 开放时是否获取武器素材 / 天赋素材 */
  materials?: boolean;
}

/** 活动日安排整段的界面状态：三张卡的框值、战斗设置与幽境那一行 */
export interface ActivityState {
  /** 三张卡的值，键即行 key：`leyline`（地脉移涌）/ `material`（盛材移涌）/ `bless`（祝圣移涌） */
  cards: Record<string, Record<string, string>>;
  /** 三张卡各自的战斗设置，键同行 key；没有就是沿用默认队伍配置 */
  fights: Record<string, FightSettings>;
  /** 幽境打第几场；范围见 `FIELD_RULE.boss` */
  boss: number;
  /** 幽境开放时是否获取武器素材 / 天赋素材 */
  materials: boolean;
}

/**
 * 一个轮换条目，执行端按顺序一天取一条。
 * 地脉条目落 `type`（花型）+ `country`；圣遗物条目落 `domain`（本名）+ `country` + `material`。
 * 界面上看得见的都存进来，读的时候不再靠秘境库倒查。
 */
export interface RotationItem {
  /** `leyline`（地脉花）/ `artifact`（圣遗物）；旧文件里可能缺 */
  kind?: string;
  /** 地脉条目：花型 */
  type?: string;
  /** 国家：地脉条目用它，圣遗物条目也存一份，省得按本名反查 */
  country?: string;
  /** 圣遗物条目：秘境本名 */
  domain?: string;
  /** 圣遗物条目：材料框里那串产物（`圣遗物A/圣遗物B`） */
  material?: string;
  /** 这张卡的战斗设置；没有就是沿用默认队伍配置 */
  fight?: FightSettings;
}

/** 左栏账号项：只要够列表显示 */
export interface AccountMeta {
  uid: string;
  name: string;
}

// =====  任务卡  =====

/** 一条秘境（带产物）：卡片的下拉候选来源，材料框也从它的产物里铺 */
export interface CardDomain {
  type: DomainType;
  name: string;
  /** 所属国家；秘境卡选中国只收窄候选，不写进配置 */
  country: string;
  /** 产物；天赋 / 武器本的库里只存最高级材料，祝圣本是两套圣遗物 */
  rewards: string[];
}

/** 个人配置页卡片的候选清单；无库时三份都是空数组，界面只显示空下拉 */
export interface CardSources {
  leylineTypes: string[];
  leylineCountries: string[];
  domains: CardDomain[];
}

/** 卡片的种类；每类一套模板，新增按钮与活动日各行都按 kind 取 */
export type AccountCardKind = "leyline" | "bless" | "material" | "fallback";

/** 卡片上的一个下拉框：候选来自库（source）或写死的表（options） */
export interface AccountCardFieldSpec {
  /** 值名（flower / country / kind / domain / material），同一张卡内唯一 */
  key: string;
  /** 框宽（px） */
  width: number;
  /** 动态候选：两张清单、秘境库、秘境库的产物 */
  source?: "leylineTypes" | "leylineCountries" | "domains" | "materials";
  /** 静态候选（如固定为祝圣秘境的那一格）；给了 `source` 就不用它 */
  options?: FieldOption[];
  /** 框内提示；留空时是空框 */
  placeholder?: string;
  /** 框内文字对齐：左 / 居中；每格都要写明，不靠组件的默认值 */
  align: "left" | "center";
  /** 只读：值由模板定死，界面上看得见改不了（祝圣秘境的类型格） */
  disabled?: boolean;
}

/** 一张任务卡的模板；值只是初值，每张卡各存一份，保存账号不带它们 */
export interface AccountCardSpec {
  /** 卡片种类 */
  kind: AccountCardKind;
  /** 卡头类型名 */
  name: string;
  /** 允许的秘境类型；给了就限制国家 / 秘境候选，类型未选时也不漏出别的类 */
  types?: DomainType[];
  /** 下拉框表，按显示顺序铺 */
  fields: AccountCardFieldSpec[];
  /** 各字段的初值，键同 `fields[].key` */
  value: Record<string, string>;
}

/** 一张摆出来的卡的初值：模板 kind + 那份值 + 这张卡自己的战斗设置 */
export interface AccountCardSeed {
  kind: AccountCardKind;
  value: Record<string, string>;
  /** 队伍与策略都填才算配好；空对象就是沿用默认队伍配置 */
  fight: FightSettings;
}

// =====  数据库  =====

/** 秘境的三类；值即 options.json 的 `type` */
export type DomainType = "MasteryDomain" | "ForgeryDomain" | "BlessDomain";

/** 材料本的三个开放组号；组号也是全开时在秘境界面选第几项 */
export type GroupKey = "1" | "2" | "3";

/** 材料本的组号 → 材料名；没有配的组不出现 */
export interface DomainGroups {
  "1"?: string;
  "2"?: string;
  "3"?: string;
}

/** 一条秘境；祝圣本没有 `groups` */
export interface Domain {
  type: DomainType;
  name: string;
  country: string;
  rewards: string[];
  groups?: DomainGroups;
}

/** 地脉花的两份清单 */
export interface DatabaseOptions {
  leylineTypes: string[];
  leylineCountries: string[];
}

/** 数据库页的整份数据；`groupDays` 是固定排班表，页面不编辑，保存时原样保留 */
export interface DatabaseConfig {
  options: DatabaseOptions;
  domains: Domain[];
}

// =====  字段框  =====

export type FieldType = "text" | "number" | "date" | "select";

/** 下拉项：字符串与 `{value,label}` 两种写法都收 */
export interface FieldOption {
  value: string;
  label: string;
}

/** 名字 → 选项表；`/panel/init` 回包里的 `sources` 灌进来 */
const registry = new Map<string, FieldOption[]>();

/**
 * 登记一份下拉候选
 * @param name 库名，页面里用 `sourceOptions(name)` 读取
 * @param list 候选；字符串与对象两种写法都收
 */
export function registerSource(name: string, list: ReadonlyArray<string | FieldOption>): void {
  registry.set(name, normalizeOptions(list));
}

/**
 * 读一份下拉候选
 * @param name 库名；不给或没登记过就是空数组
 * @returns 候选表
 */
export function sourceOptions(name?: string): FieldOption[] {
  if (!name) return [];
  return registry.get(name) ?? [];
}

/**
 * 两种写法归一成 FieldOption；不去重，调用方给什么就是什么
 * @param list 候选
 * @returns 归一后的候选
 */
export function normalizeOptions(list: ReadonlyArray<string | FieldOption> = []): FieldOption[] {
  return list.map((it) => (typeof it === "string" ? { value: it, label: it } : { value: it.value, label: it.label }));
}

// =====  字段规则  =====
// 职责：字段的取值范围、固定域与展示缺省；界面只从这里取值，不在页面里另写数值
// 边界：fallback 只用于面板展示，不写回盘，也不做执行端兜底

/** 数值字段的规则：范围、步长与展示缺省 */
export interface FieldRange {
  min: number;
  max: number;
  step: number;
  /** 面板展示缺省：值缺失或越界时显示这一项 */
  fallback: number;
}

/** 固定域字段的规则：允许值与展示缺省 */
export interface FieldDomain {
  values: readonly string[];
  fallback: string;
}

/** 各数值字段的范围 */
export const FIELD_RULE = {
  /** 培养计划合成收益预留率（%） */
  planReserve: { min: 0, max: 20, step: 1, fallback: 10 },
  /** 圣遗物分解星级上限 */
  maxStar: { min: 1, max: 4, step: 1, fallback: 4 },
  /** 幽境危战场次 */
  boss: { min: 1, max: 3, step: 1, fallback: 1 },
  /** 双倍移涌的轮数 */
  rounds: { min: 1, max: 5, step: 1, fallback: 3 }
} as const satisfies Record<string, FieldRange>;

/** 刷取偏好：适量 / 充分 */
export const PLAN_PREFERENCE: FieldDomain = {
  values: ["moderate", "full"],
  fallback: "moderate"
};

/** UID 位数 */
export const UID_LEN = 9;

/** 材料本三个开放组号；组号也是全开时在秘境界面选第几项 */
export const GROUP_KEYS: readonly GroupKey[] = ["1", "2", "3"];

/**
 * 展示值：缺失、非数或越界就显示 fallback，合法则取整。
 * 这是 fallback 的唯一消费点，只在把账号折算成界面状态时用。
 */
export function shownField(v: unknown, rule: FieldRange): number {
  const n = Number(v);
  if (v === null || v === undefined || v === "" || !Number.isFinite(n)) return rule.fallback;
  if (n < rule.min || n > rule.max) return rule.fallback;
  return Math.trunc(n);
}

/** 输入夹取：取整并收进范围；不是数字时返回 null，由调用方保持原值 */
export function clampField(v: unknown, rule: FieldRange): number | null {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.min(rule.max, Math.max(rule.min, Math.trunc(n)));
}

/** 固定域的展示值：不在允许值里就显示 fallback */
export function shownDomain(v: unknown, rule: FieldDomain): string {
  const s = String(v);
  return rule.values.includes(s) ? s : rule.fallback;
}

/** 数值字段的文本范围，如 `0-20` */
export function rangeLabel(rule: FieldRange): string {
  return `${rule.min}-${rule.max}`;
}

/** 数值字段的全部可选值，如 `[1, 2, 3]` */
export function rangeValues(rule: FieldRange): number[] {
  const out: number[] = [];
  for (let n = rule.min; n <= rule.max; n += rule.step) out.push(n);
  return out;
}
