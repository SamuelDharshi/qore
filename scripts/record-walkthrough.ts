// pnpm exec tsx scripts/record-walkthrough.ts
// Records a slow, narrated tour of the running app: the landing page with its
// scroll animation, the docs, and every tab of the tool. The data on screen is
// real: the scan calls the crew, the AI models and the live QoreChain testnet.
// Captions explain each page. Output: recordings/evac-walkthrough.webm
import { chromium, type Locator } from "@playwright/test";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const OUT = "recordings";
// RECORD_SHORT=1 makes the 3-minute cut the submission form asks for: shorter holds and the
// wait for the crew shown as a time-lapse (said so on screen). Everything shown is still real.
const SHORT = process.env.RECORD_SHORT === "1";
const FILE = `${OUT}/${SHORT ? "evac-pitch-3min" : "evac-walkthrough"}.webm`;
const TWIN = "qor1dn36y662n0p7qjnlxq6e936zlqkxs56ndf2adx";
const OWNER = "qor1a0t2e3hhn8xt8emrx8y5r0thhxv8w2g3r8merw";
const VAULT = readFileSync("contracts/src/templates/OpenVault.sol", "utf8");

mkdirSync(OUT, { recursive: true });
rmSync(FILE, { force: true });

// Playwright's own recorder needs a VP8 encoder that the ffmpeg build on some machines
// lacks, so frames are captured from the browser's screencast and encoded here (VP9).
function findFfmpeg(): string {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  const roots = [process.env.PLAYWRIGHT_BROWSERS_PATH, join(process.env.LOCALAPPDATA ?? "", "ms-playwright"), join(homedir(), ".cache", "ms-playwright"), join(homedir(), "Library", "Caches", "ms-playwright")].filter(Boolean) as string[];
  for (const root of roots) {
    if (!existsSync(root)) continue;
    for (const dir of readdirSync(root).filter((d) => d.startsWith("ffmpeg"))) {
      const exe = readdirSync(join(root, dir)).find((f) => f === "ffmpeg" || f.startsWith("ffmpeg-"));
      if (exe) return join(root, dir, exe);
    }
  }
  return "ffmpeg";
}

const browser = await chromium.launch({
  headless: true,
  args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"],
});
const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });

// A visible cursor and a caption bar, because recordings show neither.
// Sent as a plain string so the TypeScript runner cannot inject helpers into it.
await context.addInitScript({
  content: `
    (() => {
      const make = () => {
        if (document.getElementById("__cursor")) return;
        const dot = document.createElement("div");
        dot.id = "__cursor";
        dot.style.cssText = "position:fixed;z-index:2147483647;width:22px;height:22px;border-radius:50%;border:2px solid #ffd60a;background:rgba(255,214,10,.25);pointer-events:none;transform:translate(-50%,-50%);left:-50px;top:-50px;transition:width .12s,height .12s";
        document.documentElement.appendChild(dot);
        addEventListener("mousemove", (e) => { dot.style.left = e.clientX + "px"; dot.style.top = e.clientY + "px"; }, { passive: true });
        addEventListener("mousedown", () => { dot.style.width = dot.style.height = "14px"; });
        addEventListener("mouseup", () => { dot.style.width = dot.style.height = "22px"; });
        const bar = document.createElement("div");
        bar.id = "__caption";
        bar.style.cssText = "position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483646;max-width:980px;width:calc(100% - 64px);padding:14px 20px;border-radius:12px;background:rgba(5,5,5,.92);border:1px solid #ffd60a;color:#f4f1e6;text-align:center;font:500 20px/1.45 'Space Grotesk',system-ui,sans-serif;opacity:0;transition:opacity .45s;pointer-events:none";
        document.documentElement.appendChild(bar);
        window.__caption = (t) => { bar.style.opacity = t ? "1" : "0"; if (t) bar.textContent = t; };
      };
      if (document.readyState === "loading") addEventListener("DOMContentLoaded", make); else make();
    })();
  `,
});

const page = await context.newPage();

