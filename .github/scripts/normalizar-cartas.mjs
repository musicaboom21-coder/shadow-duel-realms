import fs from "node:fs/promises";
import path from "node:path";

const cardsPath = "public/card-catalog.json";
const cardsDir = "public/cards";
const cards = JSON.parse(await fs.readFile(cardsPath, "utf8"));
const files = (await fs.readdir(cardsDir, { withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map((entry) => entry.name);

const normalize = (value) => value
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLocaleLowerCase("es")
  .replace(/[^a-z0-9]/g, "");

const codeOwners = new Map();
for (const card of cards) {
  const code = String(card.cardCode || "").trim().toUpperCase();
  if (!code) continue;
  const owners = codeOwners.get(code) || [];
  owners.push(card.name);
  codeOwners.set(code, owners);
}

const cardsByName = new Map();
for (const card of cards) {
  const key = normalize(card.name || "");
  if (!key) continue;
  const matches = cardsByName.get(key) || [];
  matches.push(card);
  cardsByName.set(key, matches);
}

let renamed = 0;
let removedIdenticalDuplicates = 0;
let skipped = 0;
let catalogChanged = false;

for (const filename of files) {
  const extension = path.extname(filename).toLowerCase();
  if (![".jpeg", ".jpg"].includes(extension)) continue;

  const base = path.basename(filename, extension)
    .replace(/\s+[—–-]\s+[A-Z]{2,}[0-9]*-\d+\s*$/i, "")
    .trim();
  const matches = cardsByName.get(normalize(base)) || [];
  if (matches.length !== 1) {
    if (matches.length > 1) {
      console.log("AMBIGUOUS CARD NAME; left unchanged:", filename);
      skipped++;
    }
    continue;
  }

  const card = matches[0];
  const code = String(card.cardCode || "").trim().toUpperCase();
  if (!code || (codeOwners.get(code) || []).length !== 1) {
    console.log("MISSING OR DUPLICATE CARD CODE; left unchanged:", filename, code);
    skipped++;
    continue;
  }

  const targetName = \`${card.name} — ${code}.jpeg\`;
  const sourcePath = path.join(cardsDir, filename);
  const targetPath = path.join(cardsDir, targetName);

  if (filename === targetName) {
    const expectedUrl = \`/cards/${encodeURIComponent(targetName)}\`;
    if (card.fullCardImage !== expectedUrl) {
      card.fullCardImage = expectedUrl;
      catalogChanged = true;
    }
    continue;
  }

  try {
    await fs.access(targetPath);
    const [sourceBytes, targetBytes] = await Promise.all([
      fs.readFile(sourcePath),
      fs.readFile(targetPath)
    ]);
    if (sourceBytes.equals(targetBytes)) {
      await fs.unlink(sourcePath);
      removedIdenticalDuplicates++;
      console.log("REMOVED IDENTICAL EXTRA COPY:", filename);
    } else {
      console.log("NAME COLLISION; both files preserved:", filename, targetName);
      skipped++;
      continue;
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    await fs.rename(sourcePath, targetPath);
    renamed++;
    console.log("RENAMED:", filename, "->", targetName);
  }

  const expectedUrl = \`/cards/${encodeURIComponent(targetName)}\`;
  if (card.fullCardImage !== expectedUrl) {
    card.fullCardImage = expectedUrl;
    catalogChanged = true;
  }
}

if (catalogChanged) {
  await fs.writeFile(cardsPath, \`${JSON.stringify(cards, null, 2)}\n\`, "utf8");
}

console.log(JSON.stringify({
  renamed,
  removedIdenticalDuplicates,
  skipped,
  catalogChanged
}, null, 2));
