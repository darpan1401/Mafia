import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { make, join, move } from "../src/game.ts";
const browser = await chromium.launchPersistentContext("", {
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  executablePath: process.env.CHROME || "/opt/google/chrome/chrome",
  args: ["--no-sandbox"],
});
const site = process.env.BASE || "http://localhost:4212/";
const sizes = [
  [320, 568],
  [360, 740],
  [390, 844],
  [430, 932],
  [568, 320],
  [667, 375],
  [844, 390],
  [768, 1024],
  [1024, 768],
  [1440, 900],
];
try {
  const p = await browser.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const cdp = await p.context().newCDPSession(p);
  await p.goto(site);
  const rules = p.getByRole("dialog", { name: "How to play" });
  await rules.waitFor();
  const box = await p.locator(".rules-modal > .rules-content").boundingBox();
  assert.ok(box.width >= 0.8 * 390 && box.height >= 0.7 * 844);
  await p.getByRole("button", { name: "Close rules" }).click();
  assert.equal(await p.getByRole("dialog").count(), 0);
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  const manifest = await cdp.send("Page.getAppManifest");
  assert.deepEqual(manifest.errors, []);
  assert.equal(JSON.parse(manifest.data).display, "fullscreen");
  assert.deepEqual(
    (await cdp.send("Page.getInstallabilityErrors")).installabilityErrors,
    [],
  );
  console.log("Chrome found no installability errors");
  assert.equal(await p.getByText("Install app").count(), 0);
  const check = async (phase) => {
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height });
      const insets =
        width === 390
          ? { top: 47, bottom: 34 }
          : width === 844
            ? { left: 47, right: 47, bottom: 21 }
            : {};
      await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets });
      const padding = await p.locator("main").evaluate((el) => {
        const css = getComputedStyle(el);
        return {
          top: parseFloat(css.paddingTop),
          bottom: parseFloat(css.paddingBottom),
          left: parseFloat(css.paddingLeft),
          right: parseFloat(css.paddingRight),
        };
      });
      for (const [side, size] of Object.entries(insets))
        assert.ok(padding[side] >= size, side + " safe area");
      await p.evaluate(() => document.fonts.ready);
      const overflow = await p.evaluate(() =>
        [
          ...document.querySelectorAll(
            "html,main,section,.targets,.spread,button,[data-button],.board",
          ),
        ]
          .filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0)
          .map((e) => [e.tagName, e.className, e.scrollWidth, e.clientWidth]),
      );
      assert.deepEqual(
        overflow,
        [],
        phase + width + " " + JSON.stringify(overflow),
      );
      if (width >= 1200) {
        const pageScroll = await p.evaluate(
          () =>
            document.documentElement.scrollHeight >
            document.documentElement.clientHeight + 1,
        );
        assert.equal(pageScroll, false, phase + width + " page scroll");
      }
      if (process.env.SHOTS && [320, 390, 844, 1440].includes(width))
        await p.screenshot({ path: "/tmp/" + phase + width + ".png" });
    }
  };
  await check("start");
  await p.getByText("Full screen", { exact: true }).click();
  await p.waitForFunction(() => !!document.fullscreenElement);
  await p.getByText("Exit full screen").click();
  await p.waitForFunction(() => !document.fullscreenElement);
  // Simulate launching from the installed icon, independently of the browser fullscreen API.
  await p.addInitScript(() => {
    if (sessionStorage.getItem("testInstalled")) {
      const query = window.matchMedia.bind(window);
      window.matchMedia = (value) =>
        query(value === "(display-mode: fullscreen)" ? "all" : value);
    }
  });
  await p.evaluate(() => sessionStorage.setItem("testInstalled", "yes"));
  await p.reload();
  await p.getByRole("button", { name: "Close rules" }).click();
  await p.getByText("Host a game").waitFor();
  assert.equal(await p.getByText("Install app", { exact: true }).count(), 0);
  await p.evaluate(() => sessionStorage.removeItem("testInstalled"));
  const g = make("123456");
  for (let i = 1; i <= 15; i++)
    join(g, String(i).padStart(32, "0"), "LongPlayerName_" + i);
  await p.evaluate((g) => {
    localStorage.setItem("mafia:name", "Host");
    localStorage.setItem("mafia:game", JSON.stringify(g));
  }, g);
  await p.context().setOffline(true);
  await p.goto(site + "?from=home");
  await p.getByText("Resume host room").click();
  await check("lobby");
  move(g, "host", { type: "start", rev: g.rev });
  g.phase = "Night";
  g.round = 1;
  g.until = Date.now() + 10000;
  await p.evaluate(
    (g) => localStorage.setItem("mafia:game", JSON.stringify(g)),
    g,
  );
  await p.evaluate(() => sessionStorage.removeItem("mafia-host"));
  await p.reload();
  await p.getByRole("button", { name: "Close rules" }).click();
  await p.getByText("Resume host room").click();
  await check("turn");
  assert.deepEqual(errors, []);
  console.log(
    "Passed",
    sizes.length,
    "viewport sizes, fullscreen and offline launch",
  );
} finally {
  await browser.close();
}
