import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/opt/google/chrome/chrome",
  args: ["--no-sandbox"],
});
const base = process.env.BASE || "file://" + process.cwd() + "/Mafia.html";
async function open(n, link = base) {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(7500);
  p.on("pageerror", (e) => console.log(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 130));
  });
  await p.addInitScript(() => {
    window.cues = [];
    window.sirens = 0;
    const original = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.cues.push(Math.round(this.buffer.duration));
      return original.apply(this, args);
    };
    const oscillatorStart = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      window.sirens++;
      return oscillatorStart.apply(this, args);
    };
  });
  p.on("dialog", (d) => d.accept());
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
  await p.getByText("In the lobby").waitFor();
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
      await guest.getByText("In the lobby").waitFor({ timeout: 18000 });
      await h.getByText("From invite", { exact: true }).waitFor();
      console.log("automatic invitation passed");
      await click(h, "Copy link");
      await h.reload();
      await input.waitFor({ timeout: 20000 });
      assert.equal(await input.inputValue(), link);
      await h.locator(".person .on").waitFor({ timeout: 30000 });
      console.log("same invitation and seat restored after host reload");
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
    await p.getByText("In the lobby").waitFor({ timeout: 18000 });
    console.log("online pass");
    if (link) {
      await click(h, "End room");
      await h.getByText("Host a game").waitFor();
      assert.equal(await h.getByText("Resume host room").count(), 0);
      const late = await open("Late", link);
      await click(late, "Join room");
      await late.getByRole("alert").waitFor({ timeout: 18000 });
      assert.equal(await late.getByText("In the lobby").count(), 0);
      console.log("end room passed");
    }
  } else {
    for (let i = 1; i <= Number(process.env.SEATS || 4); i++) {
      const p = await open("Guest" + i);
      players.push(p);
      await pair(h, p);
      console.log("paired", i);
    }
    const number = players.length;
    if (number >= 6) await h.getByText("+", { exact: true }).first().click();
    if (number === 15) await h.getByText("+", { exact: true }).first().click();
    await h.locator("#discussion").selectOption("15");
    await h.locator("#voting").selectOption("30");
    await click(h, "Start game");
    const seats = await h.evaluate(
      () => JSON.parse(localStorage.getItem("mafia:game")).players,
    );
    const byRole = (r) => seats.filter((x) => x.role === r);
    const phone = (x) => players[seats.indexOf(x)];
    const mafia = byRole("Mafia"),
      cop = byRole("Police")[0],
      doctor = byRole("Healer")[0],
      civ = byRole("Civilian")[0];
    await h.getByText("Night operation").waitFor();
    await h.screenshot({ path: "/tmp/night.png" });
    const pick = (p, target) =>
      phone(p)
        .locator(".targets")
        .getByText(target.name, { exact: true })
        .click();
    await Promise.all(mafia.map((m) => pick(m, civ)));
    await Promise.all(
      [h, ...players].map(async (p) => {
        await p.waitForFunction(() => window.cues.includes(5));
        await p.waitForFunction(() => window.sirens === 1);
        assert.equal(
          await p.locator("body").getAttribute("data-theme"),
          "night",
        );
      }),
    );
    if (mafia.length > 1) {
      assert.equal(
        await phone(mafia[1])
          .locator(".person")
          .getByText("Selected " + civ.name)
          .count(),
        mafia.length,
      );
      assert.equal(
        await phone(civ)
          .getByText(/Selected /)
          .count(),
        0,
      );
    }
    await h
      .getByText("Healer and Police", { exact: true })
      .waitFor({ timeout: 15000 });
    await Promise.all([pick(doctor, doctor), pick(cop, mafia[0])]);
    await h.getByText("Daybreak", { exact: true }).waitFor({ timeout: 15000 });
    for (const p of [h, ...players]) {
      await p.locator(".sweep").waitFor({ state: "attached" });
      await p.waitForFunction(
        () => window.cues.filter((x) => x === 2).length === 1,
      );
      assert.equal(
        await p.locator("body").getAttribute("data-theme"),
        p === phone(civ) ? "fallen" : "day",
      );
    }
    await phone(civ).screenshot({ path: "/tmp/out.png" });
    await h
      .getByRole("button", { name: "Start voting" })
      .waitFor({ timeout: 20000 });
    await click(h, "Start voting");
    for (const seat of seats.filter((x) => x !== civ))
      await pick(seat, seat === mafia[0] ? doctor : mafia[0]);
    await click(h, "End voting");
    await h.getByText("The verdict").waitFor();
    await h
      .locator(".report")
      .getByText(/Role: Mafia/)
      .waitFor();
    await phone(mafia[0]).getByText("You are out").waitFor();
    await Promise.all(
      [h, ...players].map(async (p) => {
        await p.locator(".sweep").waitFor({ state: "attached" });
        await p.waitForFunction(
          () => window.cues.filter((x) => x === 2).length === 2,
        );
        assert.deepEqual(await p.evaluate(() => window.cues), [5, 2, 2]);
        assert.equal(
          await p.locator("body").getAttribute("data-theme"),
          [phone(mafia[0]), phone(civ)].includes(p) ? "fallen" : "day",
        );
      }),
    );
    if (mafia.length > 1) {
      await h.getByText("Night operation").waitFor({ timeout: 12000 });
      await Promise.all(
        [h, ...players].map((p) =>
          p.waitForFunction(() => window.cues[3] === 5),
        ),
      );
    } else
      await h
        .getByRole("heading", { name: "Town wins" })
        .waitFor({ timeout: 12000 });
    console.log("night, elimination, audio, votes and role reveal passed");
  }
} catch (e) {
  for (const c of browser.contexts())
    for (const p of c.pages()) {
      console.log((await p.locator("body").innerText()).slice(0, 400));
      if (p.url().startsWith("file:"))
        console.log(
          "timer",
          await p.evaluate(() => {
            const g = JSON.parse(localStorage.getItem("mafia:game") || "null");
            return g && { phase: g.phase, remaining: g.until - Date.now() };
          }),
        );
    }
  throw e;
} finally {
  await browser.close();
}
