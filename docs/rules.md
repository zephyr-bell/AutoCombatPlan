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
| 培养计划 | 本体「提升指南」模式：按游戏内培养目标选秘境、算轮数、分树脂 |
| ACP 固定设置 | 脚本内常量，不随配置与面板变化；改它等于改执行逻辑 |

## 本体字段

> 值列里的 `params.x` / `opts.x` 指 `src/tasks.js` 各入口的入参。
> 「个人配置」= `config/{uid}.json` 与面板账号页
> 「全局配置」= `config/_global.json`（版本、移涌次数、BOSS 名）
> 「阶段决定」= `src/stages.js` 按日型给值
> 「ACP 固定设置」= 脚本内常量
> `CombatStrategyPath` 只接受纯策略名（无路径、无后缀），传前先去 `.txt`。

### 秘境 `AutoDomainParam`

#### 传入

| 本体字段 | 说明 | 值 |
|---|---|---|
| `DomainName` | 秘境名称 | 个人配置 `params.domain` |
| `DomainRoundNum` | 刷取轮数；耗尽时留构造默认 `9999`，由本体领不到奖励就停 | `only20` → 全局配置 `params.roundNum`（移涌次数） |
| `PartyName` | 战斗队伍名；空串 = 不切队 | 个人配置 `opts.combatTeam` |
| `SundaySelectedValue` | 周日 / 全开时选第几项材料 | 个人配置 `params.pick`（材料表折算组号） |
| `SpecifyResinUse` | 是否按指定次数领奖；假 = 本体实时读树脂、领不到就停（耗尽） | 阶段决定 `params.only20`（双倍段真，日常假） |
| `OriginalResin20UseCount` | 原粹 20 档的领奖次数 | `only20` → 全局配置 刷取轮数，否则 ACP 固定设置 `0` |
| `OriginalResin40UseCount` | 原粹 40 档的领奖次数；双倍日不用 40 档，否则 3 次要吃 120 原粹 | ACP 固定设置 `0` |
| `OriginalResinUseCount` | 不分档位的原粹领奖次数 | ACP 固定设置 `0` |
| `CondensedResinUseCount` | 浓缩树脂领奖次数 | ACP 固定设置 `0` |
| `TransientResinUseCount` | 须臾树脂领奖次数 | ACP 固定设置 `0` |
| `FragileResinUseCount` | 脆弱树脂领奖次数 | ACP 固定设置 `0` |
| `AutoArtifactSalvage` | 结束后是否自动分解圣遗物 | 个人配置 `opts.salvage` |
| `MaxArtifactStar` | 分解星级上限 | 个人配置 `opts.maxStar` |
| `RewardRecognitionEnabled` | 是否识别奖励名称 | ACP 固定设置 `false` |
| `CombatStrategyPath` | 战斗策略文件**绝对路径**；本体按 `<纯名>.txt` 拼，传前先去 `.txt` 后缀 | 个人配置 `opts.strategy` 有值 → `SetCombatStrategyPath(纯名)` 的返回值；否则不写 |

#### 返回

| 来源 | 返回 |
|---|---|
| 本体 `runAutoDomainTask(p)` | 奖励名 → 数量（字典）；本层不接 |
| 本层 `runDomain` | `{ status: "done" }`；`{ status: "failed", error }`；`resinExhausted` **TODO 待调整**（豁免逻辑已注释，暂不产生） |

#### 培养指南（按提升指南跑秘境）

`DomainName` 填哨兵值即进本体培养支路：秘境名、轮数、树脂分配都由本体按游戏内提升指南算，本层只给偏好与收尾参数。
本体自带的两项补刷显式设为空，目标完成后的补刷由 ACP 备选副本段接管。
只跑两类秘境：炼武秘境（武器材料）、精通秘境（天赋书），各 8 个、每处 3 个入口。

| 触发 | 条件 |
|---|---|
| 规划模式 | 哨兵 + `TrainingGuideCalculateRunsEnabled` 为真 |
| 自定义目标 | `TrainingTargetsJson` 非空，跳过指南预读，直接按目标选秘境 |

