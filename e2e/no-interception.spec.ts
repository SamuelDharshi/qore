import { readdirSync, readFileSync } from "node:fs";
import { test, expect } from "./helpers";

// This suite must hit the real system. The patterns are assembled from parts so
// this file does not match its own search.
const FORBIDDEN = [
  "page" + ".route", "context" + ".route", "route" + ".fulfill", "routeFrom" + "HAR",
  "addInit" + "Script", "setOffline" + "Mode", "mo" + "ck", "st" + "ub",
];

test("NOINT-01 no spec intercepts, replaces or replaces a network call", () => {
  const files = readdirSync("e2e").filter((f) => f.endsWith(".ts") && f !== "no-interception.spec.ts");
  expect(files.length).toBeGreaterThan(5);
  const config = readFileSync("playwright.config.ts", "utf8");
  for (const file of [...files.map((f) => `e2e/${f}`), "playwright.config.ts"]) {
    const text = file === "playwright.config.ts" ? config : readFileSync(file, "utf8");
    for (const needle of FORBIDDEN) {
      // allow the words in prose that explain the rule itself
      const code = text.split("\n").filter((l) => !l.trim().startsWith("//") && !l.trim().startsWith("*"));
      expect(code.join("\n").includes(needle), `${file} contains "${needle}"`).toBe(false);
    }
  }
});
