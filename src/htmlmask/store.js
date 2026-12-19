/**
 * store.js — 面板侧的配置读写
 *
 * 单元顺序：
 *   常量       路径、主题白名单、UID 位数与组键
 *   整份读取   readGlobal   读 config/_global.json
 *   单个版本   saveVersion  只把当前选中的版本写回同一个文件
 *   主题       readTheme    读 ui.theme
 *   账号       listAccounts / readAccount / createAccount / saveAccount
 *   轮换状态   readPlayed   读 `{uid}.state.json` 的本轮已打列表
 *   数据库     readDatabase / saveDatabase
 *   卡片       readCardSources 个人页卡片的候选，由数据库折算
 *   策略       listFightStrategies 扫 User\AutoFight 的策略文件名
 *   文件       readJson / writeJson
 */

// =====  常量  =====
// 职责：路径、主题白名单、UID 位数与组键
// 返回：纯数据
// 边界：不含运行期状态
const GLOBAL_FILE = "config/_global.json";
const CONFIG_DIR = "config";
const OPTIONS_FILE = "assets/options.json";
const THEMES = ["light", "dark"];
const FALLBACK = "light";
/** UID 的位数：游戏里是 9 位纯数字 */
const UID_LEN = 9;
const UID_RE = new RegExp(`^\\d{${UID_LEN}}$`);
/** 材料本的开放组键：组号既是第几份材料，也是全开时选第几项 */
const GROUP_KEYS = ["1", "2", "3"];

// =====  整份读取  =====
// 职责：读 config/_global.json 整份
// 返回：配置对象
// 边界：不清洗、不迁移、不补默认值，结构坏就报错
/**
 * 读 config/_global.json 整份
 * @//returns/{object} 全局配置
 */
export function readGlobal() {
  return readJson(GLOBAL_FILE, "全局配置");
}

// =====  单个版本  =====
// 职责：读盘 → 只替换当前选中的那个版本 → 写回；其它版本与字段保持磁盘原样
// 返回：写入的路径
// 边界：只校验形状，不逐字段校验；不认识的键不写
/**
 * 只把当前选中的版本写回同一个文件
 * @//param/{string} key 版本号
 * @//param/{object} version 该版本的完整配置
 * @//param/{string} activeVersion 要记成默认的版本号
 * @//param/{string} theme `light` / `dark`
 * @//returns/{string} 写入的路径
 */
export function saveVersion(key, version, activeVersion, theme) {
  const cfg = readGlobal();
  if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) throw new Error("全局配置不是对象，拒绝写入");
  if (!cfg.versions || typeof cfg.versions !== "object" || Array.isArray(cfg.versions)) {
    throw new Error("配置里没有 versions，拒绝写入");
  }
  cfg.versions[key] = version;
  if (activeVersion) cfg.activeVersion = activeVersion;
  cfg.ui = { ...(cfg.ui || {}), theme };
  return writeJson(GLOBAL_FILE, cfg);
}

// =====  主题  =====
// 职责：读 ui.theme，缺字段或非法值回落 light
// 返回：light / dark
// 边界：只读不写，写盘统一走 saveVersion
/**
 * 读 ui.theme
 * @//param/{object} [cfg] 全局配置；不给就读一次盘
 * @//returns/{string} `light` / `dark`
 */
export function readTheme(cfg = readGlobal()) {
  const theme = cfg?.ui?.theme;
  return THEMES.includes(theme) ? theme : FALLBACK;
}

// =====  账号  =====
// 职责：列账号、读一个账号
// 返回：`{ uid, name }` 列表 / 整份账号对象
// 边界：只读不写；不迁移旧形状，账号里有什么就回什么

/**
 * `config/` 下的纯数字账号文件：排除 `_global` / `_default` 与 `.state.json`。
 * @//returns/{Array<{uid: string, name: string}>} 按 UID 排序的账号表
 */
export function listAccounts() {
  const arr = Array.from(file.readPathSync(CONFIG_DIR));
  const out = [];
  for (const p of arr) {
    const base = String(p).replace(/\\/g, "/").split("/").pop();
    if (!/\.json$/i.test(base)) continue;
    const uid = base.replace(/\.json$/i, "");
    if (!UID_RE.test(uid)) continue;
    out.push({ uid, name: readName(uid) });
  }
  out.sort((a, b) => (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0));
  return out;
}

/**
 * 读一个账号的整份配置；文件不存在就报错，不造默认值。
 * @//param/{string} uid 账号 UID
 * @//returns/{object} 账号对象，`uid` 以参数为准
 */