const ffmpeg = spawn(
  findFfmpeg(),
  ["-loglevel", "error", "-y", "-framerate", "25", "-f", "image2pipe", "-c:v", "mjpeg", "-i", "pipe:0",
   "-c:v", "libvpx-vp9", "-b:v", "2500k", "-deadline", "realtime", "-cpu-used", "6", "-pix_fmt", "yuv420p", FILE],
  { stdio: ["pipe", "inherit", "inherit"] },
);
const encoded = new Promise<number | null>((resolve) => ffmpeg.on("close", resolve));
let lastFrame: Buffer | undefined;
const cdp = await context.newCDPSession(page);
cdp.on("Page.screencastFrame", async (frame: { data: string; sessionId: number }) => {
  lastFrame = Buffer.from(frame.data, "base64");
  await cdp.send("Page.screencastFrameAck", { sessionId: frame.sessionId }).catch(() => {});
});
// This ffmpeg build has no frame-rate filter, so a constant 25 fps is kept here: on a
// wall-clock schedule, the latest screen frame is sent as many times as are due.
const FPS = 25;
let virtual = 0; // seconds of video; runs slower than the clock during a time-lapse
let lastTick = 0;
let speed = 1;
let written = 0;
const pump = setInterval(() => {
  if (!lastFrame || ffmpeg.stdin.destroyed) return;
  const now = Date.now();
  if (lastTick) virtual += (now - lastTick) / 1000 / speed;
  lastTick = now;
  const due = Math.floor(virtual * FPS) + 1;
  while (written < due) {
    ffmpeg.stdin.write(lastFrame);
    written++;
  }
}, 15);
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: 1280, maxHeight: 720, everyNthFrame: 1 });
const cut = (ms: number) => (SHORT ? Math.max(1800, Math.round(ms * 0.5)) : ms);
const pause = (ms: number) => page.waitForTimeout(SHORT ? Math.round(ms * 0.5) : ms);
const caption = async (text: string) => {
  await page.evaluate(`window.__caption && window.__caption(${JSON.stringify(text)})`);
};
/** Show a caption, hold it long enough to read, optionally keep doing something meanwhile. */
const say = async (text: string, ms = 5200) => {
  await caption(text);
  await page.waitForTimeout(cut(ms));
};

async function glide(target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) return;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 32 });
}
async function click(target: Locator) {
  await glide(target);
  await pause(300);
  await target.click();
}
/** A continuous, eased scroll: this is what shows the 3D scene morphing. */
async function slowScroll(toY: number, ms0: number) {
  const ms = SHORT ? Math.round(ms0 * 0.45) : ms0;
  await page.evaluate(`new Promise((resolve) => {
    const from = window.scrollY, to = ${toY}, duration = ${ms}, start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      window.scrollTo(0, from + (to - from) * e);
      if (t < 1) requestAnimationFrame(step); else resolve();
    };
    requestAnimationFrame(step);
  })`);
}
async function finish() {
  await pause(1500);
  clearInterval(pump);
  await cdp.send("Page.stopScreencast").catch(() => {});
  ffmpeg.stdin.end();
  const code = await encoded;
  await browser.close();
  if (code !== 0) throw new Error(`ffmpeg exited with ${code}`);
  console.log(`saved ${FILE}`);
}
const pageHeight = () => page.evaluate<number>("document.documentElement.scrollHeight - window.innerHeight");
async function type(field: Locator, text: string) {
  await click(field);
  await page.keyboard.type(text, { delay: 35 });
}

// ───────────────────────── 1. the landing page ─────────────────────────
await page.goto(BASE);
await pause(2500);
await say("Evac checks whether a crypto wallet is safe from future quantum attacks, then fixes it with one signature.", 6500);
await say("It runs on the QoreChain testnet. Anyone can check any wallet address. Scanning reads public data and never asks for a key.", 6500);
await caption("");
await pause(800);

// the whole page, slowly, so the scroll animation is visible
const total = await pageHeight();
await say("Scroll down: the dots start scattered, like exposure, and lock into an ordered lattice, like a fixed account.", 1200);
await slowScroll(Math.round(total * 0.2), 5500);
if (process.env.RECORD_QUICK) {
  // smoke test: just enough to prove the captions, cursor and scrolling work
  await finish();
  process.exit(0);
}
await say("The drill: the same attacks, on a practice account, before and after the fix. These are real results from the testnet.", 4800);
await slowScroll(Math.round(total * 0.36), 4500);
await glide(page.locator("#drill .col").first());
await pause(1500);
await glide(page.locator("#drill .col").nth(1));
await say("Before the fix three attacks worked and 0.847 QOR was reachable. After the fix every attack was refused.", 5500);
await slowScroll(Math.round(total * 0.58), 5000);
await say("Four steps: scan the wallet, plan the fix, have three auditors check it, then sign once in your wallet.", 3500);
for (const i of [0, 1, 2, 3]) {
  await glide(page.locator(".cards .card").nth(i));
  await pause(1300);
}
await slowScroll(Math.round(total * 0.8), 5000);
await say("Everything is checkable: these links open the real contracts and transactions on the QoreChain explorer.", 5500);
await glide(page.locator('.chain a.item').first());
await pause(1500);
await slowScroll(total, 5000);
await say("Evac. Same attacker. Same key. Nothing left to take.", 4500);
await caption("");

// back up to the top to show the navbar change
await slowScroll(0, 4500);
await pause(1000);

