const fs = require("node:fs/promises");
const path = require("node:path");
const sharp = require("sharp");
const pngToIco = require("png-to-ico");

const root = path.join(__dirname, "..");
const publicDir = path.join(root, "public");
const source = path.join(publicDir, "favicon.svg");

async function generate() {
  const sizes = [32, 48, 120, 180];
  const [small, medium, search, apple] = await Promise.all(sizes.map(size =>
    sharp(source).resize(size, size).png().toBuffer(),
  ));
  const ico = await pngToIco([small, medium]);
  await Promise.all([
    fs.writeFile(path.join(publicDir, "favicon.ico"), ico),
    fs.writeFile(path.join(root, "src/app/favicon.ico"), ico),
    fs.writeFile(path.join(publicDir, "favicon-32x32.png"), small),
    fs.writeFile(path.join(publicDir, "favicon-120x120.png"), search),
    fs.writeFile(path.join(publicDir, "apple-touch-icon.png"), apple),
  ]);
}

generate().catch(error => {
  console.error("Favicon generation failed:", error);
  process.exitCode = 1;
});
