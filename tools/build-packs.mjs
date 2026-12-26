/**
 * Compile packs-src/*.json into the LevelDB compendiums Foundry loads, then
 * read each one back and stop the release if anything is missing or changed.
 */
import fs from "node:fs";
import path from "node:path";
import { compilePack, extractPack } from "@foundryvtt/foundryvtt-cli";

const manifest = JSON.parse(fs.readFileSync("system.json", "utf8"));
const tmp = fs.mkdtempSync(path.join(process.cwd(), ".packs-"));
const canon = v => JSON.stringify(v, (k, x) => x && typeof x === "object" && !Array.isArray(x)
  ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x);
try {
  for (const pack of manifest.packs) {
    const docs = JSON.parse(fs.readFileSync(`packs-src/${pack.name}.json`, "utf8"));
    const src = path.join(tmp, pack.name), check = path.join(tmp, `${pack.name}-check`);
    fs.mkdirSync(src);
    for (const d of docs) fs.writeFileSync(path.join(src, `${d._id}.json`), JSON.stringify(d));
    fs.rmSync(pack.path, { recursive: true, force: true });
    await compilePack(src, pack.path, { log: false });
    await extractPack(pack.path, check, { log: false });
    const back = new Map(fs.readdirSync(check).map(f => JSON.parse(fs.readFileSync(path.join(check, f), "utf8"))).map(d => [d._id, d]));
    if (back.size !== docs.length) throw new Error(`${pack.name}: wrote ${docs.length} documents, read back ${back.size}`);
    for (const d of docs) {
      const b = back.get(d._id);
      if (!b || b.name !== d.name || canon(b.system) !== canon(d.system)) throw new Error(`${pack.name}: "${d.name}" did not survive the round trip`);
    }
    console.log(`${pack.label}: ${docs.length} documents verified`);
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
