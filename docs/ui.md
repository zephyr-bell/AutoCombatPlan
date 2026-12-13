# UI 与数据侧说明书（地图）

> 给 AI。先看这张图，再进对应文件；细节以代码为准。执行链不在范围内。

## 数据流

```
三页界面 → 消息通道 → 路由 → 存储 → _global.json / {uid}.json / {uid}.state.json / options.json
```

- 页面各自取首屏、保存、算脏；外壳只切页和转发保存。
- 保存：页面把界面态折成文件形状，存储读整份后只替换这页管的键。
- `.state.json` 只读，面板不写；`assets/options.json` 只有数据库页保存时才写，平时不动。

## 去哪改

| 想改什么 | 去哪 |
|---|---|
| 外壳：页签 / 主题 / 状态 / 保存 / 画布 / 弹窗槽 | `ui/src/App.vue`、`ui/src/ui/Stage.vue` |
| 外壳与页面的契约 | `ui/src/shell.ts` |
| 消息通道与回包形状 | `ui/src/channel.ts` |
| 数据形状 / 卡片模板 / 候选注册表 | `ui/src/config.ts` |
| 全局页：版本、双倍、幽境、限时全开 | `ui/src/pages/global.vue` |
| 个人页：队伍、体力、材料、活动日、其他、卡片 | `ui/src/pages/account.vue` |
| 数据库页：两张清单、秘境表、分组校验 | `ui/src/pages/database.vue` |
| 请求路由 | `src/htmlmask/routes.js` |
| 四个文件的读写 | `src/htmlmask/store.js` |
| 开窗 / 回包 | `src/htmlmask/index.js`、`src/htmlmask/bridge.js` |

## 依赖

改界面之前先装依赖；`ui/node_modules` 不入库（`.gitignore` 挡着）。

- **Node ≥ 18**：Vite 5 要求 `^18.0.0 || >=20.0.0`。
- **装**：`cd ui && npm ci`——`package-lock.json` 在库里，按锁文件装；要升包才用 `npm install`。

| 包 | 干什么 |
|---|---|
| `vue` | 页面框架 |
| `vite` | 构建 |
| `vue-tsc`、`typescript` | 类型检查；`vue-tsc` 要 TS ≥ 5 |
| `@vitejs/plugin-vue` | 编译 `.vue` 单文件组件 |
| `vite-plugin-singlefile` | 把 js / css 全内联，只出一个 html |

- **产物**：`npm run build` 直接写 `assets/config.html`（`vite.config.ts` 里 `outDir: "../assets"`、`emptyOutDir: false`，只覆盖这一个文件，不碰 `options.json`）。构建后 `plainScript` 把 `<script type="module" crossorigin>` 降成 `<script defer>`——WebView2 从本地文件加载时会拦 module，白屏就是这么来的。
- **检查**：`npm run check` 只跑 `vue-tsc --noEmit`，不写盘；`npm run build` 是 check 通过后再构建。

## 三条注意

- 三页的数据都在页面内存里；换新对象才算改动，版本表内层改完要通知刷新。
- 保存只写当前页、只替换该页管的键；旧账号缺段会补空数组。
- 改界面要重新构建 `assets/config.html` 再点「刷新」；画布尺寸只有一处。

## 相邻

- 游戏规则与本体字段：`docs/rules.md`。
- 执行端：`docs/exec.md`；文档地图：`docs/map.md`。
- 代码风格：`docs/personal/style.md`；git 约定：`docs/personal/git.md`。

## 自检

`cd ui && npm run check`；build 在 DSH 外跑，进 BGI 开面板点三页。
