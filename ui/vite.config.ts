import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { viteSingleFile } from "vite-plugin-singlefile";

/**
 * 产物必须是「单个 html」：htmlMask 按路径加载 assets/config.html，
 * 不会跟着去取外链的 js / css，所以全部内联。
 *
 * 另外把 `<script type="module" crossorigin>` 降成 `<script defer>`：
 * WebView2 从本地文件加载时会把 module 当外部模块拦掉，白屏就是这么来的；
 * 而直接去掉脚本又会提前执行、查不到 #app，所以留 defer。
 */
function plainScript(name: string) {
  let outDir = "";
  return {
    name: "acp-plain-script",
    configResolved(c: { root: string; build: { outDir: string } }) {
      outDir = path.resolve(c.root, c.build.outDir);
    },
    closeBundle() {
      const f = path.join(outDir, name);
      if (!fs.existsSync(f)) return;
      const src = fs.readFileSync(f, "utf8");
      fs.writeFileSync(f, src.replace('<script type="module" crossorigin>', "<script defer>"));
    }
  };
}

export default defineConfig({
  base: "./",
  plugins: [vue(), viteSingleFile(), plainScript("config.html")],
  build: {
    // 直接产出到 assets/config.html：游戏按这个路径加载，构建一次就是正式面板
    outDir: "../assets",
    emptyOutDir: false,
    target: "es2019",
    cssCodeSplit: false,
    assetsInlineLimit: 100000000,
    modulePreload: false,
    rollupOptions: {
      input: fileURLToPath(new URL("./config.html", import.meta.url)),
      output: { inlineDynamicImports: true }
    }
  }
});
