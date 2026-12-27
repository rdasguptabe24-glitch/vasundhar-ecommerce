// Only public assets go to the CDN. Keep server code and environment files private.
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "../..");
const out = path.join(root, "backend/dist");
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
for (const file of fs.readdirSync(root)) {
  if (!/^[a-z-]+\.html$/.test(file)) continue;
  let html = fs.readFileSync(path.join(root, file), "utf8");
  if (/^(admin.*|cart|login|signup|orders|myorders|profile)\.html$/.test(file))
    html = html.replace(
      "</head>",
      '<meta name="robots" content="noindex">\n</head>',
    );
  fs.writeFileSync(path.join(out, file), html);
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

// Resize the public copies only. Keep the original photographs in the repository.
async function optimizeCategories() {
  const sharp = require("sharp");
  // Provide a JPEG version of the skirt set for the storefront and older browsers.
  await sharp(path.join(root, "backend/uploads/red-white-skirt-set.webp"))
    .jpeg({ quality: 90, mozjpeg: true })
    .toFile(path.join(out, "uploads/red-white-skirt-set.jpeg"));
  for (const file of ["Saree.jpg", "kurti.jpg", "Jewellery.jpg"]) {
    await sharp(path.join(root, "images", file))
      .rotate()
      .resize({ width: 1080, withoutEnlargement: true })
      .jpeg({ quality: 84, mozjpeg: true })
      .toFile(path.join(out, "images", file));
  }
}
optimizeCategories().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
