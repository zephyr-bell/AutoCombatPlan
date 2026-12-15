# 执行端说明书（地图）

> 先看这张图，再进对应文件；细节以代码为准。面板不在范围内。

## 数据流向

```
读  settings.uid + config/{uid}.json · config/_global.json · config/{uid}.state.json · assets/options.json
       │
       ▼  src/config.js
   snapshot ─→ ctx ─→ 任务参数（src/tasks.js）
                         │
写  收尾 ─→ config/{uid}.state.json（played）· 通知（src/report.js）· 日志（src/log.js）
```

- 配置由面板写、执行端只读：`{uid}.json`、`_global.json`、`assets/options.json`；`{uid}.state.json` 反过来，只有执行端写（`played`）。
- `played` 是回路：收尾写回，下轮读盘读回，决定轮换取哪一条。
- `settings.json` 启动时按 `config/` 下账号重写 uid 下拉（`main.js` 的 `syncUidOptions`，任何模式都跑），只动这一项。
- 中止也发通知：读盘失败只发通知，不回主界面、不写 `played`；日型读取失败走收尾。

## 执行流程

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
  ② 判日型（src/gameclock.js）── 不在任何版本期 ──→ 收尾
        │  account.plan.on 时做培养指南检查（src/guideCheck.js）：
        │    能打 → 记 baseDayType = 原日型，日型改 guide；否则保持原日型
        ▼
  ③ 日型程序（src/stages.js）
     ├─ 培养指南  runGuide ─ failed：读树脂，不够 → 收尾，够 → 跑原日型（双倍 → 日常）
     │                      └ done：material 统计双倍次数；leyline / artifact / stygian 记 failed「被覆盖」
     │                              读树脂，不够 → 收尾，够 → 备选
     ├─ 地脉移涌  双倍 runLeyline(only20, rounds) ─→ 统计双倍次数消耗 → 日常
     ├─ 盛材移涌  双倍 Materials 第一条可打，其次 material（盛材移涌秘境）兜底 → 统计双倍次数消耗 → 日常
     ├─ 祝圣移涌  双倍 runDomain(artifact, only20) ─→ 统计双倍次数消耗 → 日常
     ├─ 幽境危战  stygian.materials 开且材料可打 ─→ 日常
     │          否则 runStygian(第 boss 场) → 读四项 ─ 不够 → 收尾
     │                                              └ 够   → 备选
     └─ 普通日  → 日常
        │
        ▼
  日常  Materials 第一条可打 ─→ runDomain 耗尽 → 收尾
        │ 没有可打的材料，看轮换
        ├─ 轮换为空 ─→ 收尾
        └─ 轮换非空 ─→ 取第一条未 played（整轮打完清空 played 再回到第一条）
              ├─ artifact ─→ runDomain 耗尽 ─→ 收尾
              └─ leyline  ─→ runLeyline 耗尽 → 读四项 ─ 不够 → 收尾
                                                      └ 够   → 备选

  备选  leyline 日常 / 幽境 / 培养指南之后：account.fallback 有 → runDomain 耗尽；没有 → 跳过
        → 收尾

  收尾  ├ 尝试回主界面（失败只记日志）
        ├ 本次运行至少完成 1 个任务才读四项
        ├ 写 played
        └ 发通知
```

- 双倍段只有配了目标才跑，没配直接落日常。
- 读盘只走 `src/config.js` 一次：存在校验、去空、补缺省都在那，下游不再校验、不重读盘。
- 日型、双倍次数、全开、三场 BOSS 由 `src/gameclock.js` 按当前时刻算；`_global.json` 的 `activeVersion` 只给面板选，执行端不读。
- 勾了「禁用日期判定」的项（`daily`）不看日期，`gameclock.js` 里直接算命中；三行移涌与幽境只勾一项由面板在数据上保证，执行端不再校验互斥。
- 回主界面失败只记 warn，不中断；`readResin` 自己也要先回主界面，所以紧接着的读数会失败。
- 培养指南是独立日型 `guide`，只跑炼武 / 精通：`plan.on` 且检查通过即接管当天，`done` 后走备选；原日型 `leyline / artifact / stygian` 记 failed「被培养指南覆盖」，`material` 只统计双倍次数。
- 检查：命中「当前暂无可获取的培养素材」判不可打；否则全屏 OCR 匹配炼武 / 精通秘境名（3~4 字容 1 错字、5 字起容 2 错字），最多 3 次。

## 去哪改

| 想改什么 | 去哪 |
|---|---|
| 模式分发、一天主链、收尾、通知发送、UID 下拉同步 | `main.js` |
| 读盘、去空、补缺省、写 `played` | `src/config.js` |
| 游戏日（04:00 换日）、日型、双倍次数、全开、BOSS | `src/gameclock.js` |
| 材料可打、材料 → 组号折算 | `src/schedule.js` |
| 日型程序、培养指南日、日常阶段、备选副本 | `src/stages.js` |
| 培养指南检查（F1 → 提升指南 → OCR 匹配） | `src/guideCheck.js` |
| 四个任务入口与本体参数 | `src/tasks.js` |
| 树脂四项读数 | `src/resinReader/index.js` |
| 通知文本 | `src/report.js` |
| 日志区段与行内前缀 | `src/log.js` |
| 参数探针（`settings.mode =「参数探针」`） | `src/probe.js` |

## 五条注意

- **读盘之后不再校验**：判断只做业务判定（键在不在、日期命中、`played` 是否已打）。缺什么回 json 改，别在下游补默认。
- **双倍次数靠原粹差计数**：本体不返回打了几次，`stages.js` 打完读原粹 / 浓缩，按 `原粹差 / 20` 计数，读数缺失就记 `null`（通知里显示 `?`）。
- **树脂读不到 ≠ 树脂为 0**：只有「原粹读到且 < 20、浓缩读到且 = 0」才确认收尾；读不到按未知继续打。
- **只有日常的轮换条目进 `played`**：备选副本不占轮换位、不进 `played`；`played` 整份只在收尾写一次。
- **通知失败判定**：任务失败、中止或当日原粹消耗不足 6 轮（120 树脂，按 `原粹差 / 20` 四舍五入计次）时走错误通知；格式与判定都在 `src/report.js`。
- **版本开点取 10:00，不取官方的 11:00**：开服可能提前，`gameclock.js` 从 10:00 就认新版本；别把它「改回」11:00。

## 相邻

- 游戏规则与本体字段：`docs/rules.md`
- 面板：`docs/ui.md`

## 不开游戏怎么验

`FakeGenshin/` 放一张实机截图，启动 `YuanShen.exe`：同名假窗口把图铺满，BGI 按进程名和窗口认游戏，截图与识别就都对着这张图跑。

主要用来测面板：开窗、三页切换、保存回显。

## 自检

语法：`node --check` 要拷成 `.mjs` 再跑（ES 模块）；进 BGI 先用「参数探针」过一遍本体字段，再用「直接运行」跑一天，按日志区段 `── 主链 ──` / `── <日型名> ──` / `── 收尾 ──` 与行前缀 `[双倍]`、`[任务]`、`[检查]`、`[树脂读取]` 看走到哪一步。
