import { SNS } from "../config.mjs";

/**
 * Keeps a character's class features in step with their Rank, path and archetypes.
 * Features come from the class-features and archetypes compendiums. Everything added here is marked `auto`,
 * so it can leave again when a Rank drops, an archetype replaces it, or the class goes.
 * Options a player picks (vents, doctrines, frame mods...) are never touched.
 */
const SCOPE = "silicon-and-solstice";
const flagsOf = i => i.flags?.[SCOPE] ?? {};
const idOf = d => d.id ?? d._id;

/** The character's archetypes for one class. */
export const archetypesOf = (actor, className) =>
  actor.items.filter(i => i.type === "feat" && i.system.category === "archetype" && i.system.className === className);

/** Everything the class and its archetypes give at this Rank: [{ doc, free, group }]. */
export function expectedFeatures({ docs, archDocs, className, rank, path, archetypes }) {
  const arch = archetypes.map(flagsOf);
  const gone = new Set(arch.flatMap(a => a.gone ?? []));
  const move = Object.assign({}, ...arch.map(a => a.move ?? {}));
  const names = new Set(archetypes.map(a => a.name));
  const out = [];
  for (const doc of docs) {
    const f = flagsOf(doc);
    if (f.class !== className || !["feature", "path"].includes(f.kind)) continue;
    if (f.kind === "path" && f.path !== path) continue;
    if (f.kind === "feature" && gone.has(doc.name)) continue;
    if ((f.kind === "feature" ? move[doc.name] ?? f.rank : f.rank) <= rank) out.push({ doc, free: false });
  }
  for (const doc of archDocs) {
    const f = flagsOf(doc);
    if (f.class === className && f.kind === "archetypeFeature" && names.has(f.archetype) && f.rank <= rank) out.push({ doc, free: false });
  }
  for (const g of arch.flatMap(a => a.gives ?? [])) {
    const doc = docs.find(d => idOf(d) === g.id);
    if (doc && g.rank <= rank) out.push({ doc, free: g.free });
  }
  return out;
}

/** How many of each option a class has at a Rank, after its archetypes: [{ group, label, unit, max }]. */
export function pickBudgets(className, rank, archetypes) {
  const arch = archetypes.map(flagsOf);
  return (SNS.classPicks[className] ?? []).map(p => {
    let max = p.points ? p.points(rank) : p.ranks.filter(r => r <= rank && !arch.some(a => a.skip?.[p.group] === r)).length;
    if (p.points) max += arch.flatMap(a => a.points?.[p.group] ?? []).filter(r => r <= rank).length;
    return { group: p.group, label: p.label, one: p.one, points: !!p.points, max };
  }).filter(p => p.max > 0);
}

const packDocs = async name => (await game.packs.get(`${SCOPE}.${name}`)?.getDocuments()) ?? [];

/** Add what is missing and remove what no longer applies. Runs one at a time for each character. */
export function syncClass(actor, classItem, options = {}) {
  const run = () => sync(actor, classItem, options).catch(err => console.error("Silicon & Solstice | class features", err));
  const next = (queue.get(actor) ?? Promise.resolve()).then(run);
  queue.set(actor, next);
  return next;
}
const queue = new WeakMap();

