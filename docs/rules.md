# 游戏规则与本体字段

> 游戏侧事实：官方规则 + BGI 本体三个任务类的字段。脚本怎么跑见代码，面板怎么改见 `docs/ui.md`。

## 规则

| # | 机制 | 规则 |
|---|---|---|
| 1 | 游戏日 | 每日 04:00 刷新，以 04:00 为界分「今天属于哪天」 |
| 2 | 版本 | 42 天，起始日 11:00 开 → 结束日 06:00 关 |
| 3 | 移涌 | 三类：地脉（地脉花）/ 盛材（精通 + 炼武）/ 祝圣（圣遗物秘境），各持续 7 天 |
| 4 | 双倍 | 每日 3 次，按领取计；盛材的武器与天赋共用这 3 次 |
| 5 | 秘境排班 | 组 1 一 / 四，组 2 二 / 五，组 3 三 / 六；周日全开 |
| 6 | 材料轮换 | 精通 / 炼武天天开门，轮换的只是当天出哪份材料 |
| 7 | 盛材期全开 | 已激活的精通 / 炼武秘境全天开放，不受排班限制 |
| 8 | 祈愿首周全开 | 开启首周已解锁的精通 / 炼武全开，不加双倍；每版本两次 |
| 9 | 幽境 | 爆发期内可打，奖励为自选圣遗物秘境 |
| 10 | 活动日不重叠 | 移涌双倍期与幽境爆发期不落在同一游戏日 |
| 11 | 三条全开不同 | 祈愿首周（解排班、无双倍）、盛材期（带每日 3 次双倍）、周日（固定规则），判据不可互替 |

## 排期

偏移以版本起始日为 0。

| 活动 | 起点 | 持续 | 结束 |
|---|---|---|---|
| 版本 | +0 天 11:00 | 42 天 | +41 天 06:00 |
| 移涌（三类同） | +33 天 04:00 | 7 天 | +40 天 03:59 |
| 幽境爆发期 | +7 天 10:00 | 10 天 | +17 天 03:59 |
| 限时全开（首期） | +0 天 11:00 | 7 个游戏日 | +7 天 03:59 |
| 限时全开（二期） | +20 天 18:00 | 7 个游戏日 | +27 天 03:59 |

03:59 关的活动，结束日当天 04:00 起已经关闭——最后一个完整游戏日是结束日的前一天。

每版本只来一类移涌，顺序不可推算，看公告。

## 术语

| 术语 | 含义 |
|---|---|
| 树脂检测 | 调 `readResin()` 取四项读数 |
| 耗尽模式 | 不按次数、由本体在树脂不足时自然停 |
| 可打 | 有东西 + 日期对 |
| 角色养成材料（`Materials`） | 材料列表里可打的天赋 / 武器条目，俗称「优先级 1」 |
| 角色养成材料（候补，`material`） | 仅双倍兜底的目标，优先级 1 全部不可打时才用，俗称「优先级 2」 |
| 轮换列表 | 摩拉 / 经验书 / 圣遗物，完成模式取用、整轮打完重置 |
| 已打列表 | 本轮已完成的轮换条目（`played`） |
| 备选副本 | 地脉或幽境打完后的补尾，只用圣遗物本 |

## 本体字段

> 值列里的 `params.x` / `opts.x` 指 `src/tasks.js` 三个入口的入参。
> 下表字段已在 BGI 0.68.0 上用「参数探针」实测：逐个赋值并回读，35 项全过，写不进的字段已单独标出。

### 秘境 `AutoDomainParam`

#### 传入

