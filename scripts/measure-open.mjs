import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const ticks = Number(execFileSync("getconf", ["CLK_TCK"]));
const pageSize = Number(execFileSync("getconf", ["PAGESIZE"]));
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { REQUIRED_MODULE_FILES } from "../src/js/module.js";

const fixture = process.argv[2];
if (!["native", "big"].includes(fixture)) throw new Error("Choose native or big");
const folder = resolve(fixture === "native" ? "tests/fixtures/native_sav_and_module" : "big-diff-module");
const save = fixture === "native" ? resolve(folder, "sg00.sav") : resolve("tests/fixtures/sg00-big-diff-module.sav");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
try {
  const cdp = await browser.newBrowserCDPSession();
  const page = await browser.newPage({ offline: true });
  page.setDefaultTimeout(120000);
  await page.addInitScript(() => {
    window.stalls = [];
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) window.stalls.push(Math.round(entry.duration));
    }).observe({ type: "longtask" });
  });
  await page.goto(pathToFileURL(resolve("dist/index.html")).href);
  const ids = new Set();
  let discovering = false;
  async function discover() {
    if (discovering) return;
    discovering = true;
    try {
      const { processInfo } = await cdp.send("SystemInfo.getProcessInfo");
      for (const process of processInfo) ids.add(process.id);
    } finally { discovering = false; }
  }
  await discover();
  function sample() {
    let rss = 0;
    const cpu = new Map();
    for (const id of ids) {
      try {
        const stat = readFileSync(`/proc/${id}/stat`, "utf8");
        const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
        cpu.set(id, (Number(fields[11]) + Number(fields[12])) / ticks);
        rss += Number(fields[21]) * pageSize / 1024;
      } catch (e) { if (e.code !== "ENOENT") throw e; ids.delete(id); }
    }
    return { at: performance.now(), cpu, rss };
  }
  for (const mode of ["import", "reopen"]) {
    await page.evaluate(() => { window.stalls = []; });
    let previous = sample();
    const started = previous.at;
    let peak = 0, busy = 0, rss = 0, samples = 0;
    const timer = setInterval(() => {
      if (samples % 5 === 0) void discover().catch(() => {});
      const next = sample();
      const dt = next.at - previous.at;
      let seconds = 0;
      for (const [id, cpu] of next.cpu) seconds += cpu - (previous.cpu.get(id) ?? cpu);
      const percent = 100000 * seconds / dt;
      peak = Math.max(peak, percent);
      if (percent >= 90) busy += dt;
      rss = Math.max(rss, next.rss);
      previous = next;
      samples++;
    }, 100);
    try {
      if (mode === "import") {
        await page.locator("#save-file").setInputFiles(save);
        await page.locator("#module-files-manual").setInputFiles(REQUIRED_MODULE_FILES.map(name => resolve(folder, name)));
        await page.locator(".statusbar").getByText(/Module ready/).waitFor();
        await page.locator("#add-save-entry").click();
      } else await page.reload();
      await page.locator(".statusbar").getByText(/Save parsed|Selected module does not match/).waitFor();
      const elapsed = Math.round(performance.now() - started);
      const stalls = await page.evaluate(() => window.stalls);
      console.log(JSON.stringify({ fixture, mode, elapsed, samples, peak: Math.round(peak), busy: Math.round(busy),
        rssMiB: Math.round(rss / 1024), longTasks: stalls.length, longestMs: Math.max(0, ...stalls) }));
    } finally { clearInterval(timer); }
  }
} finally { await browser.close(); }