async function sync(actor, classItem, { created = false, quiet = false } = {}) {
  const cls = classItem.name;
  if (!actor.items.some(i => i.type === "class" && i.name === cls)) return; // removed in the meantime
  const docs = await packDocs("class-features");
  if (!docs.some(d => flagsOf(d).class === cls)) return; // a homemade class: nothing to add
  const archDocs = await packDocs("archetypes");
  const { levels: rank, path } = classItem.system;
  const archetypes = archetypesOf(actor, cls);
  const want = expectedFeatures({ docs, archDocs, className: cls, rank, path, archetypes });

  // Leave
  const keep = new Set(want.map(w => idOf(w.doc)));
  const sphere = rank > 0 ? archetypes.map(a => flagsOf(a).sphere).find(Boolean) ?? classItem.system.bonusSphere : "";
  const talents = rank > 0 ? archetypes.flatMap(a => flagsOf(a).talents ?? []) : [];
  const stale = actor.items.filter(i => {
    const f = flagsOf(i);
    if (!f.auto || f.from !== cls) return false;
    if (f.gift === "sphere") return i.system.sphere !== sphere;
    if (f.gift === "talent") return !talents.some(t => t.id === f.src);
    if (f.gift === "package") return i.system.sphere !== sphere;
    return !keep.has(f.src);
  });
  if (stale.length) await actor.deleteEmbeddedDocuments("Item", stale.map(i => i.id), { snsReplace: true });

  // Join
  const mark = (doc, extra = {}, free = false) => {
    const o = doc.toObject();
    if (free) o.system.free = true;
    o.flags = { ...o.flags, [SCOPE]: { ...o.flags?.[SCOPE], auto: true, from: cls, src: idOf(doc), ...extra } };
    return o;
  };
  const owned = doc => actor.items.some(i => i.type === doc.type && i.name === doc.name
    && (doc.type === "talent" ? i.system.sphere === doc.system.sphere : ["", cls].includes(i.system.className) && i.system.category === doc.system.category));
  const fresh = want.filter(w => !owned(w.doc)).map(w => mark(w.doc, {}, w.free));

  // The bonus sphere, and any talents an archetype brings
  const notes = [];
  const gifts = [];
  if (sphere) {
    const find = async pack => (await packDocs(pack)).find(d => d.system.role === "sphere" && d.system.sphere === sphere);
    const doc = await find("combat-talents") ?? await find("magic-talents");
    const mine = actor.items.some(i => flagsOf(i).gift === "sphere" && flagsOf(i).from === cls);
    if (doc && !mine) {
      if (!owned(doc)) {
        gifts.push(mark(doc, { gift: "sphere" }, true));
        const pack = classItem.flags?.[SCOPE]?.package;
        const p = pack && (await packDocs("combat-talents")).find(d => d.system.role === "package" && d.system.sphere === sphere && d.name === pack);
        if (p && !owned(p)) gifts.push(mark(p, { gift: "package" }, true));
      } else if (created) notes.push(`${actor.name} already has the ${doc.name}: take a ${sphere} talent instead and tick Free.`);
    }
  }
  for (const t of talents) {
    const doc = (await packDocs(t.pack)).find(d => idOf(d) === t.id);
    if (doc && !owned(doc)) gifts.push(mark(doc, { gift: "talent" }, true));
  }
  if (fresh.length || gifts.length) await actor.createEmbeddedDocuments("Item", [...fresh, ...gifts], { snsAuto: true });

  // Pools: Heat, Flux, Read and the rest. The sheet works out the maximum.
  const pools = {};
  for (const [key, p] of Object.entries(SNS.classPools)) {
    if (p.class !== cls) continue;
    const have = actor.system.resources?.[key];
    if (rank >= (p.rank ?? 1) && (!p.needs || want.some(w => w.doc.name === p.needs))) {
      if (have || Object.values(actor.system.resources ?? {}).some(r => r.name.toLowerCase() === p.label.toLowerCase())) continue;
      pools[`system.resources.${key}`] = { name: p.label, value: p.rest === "full" ? SNS.poolMax(p, actor, rank) : 0, max: 0 };
    } else if (have) pools[`system.resources.-=${key}`] = null;
  }
  if (Object.keys(pools).length) await actor.update(pools);

  if (quiet) return;
  const open = pickBudgets(cls, rank, archetypes).map(b => ({ ...b, left: b.max - spent(actor, cls, b) })).filter(b => b.left > 0);
  const bits = [];
  if (fresh.length) bits.push(`added ${fresh.map(f => f.name).join(", ")}`);
  if (stale.length) bits.push(`removed ${stale.map(i => i.name).join(", ")}`);
  if (open.length) bits.push(`still to choose: ${open.map(b => (b.points ? `${b.left} ${b.one} point${b.left > 1 ? "s" : ""}` : `${b.left} ${b.left > 1 ? b.label.toLowerCase() : b.one}`)).join(", ")}`);
  if (bits.length) ui.notifications.info(`${cls} Rank ${rank}: ${bits.join("; ")}.`);
  for (const n of notes) ui.notifications.info(n);
}

/** Options of one group a character holds, and what they count for. */
export const picksIn = (actor, className, group) =>
  actor.items.filter(i => i.type === "feat" && i.system.category === "classFeature" && i.system.className === className && i.system.group === group);
export const spent = (actor, className, budget) =>
  picksIn(actor, className, budget.group).filter(i => !i.system.free).reduce((n, i) => n + (budget.points ? i.system.points : 1), 0);

/** The class is gone: take its features, archetypes and pools with it. Chosen options stay. */
export async function clearClass(actor, className) {
  const ids = actor.items.filter(i => (flagsOf(i).auto && flagsOf(i).from === className) || (i.type === "feat" && i.system.category === "archetype" && i.system.className === className)).map(i => i.id);
  if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids, { snsReplace: true });
  const pools = {};
  for (const [key, p] of Object.entries(SNS.classPools)) if (p.class === className && actor.system.resources?.[key]) pools[`system.resources.-=${key}`] = null;
  if (Object.keys(pools).length) await actor.update(pools);
}
