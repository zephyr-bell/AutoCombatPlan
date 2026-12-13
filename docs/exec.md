# 执行端说明书（地图）

> 先看这张图，再进对应文件；细节以代码为准。面板不在范围内。

## 数据流

```
settings.mode =「直接运行」
        │
        ▼
  读盘（src/config.js）── 缺文件 / 解析失败 ──→ 已中止：{原因}
        │
        ▼
  ① 检树脂 ── 原粹读到 < 20 且浓缩读到 0 ──→ 收尾
        │
        ▼
  ② 判日型（src/gameclock.js）── 不在任何版本期 ──→ 已中止
        │
        ▼
  ③ 日型程序（src/stages.js）
     ├─ 地脉日  双倍 runLeyline(only20, rounds) ─→ 折算次数 → 日常
     ├─ 盛材日  双倍 Materials 第一条可打，其次 material 兜底 ─→ 折算次数 → 日常
     ├─ 祝圣日  双倍 runDomain(artifact, only20) ─→ 折算次数 → 日常
     ├─ 幽境日  stygian.materials 开且材料可打 ─→ 日常
     │          否则 runStygian(第 boss 场) → 读四项 ─ 不够 → 收尾
     │                                              └ 够   → 备选
     └─ 普通日  → 日常
        │
        ▼
  日常  Materials 第一条可打 ─→ runDomain 耗尽 → 收尾
        │ 没有可打的材料，看轮换
        ├─ 轮换为空 ─→ 收尾
        └─ 轮换非空 ─→ 取第一条未 played（全打过就回到第一条）
              ├─ artifact ─→ runDomain 耗尽 ─→ 收尾
              └─ leyline  ─→ runLeyline 耗尽 → 读四项 ─ 不够 → 收尾
                                                      └ 够   → 备选

  备选  account.fallback ─→ runDomain 耗尽（没配就跳过）→ 收尾

  收尾  回主界面 → 本轮有执行才读四项 → 写 played → 发通知
```

读 `config/{uid}.json` · `config/_global.json` · `assets/options.json` · `config/{uid}.state.json`；写 `config/{uid}.state.json`（`played`）。

- 双倍段只有配了目标才跑，没配直接落日常。
- 读盘只走 `src/config.js` 一次：存在校验、去空、补缺省都在那，下游不再校验、不重读盘。
- 日型、双倍次数、全开、三场 BOSS 由 `src/gameclock.js` 按当前时刻算；`_global.json` 的 `activeVersion` 只给面板选，执行端不读。

## 去哪改

| 想改什么 | 去哪 |
|---|---|
| 模式分发、一天主链、收尾、通知发送 | `main.js` |
| 读盘、去空、补缺省、写 `played` | `src/config.js` |
| 游戏日（04:00 换日）、日型、双倍次数、全开、BOSS | `src/gameclock.js` |
| 材料可打、材料 → 组号折算 | `src/schedule.js` |
| 日型程序、日常阶段、备选副本 | `src/stages.js` |
| 三个任务入口与本体参数 | `src/tasks.js` |
| 树脂四项读数 | `src/resinReader/index.js` |
| 通知文本 | `src/report.js` |
| 日志前缀 | `src/log.js` |
| 参数探针（`settings.mode =「参数探针」`） | `src/probe.js` |

## 五条注意

- **读盘之后不再校验**：判断只做业务判定（键在不在、日期命中、`played` 是否已打）。缺什么回 json 改，别在下游补默认。
- **双倍次数靠原粹差折算**：本体不返回打了几次，`stages.js` 打完读原粹 / 浓缩，按 `原粹差 / 20` 折算，读数缺失就记 `null`（通知里显示 `?`）。
- **树脂读不到 ≠ 树脂为 0**：只有「原粹读到且 < 20、浓缩读到且 = 0」才确认收尾；读不到按未知继续打。
- **只有日常的轮换条目进 `played`**：备选副本不占轮换位、不进 `played`；`played` 整份只在收尾写一次。
- **版本开点取 10:00，不取官方的 11:00**：开服可能提前，`gameclock.js` 从 10:00 就认新版本；别把它「改回」11:00。

## 相邻

- 游戏规则与本体字段：`docs/rules.md`
- 面板：`docs/ui.md`
- 三份文档怎么排：`docs/map.md`

## 不开游戏怎么验

`FakeGenshin/` 放一张实机截图，启动 `YuanShen.exe`：同名假窗口把图铺满，BGI 按进程名和窗口认游戏，截图与识别就都对着这张图跑。

主要用来测面板：开窗、三页切换、保存回显。

## 自检

语法：`node --check` 要拷成 `.mjs` 再跑（ES 模块）；进 BGI 先用「参数探针」过一遍本体字段，再用「直接运行」跑一天，按日志前缀 `[自动战斗]`、`[树脂读取]` 看走到哪一步。
