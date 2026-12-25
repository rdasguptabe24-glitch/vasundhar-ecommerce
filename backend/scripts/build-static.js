// Only public assets go to the CDN. Keep server code and environment files private.
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "../..");
const out = path.join(root, "backend/dist");
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
for (const file of fs.readdirSync(root)) {
  if (/^[a-z-]+\.html$/.test(file))
    fs.copyFileSync(path.join(root, file), path.join(out, file));
}
for (const dir of ["css", "images", "js", "uploads"]) {
  const source = path.join(root, dir === "uploads" ? "backend" : "", dir);
  fs.cpSync(source, path.join(out, dir), {
    recursive: true,
    filter: (file) =>
      fs.statSync(file).isDirectory() ||
      /\.(js|css|png|jpe?g|webp)$/i.test(file),
  });
}