export function readAccount(uid) {
  if (!UID_RE.test(String(uid || ""))) throw new Error(`UID 不合法：${uid}`);
  const cfg = readJson(`${CONFIG_DIR}/${uid}.json`, "账号配置");
  return { ...cfg, uid: String(uid) };
}

/** 账号昵称：读不到就空串，不因为昵称坏了挡住整个列表 */
function readName(uid) {
  try {
    const cfg = readJson(`${CONFIG_DIR}/${uid}.json`, "账号配置");
    return String(cfg?.name ?? "");
  } catch (e) {
    return "";
  }
}

/**
 * 新建账号：写 `{ uid, name, plan }`，计划初值默认关闭、适量刷取、预留率 10%。
 * @//param/{string} uid 9 位纯数字 UID
 * @//param/{string} name 昵称
 * @//returns/{{path: string, account: {uid: string, name: string}}}
 */
export function createAccount(uid, name) {
  const id = String(uid || "").trim();
  if (!UID_RE.test(id)) throw new Error(`UID 要 ${UID_LEN} 位数字：${uid}`);
  if (accountExists(id)) throw new Error(`账号 ${id} 已存在`);
  const nickname = String(name || "").trim();
  const path = writeJson(`${CONFIG_DIR}/${id}.json`, {
    uid: id,
    name: nickname,
    plan: { on: false, preference: "moderate", reservePercent: 10 }
  });
  return { path, account: { uid: id, name: nickname } };
}

/** 账号文件是否已在盘上 */
function accountExists(uid) {
  return fileExists(`${CONFIG_DIR}/${uid}.json`);
}

/**
 * 保存账号：读整份 → 只替换 `teams.global` 三格、`rotation`、`Materials` 与活动日四段 → 写回，其余字段原样保留。
 * @//param/{string} uid 数字 UID
 * @//param/{object} teams `{ global: { combat, friendship, strategy } }`
 * @//param/{object[]} rotation 轮换条目数组，界面上的值原样写进去（每条可带 `fight`）
 * @//param/{object[]} materials 角色养成材料数组，`kind` 只到 talent / weapon（每条可带 `fight`）
 * @//param/{object} activity `{ leyline, material, artifact, stygian }` 四段（前三段可带 `fight`）
 * @//param/{object} other `{ fallback?, salvage: { on, maxStar }, resinAfterRun }`；备选副本没选秘境时不带 `fallback`
 * @//param/{object} plan `{ on, preference, reservePercent }`，培养计划刷取；偏好只认 `moderate` / `full`
 * @//returns/{string} 写入的路径
 */
export function saveAccount(uid, teams, rotation, materials, activity, other, plan) {
  const id = String(uid || "").trim();
  const cfg = readAccount(id);
  const rest = cfg.teams ?? {};
  cfg.teams = { ...rest, global: teamOf(teams.global) };
  cfg.rotation = rotationOf(rotation);
  cfg.Materials = priorityOf(materials);
  cfg.leyline = targetOf(activity.leyline);
  cfg.material = targetOf(activity.material);
  cfg.artifact = targetOf(activity.artifact);
  cfg.stygian = stygianOf(activity.stygian);
  cfg.salvage = salvageOf(other.salvage);
  cfg.resinAfterRun = other.resinAfterRun === true;
  const domain = String((other.fallback && other.fallback.domain) || "").trim();
  // 没选秘境 = 没配补刷：整段不落键，不留半截
  if (domain) cfg.fallback = targetOf(other.fallback);
  else delete cfg.fallback;
  cfg.plan = planOf(plan);
  return writeJson(`${CONFIG_DIR}/${id}.json`, cfg);
}

/** 队伍三格 */
function teamOf(g) {
  return { combat: g.combat, friendship: g.friendship, strategy: g.strategy };
}

/** 轮换条目归一：只留 kind / type / country / domain / material / fight，空串不写，整条空的丢掉 */
function rotationOf(v) {
  const out = [];
  for (const r of v) {
    const item = { kind: String(r.kind ?? "").trim() };
    for (const k of ["type", "country", "domain", "material"]) {
      const s = String(r[k] ?? "").trim();
      if (s) item[k] = s;
    }
    const fight = fightOf(r.fight);
    if (fight) item.fight = fight;
    if (!item.kind && !item.type && !item.country && !item.domain && !item.material) continue;
    out.push(item);
  }
  return out;
}

