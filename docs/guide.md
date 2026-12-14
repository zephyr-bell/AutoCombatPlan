# 培养指南（提升指南模式）

> 本体 `AutoDomainTask` 的培养支路。字段表见 `docs/rules.md`「培养指南」小节，本文只记决策相关的事实与接入约定。

## 范围

- 只跑炼武秘境（武器材料）与精通秘境（天赋书），各 8 座、每座 3 个入口，共 48 个入口。
- 圣遗物秘境、周本、地脉、幽境不进培养段。
- 触发：`DomainName` 填哨兵 `根据提升指南选择秘境` 且 `TrainingGuideCalculateRunsEnabled=true`；或 `TrainingTargetsJson` 非空（ACP 不用）。
- 本体补刷恒关（两项 Fallback 设空），目标完成后的补刷由 ACP 备选段接管。
- `DomainRoundNum` 不写（本体设置）；`SpecifyResinUse` 恒 false。

## 决策相关的事实

| 事实 | 对 ACP 的用途 |
|---|---|
| 返回只有正常跑完（`done`）与抛错（`failed`）：无目标、目标达成、树脂耗尽、轮数上限都算 `done`，不区分原因 | 不看返回值判流程；结束后读树脂分流 |
| 异常文案原样进 `error` | 不按文案分支：任一失败都记 `failed` 并放弃培养 |
| 树脂由本体决定：60 浓缩 → 40 原粹 → 20 原粹，只用浓缩 / 原粹 | 耗尽判定：`readResin(true,true,false,false)` + `confirmedLow()`（原粹 <20 且浓缩 =0） |
| 只跑炼武 / 精通 | `material` 同日族可接管；`leyline / artifact / stygian` 被覆盖要提示 |
| 提升指南列表空时右侧显示「当前暂无可获取的培养素材」，有目标时显示条目 | 自检判定依据 |
| `done` 不表示刷到了东西，无目标、目标已满都可能是快返回 | 不靠耗时判空转；计时只记日志 |

## 接入约定（日型与执行）

培养指南作为独立日型 `guide`，在 `resolveDay()` 之后由运行层自检并覆盖。

### 日型判定

| 情形 | 结果 |
|---|---|
| `plan.off` | 不动，按原日型 |
| `plan.on` + 自检成功 | `ctx.dayType = "guide"`，另存 `baseDayType` 与 `rounds` |
| `plan.on` + 自检失败 / 异常 | 放弃，`ctx.dayType` 保持原日型，按原流程走 |

自检：`F1` 开冒险之证 → 点「秘境」→ 点「提升指南」→ 最多识别 3 次（间隔 300ms）：任一次 OCR 无目标提示区命中「当前暂无可获取的培养素材」立即判不能打；否则全屏 OCR，用 `assets/options.json` 中的炼武 / 精通秘境名匹配（动态阈值：3~4 字名最多错 1 字，5 字及以上最多错 2 字），任一次命中判能打，3 次均未命中判不能打；之后关回主界面。界面打不开或 OCR 异常一律按自检失败。

### 培养指南日

```
runGuide
  ├ failed → 记 failed，放弃培养；读树脂：耗尽收尾，否则按 baseDayType 原流程继续
  └ done
      ├ baseDayType === "material" → countDoubles 确认实际双倍次数（在 fallback 之前）
      ├ baseDayType === leyline / artifact / stygian → 记 failed：{ label: <日型名>, error: "被培养指南覆盖" }
      └ 读树脂：confirmedLow → 收尾；否则 → fallback() 备选 → 收尾
```

| 项 | 约定 |
|---|---|
| 覆盖记失败 | `leyline / artifact / stygian` 被覆盖时记 `failed`，通知走错误通道，显示 `✗ 地脉移涌：被培养指南覆盖` 这类行 |
| `material` 不算覆盖 | 同日族（炼武 / 精通），不记失败；`countDoubles` 必须在 `fallback()` 之前（备选圣遗物花原粹不扣盛材移涌次数，放后头读数会脏） |
| 偏好折算 | `moderate` → 0，`full` → 1，在 `tasks.js` 的 `guideParam` 做 |
| `config.js` | 读 `plan: { on, preference }` |
| 报表 | `DAY_CN` 加 `guide: "培养指南"`；双倍行按 `baseDayType` 判，`material` 时显示「培养指南（盛材移涌）：双倍 x/3」 |
