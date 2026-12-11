import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const template = await readFile(new URL("src/index.template.html", root), "utf8");
const css = await readFile(new URL("src/styles/main.css", root), "utf8");
const inlineDataPlugin = {
  name: "inline-wmmx-data",
  setup(build) {
    build.onLoad({ filter: /\.wmmx$/ }, async ({ path }) => ({
      contents: `export default ${JSON.stringify(await readFile(path, "utf8"))};`,
      loader: "js",
    }));
  },
};
const workerBuild = await build({
  entryPoints: [new URL("src/js/save-worker.js", root).pathname],
  bundle: true,
  format: "iife",
  target: ["es2020"],
  minify: true,
  write: false,
  legalComments: "none",
});
const workerSource = workerBuild.outputFiles[0].text;
const inlineWorkerPlugin = {
  name: "inline-save-worker",
  setup(build) {
    build.onResolve({ filter: /^virtual:warbender-save-worker$/ }, () => ({ path: "save-worker-source", namespace: "warbender" }));
    build.onLoad({ filter: /.*/, namespace: "warbender" }, () => ({
      contents: `export default ${JSON.stringify(workerSource)};`,
      loader: "js",
    }));
  },
};
const { outputFiles } = await build({
    entryPoints: [new URL("src/js/app.js", root).pathname],
    bundle: true,
    format: "iife",
    target: ["es2020"],
    minify: true,
    write: false,
    legalComments: "none",
    plugins: [inlineDataPlugin, inlineWorkerPlugin],
  });
const html = template
  .replace("/* CSS_BUNDLE */", () => css)
  .replace("/* JS_BUNDLE */", () => outputFiles[0].text);
await mkdir(new URL("dist/", root), { recursive: true });
await writeFile(new URL("dist/index.html", root), html);
console.log("Built standalone dist/index.html with Lime CSR bundled for file:// use.");
