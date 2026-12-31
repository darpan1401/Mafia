import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/opt/google/chrome/chrome",
  args: ["--no-sandbox"],
});
const base = process.env.BASE || "file://" + process.cwd() + "/Moonfort.html";
async function open(n, link = base) {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(7500);
  p.on("pageerror", (e) => console.log(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 130));
  });
  await p.goto(link);
  await p.screenshot({ path: "/tmp/home.png" });
  await p.locator("input").first().fill(n);
  return p;
}
const click = (p, s) => p.getByText(s, { exact: true }).first().click();
const qr = async (p, to) =>
  to.locator("[type=file]").setInputFiles({
    name: "qr.png",
    mimeType: "image/png",
    buffer: await p.locator(".qr").screenshot(),
  });
async function pair(h, p) {
  await click(h, "Pair offline");
  await click(p, "Pair offline");
  await qr(h, p);
  await p.locator(".qr").waitFor();
  await click(h, "Scan player reply");
  await qr(p, h);
  await p.getByText("In the courtyard").waitFor();
}
try {
  const h = await open("Boss");
  await click(h, "Host a game");
  const players = [];
  if (process.env.ONLINE) {
    let link;
    if (base.startsWith("file")) await click(h, "Enable code • online");
    else {
      const input = h.getByLabel("Room link", { exact: true });
      await input.waitFor({ timeout: 20000 });
      link = await input.inputValue();
      const code = await h.locator(".code").innerText();
      assert.ok(link.startsWith(base + "#room/" + code + "/"));
      const guest = await open("From invite", link);
      assert.equal(await guest.getByLabel("Room code").count(), 0);
      await click(guest, "Join room");
      await guest.getByText("In the courtyard").waitFor({ timeout: 18000 });
      await h.getByText("From invite", { exact: true }).waitFor();
      console.log("automatic invitation passed");
      const invalid = await open(
        "Expired",
        link.slice(0, -1) + (link.endsWith("0") ? "1" : "0"),
      );
      await click(invalid, "Join room");
      await invalid.getByText(/Room link expired/).waitFor({ timeout: 18000 });
      console.log("stale invite rejected");
    }
    const p = await open("Online");
    await click(p, "Join code");
    await p
      .locator('[aria-label="Room code"]')
      .fill(await h.locator(".code").innerText());
    await click(p, "Join room");
    await p.getByText("In the courtyard").waitFor({ timeout: 18000 });
    console.log("online pass");
    if (link) {
      h.on("dialog", (d) => d.accept());
      await click(h, "End room");
      await h.getByText("Host a game").waitFor();
      assert.equal(await h.getByText("Resume host room").count(), 0);
      const late = await open("Late", link);
      await click(late, "Join room");
      await late.getByRole("alert").waitFor({ timeout: 18000 });
      assert.equal(await late.getByText("In the courtyard").count(), 0);
      console.log("end room passed");
    }
  } else {
    for (let i = 1; i <= Number(process.env.SEATS || 4); i++) {
      const p = await open("Guest" + i);
      players.push(p);
      await pair(h, p);
      console.log("paired", i);
    }
    if (process.env.SEATS === "15") {
      await click(h, "+");
      await click(h, "+");
      await h.getByText("3 traitors · 12 civilians").waitFor();
    }
    await click(h, "Shuffle & deal");
    await h.getByText("Draw card", { exact: true }).waitFor();
    await h.screenshot({ path: "/tmp/game.png" });
    for (const p of players) {
      await click(p, "Peek at my role");
      assert.equal(await p.locator(".card").count(), 3);
    }
    const active = (
      await Promise.all(
        players.map(async (p) =>
          (await p.getByText("Draw card", { exact: true }).count()) ? p : null,
        ),
      )
    ).find(Boolean);
    await click(active, "Draw card");
    await h.locator(".event,.card:nth-child(4)").first().waitFor();
    for (let j = 0; j < 8; j++) {
      await h.waitForTimeout(180);
      if (await h.locator(".event").count()) await click(h, "Continue & draw");
      else break;
    }
    assert.equal(await h.locator(".card").count(), 4);
    await h.locator(".card").first().click();
    await click(h, "Discard");
    await h.getByText("Draw card", { exact: true }).waitFor();
    if (!base.startsWith("file")) {
      await h.evaluate(() => navigator.serviceWorker.ready.then(() => true));
      await h.context().setOffline(true);
      await h.reload();
      await click(h, "Resume host room");
      await h.getByText("Draw card", { exact: true }).waitFor();
    }
    console.log("pass");
  }
} catch (e) {
  for (const c of browser.contexts())
    for (const p of c.pages())
      console.log((await p.locator("body").innerText()).slice(0, 400));
  throw e;
} finally {
  await browser.close();
}
