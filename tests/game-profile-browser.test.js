import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { chromium } from "playwright";

test("profile ID fingerprints match SHA-256 in a browser without WebCrypto", async () => {
  const bundle = await build({ entryPoints: ["src/js/game/profiles/compatibility.js"], bundle: true, format: "iife", globalName: "ProfileCompatibility", write: false });
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  try {
    const page = await browser.newPage();
    await page.setContent("<!doctype html><meta charset=utf-8>");
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const result = await page.evaluate(() => ({
      webCrypto: typeof crypto?.subtle,
      abc: ProfileCompatibility.sha256Hex("abc"),
      ids: ProfileCompatibility.fingerprintIds(["a", "b"]),
    }));
    assert.equal(result.abc, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    assert.equal(result.ids, "7e18f737311b2dc3b2f269dd78396b0351f14fb66efa879f768cb23181883c78");
  } finally { await browser.close(); }
});