// ───────────────────────── 2. the docs page ─────────────────────────
await say("The navbar is invisible over the hero and becomes a floating bar once you scroll. Next: the docs.", 1500);
await slowScroll(Math.round(total * 0.3), 1500);
await click(page.locator(".nav").getByRole("link", { name: "Docs" }));
await page.waitForURL(/\/docs/);
await pause(1800);
await say("Docs: a plain explanation of what Evac does, how a plan is checked, and what it does not stop.", 5500);
const docsTotal = await pageHeight();
await slowScroll(Math.round(docsTotal * 0.35), 5500);
await say("A plan is checked three ways: by code, by three AI auditors, and by a smart contract on QoreChain.", 5500);
await slowScroll(Math.round(docsTotal * 0.7), 5000);
await say("It is honest about its limits. For example, it cannot help once a key is already stolen.", 5500);
await slowScroll(docsTotal, 5000);
await say("The contract addresses and transactions are listed here, each linking to the explorer.", 5000);
await caption("");

// ───────────────────────── 3. the tool ─────────────────────────
await slowScroll(0, 2500);
await click(page.locator(".nav").getByRole("link", { name: "Open app" }));
await page.waitForURL(/\/app/);
await pause(1800);
await say("The tool has five tabs. Exposure: paste a wallet address.", 4500);
await type(page.getByPlaceholder("qor1… or 0x…"), TWIN);
await say("This is a practice account. Anyone can paste their own address here.", 3800);
await type(page.getByPlaceholder("leave empty to keep funds here"), OWNER);
await say("Optional: an account to move funds to. It must have a proven post-quantum key, or the plan is refused.", 5500);
await click(page.getByRole("button", { name: "Scan", exact: true }));
await caption("Now the real crew runs: it reads the chain, asks QoreChain's MCP server, plans the fix, and has three auditors check it.");
if (SHORT) {
  await caption("The crew works for about two minutes. Sped up here.");
  speed = 14;
}
await page.getByText("Reachable with the classical key alone").waitFor({ timeout: 480_000 });
speed = 1;
await pause(1500);
await say("The meter: how much an attacker holding only the old key could reach, right now.", 5200);
await slowScroll(520, 2800);
await say("The risk level, and every way an attacker could get in, each with the fix.", 5800);
await slowScroll(900, 2800);
await say("A second opinion from QoreChain's own MCP server confirms the result.", 5200);
await slowScroll(0, 2000);
await caption("");

await click(page.getByRole("tab", { name: "Crew room" }));
await pause(1200);
await say("Crew room: three auditors re-check the plan. Two must sign before anything can be approved.", 5800);
await slowScroll(430, 2800);
await say("Every handoff between agents is a signed work order. The budget only shrinks, and each one links to a real transaction on chain.", 6500);
await slowScroll(0, 2000);
await caption("");

await click(page.getByRole("tab", { name: "Evacuate" }));
await pause(1200);
await say("Evacuate: the exact messages you will sign, once, in your own wallet. The crew never holds your keys.", 6200);
await glide(page.getByRole("button", { name: "Sign once in QoreX" }));
await say("The Sign button only unlocks when two auditors have approved.", 5000);
await caption("");

await click(page.getByRole("tab", { name: "Proof" }));
await pause(1200);
await say("Proof: run the same attacks on a practice account before and after the fix, with a transaction hash for every row.", 6500);
await glide(page.getByRole("button", { name: "Before drill" }));
await say("The real drill results are on the home page, with their transactions on the explorer.", 5200);
await caption("");

await click(page.getByRole("tab", { name: "Contract mode" }));
await pause(1000);
await say("Contract mode: for a contract you own. Paste it, and Evac scans for three QoreChain-specific flaws.", 5500);
await click(page.locator("textarea"));
await page.locator("textarea").fill(VAULT);
await pause(1500);
await click(page.getByRole("button", { name: "Scan patterns" }));
await caption("Scanning with Evac's checks.");
if (SHORT) speed = 6;
await page.getByText("Fixed template available").waitFor({ timeout: 300_000 });
speed = 1;
await pause(1200);
await slowScroll(430, 2500);
await say("It found an admin that a stolen key controls, a check that fails open, and a missing proof of possession, and offers a fixed, tested replacement.", 7500);
await caption("");

// ───────────────────────── 4. the ending ─────────────────────────
await click(page.locator(".shell-top nav").getByRole("link", { name: "Home" }));
await page.waitForURL(`${BASE}/`);
await pause(2000);
await say("Evac: scan any wallet, see how an attacker could get in, fix it with one signature, and prove it works.", 6500);
await say("The contracts are deployed on the QoreChain testnet and checked by ten on-chain tests. Everything on screen is real.", 6500);
await caption("");
await pause(1500);

await finish();
