import { build } from "esbuild";
import { Resvg } from "@resvg/resvg-js";
import fs from "node:fs";
import { createHash } from "node:crypto";
const read = (f) => fs.readFileSync(f, "utf8"),
  write = (f, d) => fs.writeFileSync("public/" + f, d);
fs.mkdirSync("public", { recursive: true });
await build({
  entryPoints: ["src/main.ts", "src/style.css"],
  outdir: "public",
  entryNames: "app",
  minify: true,
  bundle: true,
  define: { "process.env.NODE_ENV": '"production"', __DEV__: "false" },
  loader: { ".woff2": "dataurl", ".svg": "dataurl", ".mp3": "dataurl" },
  legalComments: "eof",
});
const logo = read("src/icon.svg");
// Keep the lettering inside the safe circle when Android crops adaptive icons.
function renderIcon(size, scale = 1) {
  const appIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
  <rect width="512" height="512" fill="#100e10"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${logo}</g>
 </svg>`;
  return new Resvg(appIcon, { fitTo: { mode: "width", value: size } })
    .render()
    .asPng();
}
for (const size of [192, 512]) write(size + ".png", renderIcon(size));
write("apple-touch-icon.png", renderIcon(180, 0.92));
write("maskable.png", renderIcon(512, 0.75));
write("manifest.webmanifest", read("src/manifest.webmanifest"));
const templates = fs
  .readdirSync("src", { recursive: true })
  .filter((path) => path.endsWith(".html") && path !== "index.html")
  .sort()
  .map((path) => read("src/" + path))
  .join("\n");
const html = read("src/index.html").replace(
  "<!-- templates -->",
  () => templates,
);
write("index.html", html);
write("THIRD-PARTY.txt", read("THIRD-PARTY.txt"));
const js = read("public/app.js"),
  css = read("public/app.css");
const standalone = html
  .replace(/<link\s+rel="(manifest|icon|apple-touch-icon)"[^>]*>/g, "")
  .replace(/<link\s+rel="stylesheet"[^>]*>/, () => "<style>" + css + "</style>")
  .replace('<script defer src="./app.js"></script>', "")
  .replace(
    "</body>",
    () =>
      "<script>" +
      js.replaceAll(/<\/script/gi, "<\\/script") +
      "</script></body>",
  );
fs.writeFileSync("Mafia.html", standalone);
const version = createHash("sha256")
  .update(
    js +
      css +
      html +
      read("src/sw.ts") +
      read("build.mjs") +
      logo +
      read("public/manifest.webmanifest"),
  )
  .digest("hex")
  .slice(0, 12);
await build({
  entryPoints: ["src/sw.ts"],
  outfile: "public/sw.js",
  bundle: true,
  minify: true,
  define: { CACHE_VERSION: JSON.stringify(version) },
});