/**
 * 卡片自己的战斗设置：队伍与策略两项都填才收，缺一项按没配处理（= 沿用默认队伍配置）。
 * @//param/{object} [v] 条目上的 `fight`
 * @//returns/{object|null} `{ combat, strategy }`；缺一项、空项或没有该项时为 null
 */
function fightOf(v) {
  const src = v ?? {};
  const combat = String(src.combat ?? "").trim();
  const strategy = String(src.strategy ?? "").trim();
  return combat && strategy ? { combat, strategy } : null;
}

/**
 * 角色养成材料归一：材料名留空也保留这一行（所见即所得）。
 * 面板额外存的国家与本名一并写回，执行端读的时候只认 kind 与 material。
 */
function priorityOf(v) {
  const out = [];
  for (const r of v) {
    const item = { kind: String(r.kind ?? "").trim(), material: String(r.material ?? "").trim() };
    for (const k of ["country", "domain"]) {
      const s = String(r[k] ?? "").trim();
      if (s) item[k] = s;
    }
    const fight = fightOf(r.fight);
    if (fight) item.fight = fight;
    out.push(item);
  }
  return out;
}

/** 活动日的秘境类目标归一：只留 type / country / domain / material / fight，空串不写 */
function targetOf(t) {
  const out = {};
  for (const k of ["type", "country", "domain", "material"]) {
    const s = String(t[k] ?? "").trim();
    if (s) out[k] = s;
  }
  const fight = fightOf(t.fight);
  if (fight) out.fight = fight;
  return out;
}

/** 幽境：场次与是否取材料 */
function stygianOf(s) {
  return { boss: s.boss, materials: s.materials === true };
}

/** 圣遗物分解：开关与星级上限 */
function salvageOf(v) {
  return { on: v.on === true, maxStar: v.maxStar };
}

/** 培养计划刷取：开关、偏好与预留率 */
function planOf(v) {
  return { on: v.on === true, preference: v.preference, reservePercent: v.reservePercent };
}

// =====  轮换状态  =====
// 职责：读 `config/{uid}.state.json` 的本轮已打列表
// 返回：条目数组；没有状态文件、读坏都回落 null（= 这个号还没运行过）
// 边界：面板只读，这个文件由执行端独占写

/**
 * 已打列表：每条只留 `kind` / `type` / `country` / `domain`，空项丢掉。
 * @//param/{string} uid 账号 UID
 * @//returns/{Array<{kind: string, type: string, country: string, domain: string}>|null} 已打条目；null = 还没运行过
 */
export function readPlayed(uid) {
  const id = String(uid || "");
  const path = `${CONFIG_DIR}/${id}.state.json`;
  // 没有状态文件 = 这个号还没跑过；读坏也按没跑过处理，界面显示「还没运行过」
  if (!fileExists(path)) return null;
  let raw;
  try {
    raw = readJson(path, "轮换状态");
  } catch (e) {
    log.warn(`轮换状态读不出来，按没运行处理：${errorText(e)}`);
    return null;
  }
  const out = [];
  for (const r of Array.isArray(raw?.played) ? raw.played : []) {
    if (!r || typeof r !== "object" || Array.isArray(r)) continue;
    const item = {
      kind: String(r.kind ?? "").trim(),
      type: String(r.type ?? "").trim(),
      country: String(r.country ?? "").trim(),
      domain: String(r.domain ?? "").trim()
    };
    if (item.kind || item.type || item.country || item.domain) out.push(item);
  }
  return out;
}

// =====  数据库  =====
// 职责：读写 assets/options.json 里数据库页维护的三份数据
// 返回：整份数据库对象；写入的路径
// 边界：只动 leylineTypes / leylineCountries / domains，groupDays 与未知键原样保留

/**
 * 读数据库页的三份数据：两张清单 + 秘境库。
 * 空行与无名秘境在读取时就归掉，界面读取的就是能直接绑定的形状。
 * @//returns/{{options: {leylineTypes: string[], leylineCountries: string[]}, domains: object[]}}
 */
export function readDatabase() {
  const raw = readJson(OPTIONS_FILE, "数据库");
  return {
    options: {
      leylineTypes: stringList(raw.leylineTypes),
      leylineCountries: stringList(raw.leylineCountries)
    },
    domains: normalizeDomains(raw.domains)
  };
}

/**
 * 写数据库页的三份数据：读整份 → 只替换这三个键 → 写回。
 * @//param/{object} options `{ leylineTypes, leylineCountries }`
 * @//param/{object[]} domains 秘境库
 * @//returns/{string} 写入的路径
 */