| 本体字段 | 说明 | 值 |
|---|---|---|
| `DomainName` | 秘境名称 | `params.domain` |
| `DomainRoundNum` | 刷取轮数；耗尽时留构造默认 `9999`，由本体领不到奖励就停 | `only20` → `params.roundNum` |
| `PartyName` | 战斗队伍名；空串 = 不切队 | `opts.combatTeam` |
| `SundaySelectedValue` | 周日 / 全开时选第几项材料 | `params.pick` |
| `SpecifyResinUse` | 是否按指定次数领奖；假 = 本体实时读树脂、领不到就停（耗尽） | `params.only20` |
| `OriginalResin20UseCount` | 原粹 20 档的领奖次数 | `only20` → 刷取轮数，否则 `0` |
| `OriginalResin40UseCount` | 原粹 40 档的领奖次数；双倍日不用 40 档，否则 3 次要吃 120 原粹 | `0` |
| `OriginalResinUseCount` | 不分档位的原粹领奖次数 | `0` |
| `CondensedResinUseCount` | 浓缩树脂领奖次数 | `0` |
| `TransientResinUseCount` | 须臾树脂领奖次数 | `0` |
| `FragileResinUseCount` | 脆弱树脂领奖次数 | `0` |
| `AutoArtifactSalvage` | 结束后是否自动分解圣遗物 | `opts.salvage` |
| `MaxArtifactStar` | 分解星级上限 | `opts.maxStar` |
| `RewardRecognitionEnabled` | 是否识别奖励名称 | `false` |
| `CombatStrategyPath` | 战斗策略文件路径 | `opts.strategy` 有值 → `SetCombatStrategyPath()` 的返回值；否则不写 |

#### 返回

| 来源 | 返回 |
|---|---|
| 本体 `runAutoDomainTask(p)` | 奖励名 → 数量（字典）；本层不接 |
| 本层 `runDomain` | `{ status: "done" }`；另有 `{ status: "resinExhausted" }`（本体未开打）、`{ status: "failed", error }` |

### 地脉 `AutoLeyLineOutcropParam`

#### 传入

| 本体字段 | 说明 | 值 |
|---|---|---|
| `Country` | 地区 | `params.country` |
| `LeyLineOutcropType` | 地脉花类型 | `params.flower` |
| `Team` | 战斗队伍名；空串 = 不切队 | `opts.combatTeam` |
| `FriendshipTeam` | 好感队；非空则每轮领奖后切过去、打完切回 | `opts.friendshipTeam` |
| `IsResinExhaustionMode` | 是否打到树脂耗尽；真时次数由本体自己算 | `!params.only20` |
| `Count` | 领奖次数；耗尽模式下本体不读 | `only20` → `params.count`，否则 `0` |
| `OpenModeCountMin` | 取小值模式；打开会让耗尽模式永远只打一次 | `false` |
| `UseFragileResin` | 是否消耗脆弱树脂 | `false` |
| `UseTransientResin` | 是否消耗须臾树脂 | `false` |
| `FightConfig.StrategyName` | 战斗策略名；本体没有 `SetCombatStrategyPath`，只能临时改它，调用结束还原 | `opts.strategy` |

#### 返回

| 来源 | 返回 |
|---|---|
| 本体 `runAutoLeyLineOutcropTask(p)` | 无返回值 |
| 本层 `runLeyline` | `{ status: "done" }`；另有 `{ status: "resinExhausted" }`、`{ status: "failed", error }` |

### 幽境 `AutoStygianOnslaughtParam`

#### 传入

| 本体字段 | 说明 | 值 |
|---|---|---|
| `BossNum` | 第几场 | `params.boss` |
| `FightTeamName` | 战斗队伍名；空串 = 不切队 | `opts.combatTeam` |
| `SpecifyResinUse` | 是否按指定次数领奖；幽境恒为耗尽，交给本体实时读树脂 | `false` |
| `OriginalResinUseCount` | 不分档位的原粹领奖次数 | `0` |
| `CondensedResinUseCount` | 浓缩树脂领奖次数 | `0` |
| `TransientResinUseCount` | 须臾树脂领奖次数 | `0` |
| `FragileResinUseCount` | 脆弱树脂领奖次数 | `0` |
| `AutoArtifactSalvage` | 结束后是否自动分解圣遗物 | `opts.salvage` |
| `CombatScriptBagPath` | 战斗脚本包路径；`SetCombatStrategyPath()` 无返回值，路径由它自己写入 | `opts.strategy` 有值 → 调用 `SetCombatStrategyPath()` |

幽境参数没有 `MaxArtifactStar` 字段，分解星级跟本体全局设置走，本层不写。

#### 返回

| 来源 | 返回 |
|---|---|
| 本体 `runAutoStygianOnslaughtTask(p)` | 无返回值 |
| 本层 `runStygian` | `{ status: "done" }`；另有 `{ status: "resinExhausted" }`、`{ status: "failed", error }` |
