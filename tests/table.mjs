import { chromium } from "playwright-core";
import { make, join, move } from "../src/game.ts";
import assert from "node:assert/strict";
const g = make("123456");
for (let i = 1; i <= 4; i++)
  join(g, String(i).padStart(32, "0"), "Player " + i);
move(g, "host", { type: "start", rev: g.rev });
g.pile.push("torch", "caravan");
move(g, "host", { type: "draw", rev: g.rev });
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/opt/google/chrome/chrome",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 740 } });
  page.setDefaultTimeout(3500);
  page.on("dialog", (d) => d.accept());
  await page.goto("file://" + process.cwd() + "/public/index.html");
  await page.evaluate((g) => {
    localStorage.setItem("mf:game", JSON.stringify(g));
    localStorage.setItem("mf:name", "Host");
  }, g);
  await page.reload();
  const click = (s) => page.getByText(s, { exact: true }).first().click();
  await click("Resume host room");
  await click("Continue & draw");
  await page.locator(".card").last().click();
  assert.equal(await page.locator("select option").count(), 4);
  await page.locator("select").selectOption({ index: 1 });
  await click("Play card");
  for (let i = 0; i < 3; i++) {
    assert.equal(await page.getByText("Draw card", { exact: true }).count(), 1);
    await click("Draw card");
    while (await page.locator(".event").count()) await click("Continue & draw");
    await page.locator(".card").first().click();
    await click("Discard");
  }
  await page.getByText("Council vote", { exact: true }).waitFor();
  await click("Close voting early");
  if (await page.getByText("Night falls").count())
    await click("Close voting early");
  await click("Return to lobby");
  await page.getByText("Shuffle & deal").waitFor();
  console.log("Card selection, event, council and reset passed");
} finally {
  await browser.close();
}