| 本体字段 | 说明 | 值 |
|---|---|---|
| `DomainName` | 哨兵值，不是真实秘境名 | ACP 固定设置 `根据提升指南选择秘境` |
| `TrainingGuideCalculateRunsEnabled` | 按指南算轮数；关掉只选关不算轮数 | ACP 固定设置 `true` |
| `TrainingGuideRunPreference` | `0` 保留合成收益 / `1` 忽略，其它归一 `0` | 个人配置 `params.preference`（`moderate` → `0`，`full` → `1`） |
| `TrainingGuideCraftingBonusReservePercent` | 合成收益保留百分比，夹 `0`–`20` | 个人配置 `params.reservePercent` |
| `TrainingGuideRewardRecognitionEnabled` | 用识别到的奖励推进计划 | ACP 固定设置 `true` |
| `TrainingGuideRewardFailureBudgetEnabled` | 识别失败 / 分辨率不支持时按预算兜底 | ACP 固定设置 `true` |
| `TrainingGuideDiagnosticsEnabled` | 诊断日志 | ACP 固定设置 `true` |
| `TrainingGuideLowARAdaptationEnabled` | 低冒险等级适配难度 | ACP 固定设置 `false` |
| `TrainingGuideFallbackDomainName` | 本体补刷秘境；显式设为空，不触发本体补刷 | ACP 固定设置 `""` |
| `TrainingGuideFallbackSundaySelectedValue` | 本体补刷奖励位；显式设为空 | ACP 固定设置 `""` |
| `TrainingTargetsJson` | 本次自定义目标库存 | 暂不开放，不写 |
| `PartyName` | 战斗队伍名；空串 = 不切队 | 个人配置 `opts.combatTeam` |
| `SpecifyResinUse` | 必须关；开则走指定次数，绕过计划决策 | ACP 固定设置 `false` |
| `OriginalResin20UseCount` | 原粹 20 档次数 | ACP 固定设置 `0` |
| `OriginalResin40UseCount` | 原粹 40 档次数 | ACP 固定设置 `0` |
| `OriginalResinUseCount` | 不分档位的原粹次数 | ACP 固定设置 `0` |
| `CondensedResinUseCount` | 浓缩次数 | ACP 固定设置 `0` |
| `TransientResinUseCount` | 须臾次数 | ACP 固定设置 `0` |
| `FragileResinUseCount` | 脆弱次数 | ACP 固定设置 `0` |
| `AutoArtifactSalvage` | 结束后自动分解；材料本不出圣遗物，关掉 | ACP 固定设置 `false` |
| `MaxArtifactStar` | 分解星级上限；分解已关，本项无效 | ACP 固定设置 `4` |
| `RewardRecognitionEnabled` | 普通奖励识别；培养模式不看这项 | ACP 固定设置 `false` |
| `CombatStrategyPath` | 战斗策略**纯名**，无路径、无后缀 | 个人配置 `opts.strategy` 去后缀后 → `SetCombatStrategyPath(纯名)` |
| `DomainRoundNum` | 总轮数上限 | 本体设置（不写） |

#### 返回（培养指南）

| 来源 | 返回 |
|---|---|
| 本体 `runAutoDomainTask(p)` | 奖励名 → 数量（字典）；本层不接 |
| 异常含「树脂耗尽」 | 按正常结束处理；**TODO 待调整**（现归失败，等文案口径定了再改） |
| 异常含「当前树脂不足」「未确认秘境入口菜单」「所有候选入口均未确认需求角色」 | 按失败，`error` 原样透出 |

### 地脉 `AutoLeyLineOutcropParam`

#### 传入

| 本体字段 | 说明 | 值 |
|---|---|---|
| `Country` | 地区 | 个人配置 `params.country` |
| `LeyLineOutcropType` | 地脉花类型 | 个人配置 `params.flower` |
| `Team` | 战斗队伍名；空串 = 不切队 | 个人配置 `opts.combatTeam` |
| `FriendshipTeam` | 好感队；非空则每轮领奖后切过去、打完切回 | 个人配置 `opts.friendshipTeam` |
| `IsResinExhaustionMode` | 是否打到树脂耗尽；真时次数由本体自己算 | 阶段决定 `!params.only20`（双倍段假，日常真） |
| `Count` | 领奖次数；耗尽模式下本体不读 | `only20` → 全局配置 `params.count`（移涌次数），否则 ACP 固定设置 `0` |
| `OpenModeCountMin` | 取小值模式；打开会让耗尽模式永远只打一次 | ACP 固定设置 `false` |
| `UseFragileResin` | 是否消耗脆弱树脂 | ACP 固定设置 `false` |
| `UseTransientResin` | 是否消耗须臾树脂 | ACP 固定设置 `false` |
| `FightConfig.StrategyName` | 策略**纯名**（无路径、无后缀）；本体自己解析，调用结束还原 | 个人配置 `opts.strategy` 去后缀 |

#### 返回

| 来源 | 返回 |
|---|---|
| 本体 `runAutoLeyLineOutcropTask(p)` | 无返回值 |
| 本层 `runLeyline` | `{ status: "done" }`；`{ status: "failed", error }`；`resinExhausted` **TODO 待调整**（豁免已注释，暂不产生） |

### 幽境 `AutoStygianOnslaughtParam`

#### 传入

| 本体字段 | 说明 | 值 |
|---|---|---|
| `BossNum` | 第几场 | 个人配置 `params.boss` |
| `FightTeamName` | 战斗队伍名；空串 = 不切队 | 个人配置 `opts.combatTeam` |
| `SpecifyResinUse` | 是否按指定次数领奖；幽境恒为耗尽，交给本体实时读树脂 | ACP 固定设置 `false` |
| `OriginalResinUseCount` | 不分档位的原粹领奖次数 | ACP 固定设置 `0` |
| `CondensedResinUseCount` | 浓缩树脂领奖次数 | ACP 固定设置 `0` |
| `TransientResinUseCount` | 须臾树脂领奖次数 | ACP 固定设置 `0` |
| `FragileResinUseCount` | 脆弱树脂领奖次数 | ACP 固定设置 `0` |
| `AutoArtifactSalvage` | 结束后是否自动分解圣遗物 | 个人配置 `opts.salvage` |
| `CombatScriptBagPath` | 战斗脚本包**绝对路径**；`SetCombatStrategyPath(纯名)` 无返回值，路径由它自己写入 | 个人配置 `opts.strategy` 有值 → `SetCombatStrategyPath(纯名)` |

幽境参数没有 `MaxArtifactStar` 字段，分解星级跟本体全局设置走，本层不写。

#### 返回

| 来源 | 返回 |
|---|---|
| 本体 `runAutoStygianOnslaughtTask(p)` | 无返回值 |
| 本层 `runStygian` | `{ status: "done" }`；`{ status: "failed", error }`；`resinExhausted` **TODO 待调整**（豁免已注释，暂不产生） |