export function saveDatabase(options, domains) {
  const raw = readJson(OPTIONS_FILE, "数据库");
  raw.leylineTypes = stringList(options.leylineTypes);
  raw.leylineCountries = stringList(options.leylineCountries);
  raw.domains = normalizeDomains(domains);
  return writeJson(OPTIONS_FILE, raw);
}

/** 字符串清单：去首尾空白、去空项 */
function stringList(v) {
  return Array.isArray(v) ? v.map((x) => String(x ?? "").trim()).filter((x) => x !== "") : [];
}

/** 秘境库归一：无名行丢掉，分组只留非空项，产出去空 */
function normalizeDomains(v) {
  const out = [];
  for (const d of Array.isArray(v) ? v : []) {
    if (!d || typeof d !== "object" || Array.isArray(d)) continue;
    const name = String(d.name ?? "").trim();
    if (!name) continue;
    const row = {
      type: String(d.type ?? "").trim(),
      name,
      country: String(d.country ?? "").trim(),
      rewards: stringList(d.rewards)
    };
    const g = d.groups;
    if (g && typeof g === "object" && !Array.isArray(g)) {
      const groups = {};
      for (const k of GROUP_KEYS) {
        const s = String(g[k] ?? "").trim();
        if (s) groups[k] = s;
      }
      if (Object.keys(groups).length) row.groups = groups;
    }
    out.push(row);
  }
  return out;
}

// =====  卡片  =====
// 职责：给个人页「日常体力消耗」的卡铺候选——花型、国家、秘境库
// 返回：{ leylineTypes, leylineCountries, domains }；domains 每项 { type, name, country, rewards }
// 边界：只读 options.json，不写盘；秘境卡的类型 / 国家 / 秘境筛选都在界面侧做
/**
 * 给个人页的卡铺候选
 * @//returns/{object} `{ leylineTypes, leylineCountries, domains }`
 */
export function readCardSources() {
  const db = readDatabase();
  return {
    leylineTypes: db.options.leylineTypes.slice(),
    leylineCountries: db.options.leylineCountries.slice(),
    domains: db.domains.map((d) => ({
      type: d.type,
      name: d.name,
      country: d.country,
      rewards: d.rewards.slice()
    }))
  };
}

// =====  策略  =====
// 职责：给出「战斗策略」下拉的候选
// 返回：文件名数组（带扩展名）；扫描不到时为空数组
// 边界：只列不读内容；目录固定是 BGI 的 `User\AutoFight`

/**
 * `User\AutoFight` 下的 `.txt` 与 `.json` 文件名，存进配置的也是这个文件名。
 * 必须走 `strategyFile` 通道：`file.*` 只认脚本目录内的路径，往上跳会被判越界。
 * @//returns/{string[]} 排好序的文件名
 */
export function listFightStrategies() {
  const out = [];
  try {
    for (const p of Array.from(strategyFile.readPathSync("./"))) {
      // 变量名别叫 file：BGI 全局有个 `file` 对象，遮蔽后同函数里再想用它只会读到字符串
      const base = String(p).replace(/\\/g, "/").split("/").pop();
      if (!/\.(txt|json)$/i.test(base)) continue;
      try {
        if (!strategyFile.isFile(p)) continue;
      } catch (e) {
        continue;
      }
      out.push(base);
    }
    out.sort();
  } catch (e) {
    log.warn(`扫描战斗策略失败：${errorText(e)}`);
  }
  return out;
}

// =====  文件  =====
// 职责：json 文本与对象互转
// 返回：读出的对象；写入的路径
// 边界：不做字段级校验
/** 文件在不在：`file.isFile` 直接答（`readTextSync` 读缺失文件返回空串，不能拿它猜） */
function fileExists(path) {
  try {
    return file.isFile(path) === true;
  } catch (e) {
    return false;
  }
}

function readJson(path, what) {
  if (!fileExists(path)) throw new Error(`${what}不存在：${path}`);
  let text;
  try {
    text = file.readTextSync(path);
  } catch (e) {
    throw new Error(`${what}读取失败：${path}（${errorText(e)}）`);
  }
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error(`${what}解析失败：${path}（${errorText(e)}）`);
  }
}

function writeJson(path, obj) {
  let success;
  try {
    success = file.writeTextSync(path, JSON.stringify(obj, null, 2) + "\n", false);
  } catch (e) {
    throw new Error(`写入失败：${path}（${errorText(e)}）`);
  }
  if (success === false) throw new Error(`写入失败：${path}`);
  return path;
}

function errorText(e) {
  return String((e && e.message) || e || "未知错误");
}
