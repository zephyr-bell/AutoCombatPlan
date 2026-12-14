# 文档地图

> 三份说明书，各管一头。要改什么先按这张表找文件，再看那份文档的「去哪改」。

| 文件 | 管什么 |
|---|---|
| `docs/rules.md` | 游戏规则、排期、术语、本体三组字段 |
| `docs/exec.md` | 执行端：读盘 → 检树脂 → 判日型（含培养指南检查）→ 跑日型程序 → 收尾，以及每个文件管哪块 |
| `docs/ui.md` | 面板：三页界面 → 消息通道 → 路由 → 存储，写到哪几个 json |

## 三者的关系

```
面板（ui）                 执行端（exec）
     │                          │
     └── config/*.json · assets/options.json ──┘
              ↑ 谁写什么、字段含义都在 rules.md
```

- 面板写配置：`config/_global.json`、`config/{uid}.json`、`assets/options.json`（最后这份只有数据库页保存时才写，平时不动）；`{uid}.state.json` 面板只读。
- 执行端只读配置、跑任务，收尾把 `played` 写回 `{uid}.state.json`。
- 两边不互相 import，唯一的接口是这几份 json 的形状；形状与规则以 `docs/rules.md` 为准。

## 个人约定

不属于这个脚本，跨项目通用：`docs/personal/git.md`（提交与版本）、`docs/personal/style.md`（代码风格）。
