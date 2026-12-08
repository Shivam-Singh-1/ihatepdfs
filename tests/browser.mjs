import { chromium } from "@playwright/test";
import { unzipSync } from "fflate";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const base = process.env.TEST_ORIGIN || "http://127.0.0.1:4173";
const browser = await chromium.launch({
  channel: process.env.TEST_BROWSER || "msedge",
  headless: true,
});
const ctx = await browser.newContext({ acceptDownloads: true });
const page = await ctx.newPage();
const errors = [],
  outbound = [];
page.on("pageerror", (e) => errors.push(e.message));
ctx.on("request", (r) => {
  if (
    r.method() !== "GET" ||
    (/^https?:/.test(r.url()) && !r.url().startsWith(base))
  )
    outbound.push(r.url());
});
const go = async (path) => {
  await page.goto(base + "/" + path + "/");
  await page.locator("input[type=file]").waitFor({ state: "attached" });
};
const pick = async (files) => {
  await page.locator("input[type=file]").setInputFiles(files);
  await page
    .getByRole("button", { name: "Clear files", exact: true })
    .waitFor();
  const error = await page.locator("[role=alert]").allTextContents();
  assert.deepEqual(error, []);
};
const run = async (name) => {
  await page.getByRole("button", { name, exact: true }).click();
  await Promise.race([
    page.getByText("Your file is ready").waitFor({ timeout: 90000 }),
    page
      .locator("[role=alert]")
      .waitFor()
      .then(async () => {
        throw Error(await page.locator("[role=alert]").innerText());
      }),
  ]);
  const d = page.waitForEvent("download");
  await page.getByText("Download file", { exact: true }).click();
  return readFile(await (await d).path());
};
const pdf = (name, buffer) => ({ name, mimeType: "application/pdf", buffer });
try {
  await page.goto(base);
  await page.getByRole("button", { name: "Convert", exact: true }).click();
  assert.equal(await page.locator(".card:visible").count(), 2);
  await go("jpg-to-pdf");
  const image = Buffer.from(
    await page.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 80;
      c.height = 120;
      const g = c.getContext("2d");
      g.fillStyle = "#f67966";
      g.fillRect(0, 0, 80, 120);
      return c.toDataURL("image/jpeg").split(",")[1];
    }),
    "base64",
  );
  await pick([{ name: "cover.jpg", mimeType: "image/jpeg", buffer: image }]);
  const single = await run("JPG to PDF");
  assert.equal(single.subarray(0, 5).toString(), "%PDF-");
  console.log("JPG to PDF passed");
  await page.getByRole("button", { name: "Merge PDF", exact: true }).click();
  await page.getByText("photos.pdf", { exact: true }).waitFor();
  await pick([pdf("second.pdf", single)]);
  await page.getByText("Arrange individual pages").first().click();
  await page.getByAltText("Preview of page 1").first().waitFor();
  await page.getByLabel("Rotate page 1", { exact: true }).first().click();
  const merged = await run("Merge PDF");
  console.log("Merge and OPFS handoff passed");
  await go("split-pdf");
  await pick([pdf("two.pdf", merged)]);
  await page.getByLabel("Split mode").selectOption("Every page");
  const parts = unzipSync(await run("Split PDF"));
  assert.equal(Object.keys(parts).length, 2);
  console.log("Split PDF passed");
  await go("compress-pdf");
  await pick([pdf("two.pdf", merged)]);
  const compressed = await run("Compress PDF");
  assert.ok(compressed.length <= merged.length);
  console.log("Compression size guard passed");
  await go("pdf-to-jpg");
  await pick([pdf("two.pdf", merged)]);
  const jpgs = unzipSync(await run("PDF to JPG"));
  assert.equal(Object.keys(jpgs).length, 2);
  assert.equal(jpgs["page-001.jpg"][0], 255);
  console.log("PDF to JPG passed");
  await page.getByRole("button", { name: "Clear files", exact: true }).click();
  await page.getByText("Your file is ready").waitFor({ state: "detached" });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await ctx.setOffline(true);
  await go("merge-pdf");
  await pick([pdf("one.pdf", single), pdf("two.pdf", single)]);
  await run("Merge PDF");
  console.log("Offline merge passed");
  await ctx.setOffline(false);
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto(base);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.deepEqual(outbound, []);
  assert.deepEqual(errors, []);
  console.log("Mobile layout, browser errors and network checks passed");
} finally {
  await browser.close();
}
