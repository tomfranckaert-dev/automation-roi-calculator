/** Captures README screenshots and GIF frames from the built site. Usage: npm run build && npx vite preview --port 4175, then: node scripts/screenshots.mjs <frames-dir> */
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const BASE = "http://localhost:4175/";
const framesDir = process.argv[2] ?? "frames";
mkdirSync(framesDir, { recursive: true });
mkdirSync("docs/screenshots", { recursive: true });
const browser = await chromium.launch();

// Desktop screenshots
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
for (const [route, file, selector] of [["processes", "processes", "#process-table"], ["matrix", "pick-chart", "#chart-pick svg"], ["roadmap", "roadmap", "#chart-roadmap svg"], ["report", "report", "#report-page .top3"]]) {
  await page.goto(`${BASE}#/${route}`);
  await page.waitForSelector(selector);
  await page.waitForTimeout(1200);
  if (route === "matrix") await page.locator("#chart-pick").screenshot({ path: `docs/screenshots/${file}.png` });
  else await page.screenshot({ path: `docs/screenshots/${file}.png`, fullPage: route === "report" });
}

// Mobile screenshot of the PICK chart
const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await mobile.goto(`${BASE}#/matrix`);
await mobile.waitForSelector("#chart-pick svg");
await mobile.waitForTimeout(1200);
await mobile.locator("#chart-pick").screenshot({ path: "docs/screenshots/pick-chart-mobile.png" });

// GIF frames: click-to-filter, then the guided tour
const g = await browser.newPage({ viewport: { width: 1100, height: 720 } });
let n = 0;
const frame = async (wait = 700) => { await g.waitForTimeout(wait); await g.screenshot({ path: `${framesDir}/f${String(n++).padStart(2, "0")}.png` }); };
await g.goto(`${BASE}#/matrix`);
await g.waitForSelector("#chart-pick svg");
await frame(1200);
await g.locator('.chip[data-dept="Finance"]').click(); await frame();
await g.locator('.chip[data-dept="Customer Service"]').click(); await frame();
await g.keyboard.press("Escape"); await frame();
await g.locator("#tour-start").click(); await frame(1200);
for (let i = 0; i < 5; i++) { await g.locator("#tour-next").click(); await frame(1300); }
console.log(`frames: ${n}`);
await browser.close();
