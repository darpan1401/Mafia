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
  loader: { ".woff2": "dataurl", ".svg": "dataurl" },
  legalComments: "eof",
});
const logo = read("src/home/logo.svg");
const appIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="434" height="434">
  <rect width="434" height="434" fill="#80002e"/>
  <g transform="translate(0 74)">${logo}</g>
</svg>`;
for (const size of [192, 512])
  write(
    size + ".png",
    new Resvg(appIcon, { fitTo: { mode: "width", value: size } })
      .render()
      .asPng(),
  );
write(
  "manifest.webmanifest",
  JSON.stringify({
    name: "The Traitors",
    short_name: "The Traitors",
    start_url: "./",
    scope: "./",
    display: "standalone",
    background_color: "#100f20",
    theme_color: "#100f20",
    icons: [192, 512].map((n) => ({
      src: n + ".png",
      sizes: n + "x" + n,
      type: "image/png",
    })),
  }),
);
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
  .replace(/<link rel="(manifest|icon)"[^>]*>/g, "")
  .replace(
    /<link rel="stylesheet"[^>]*>/,
    () => "<style>" + css + "</style>",
  )
  .replace('<script defer src="./app.js"></script>', "")
  .replace(
    "</body>",
    () =>
      "<script>" +
      js.replaceAll(/<\/script/gi, "<\\/script") +
      "</script></body>",
  );
fs.writeFileSync("Moonfort.html", standalone);
const version = createHash("sha256")
  .update(
    js +
      css +
      html +
      read("src/sw.ts") +
      appIcon +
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
