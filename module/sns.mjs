/**
 * Silicon & Solstice — Foundry VTT system entry point (V13).
 */
import { SNS } from "./config.mjs";
import { CharacterData } from "./data/character.mjs";
import { EnemyData, CompanionData, FrameData } from "./data/creature.mjs";
import { ITEM_MODELS } from "./data/items.mjs";
import { SnSActor } from "./documents/actor.mjs";
import { SnSItem } from "./documents/item.mjs";
import { SnSCharacterSheet } from "./sheets/character-sheet.mjs";
import { SnSEnemySheet, SnSCompanionSheet, SnSFrameSheet } from "./sheets/creature-sheets.mjs";
import { SnSItemSheet } from "./sheets/item-sheet.mjs";

const ID = "silicon-and-solstice";

/**
 * RIN interface theme. Foundry V13 marks the interface and each window with
 * .theme-light or .theme-dark from the player's color scheme setting (or their
 * device's light/dark preference). While the RIN theme is on, every
 * .theme-light is swapped for .theme-dark, so the light theme's own styles
 * never apply. The player's stored setting is left untouched.
 */
function setRinTheme(on) {
  document.body.classList.toggle("sns-ui", on);
  if (!on) return;
  const swap = el => {
    if (el.classList?.contains("theme-light")) el.classList.replace("theme-light", "theme-dark");
  };
  const sweep = root => {
    swap(root);
    root.querySelectorAll?.(".theme-light").forEach(swap);
  };
  sweep(document.body);
  new MutationObserver(mutations => {
    for (const m of mutations) {
      if (m.type === "attributes") swap(m.target);
      else for (const node of m.addedNodes) if (node.nodeType === 1) sweep(node);
    }
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
}

Hooks.once("init", () => {
  console.log("Silicon & Solstice | Initializing");
  CONFIG.SNS = SNS;
  game.sns = { config: SNS };

  CONFIG.Actor.documentClass = SnSActor;
  CONFIG.Item.documentClass = SnSItem;
  CONFIG.Actor.dataModels = { character: CharacterData, enemy: EnemyData, companion: CompanionData, frame: FrameData };
  CONFIG.Item.dataModels = { ...ITEM_MODELS };

  CONFIG.Combat.initiative = { formula: "1d20 + @init", decimals: 0 };

  // Sheets
  const Actors = foundry.documents.collections.Actors;
  const Items = foundry.documents.collections.Items;
  try {
    Actors.unregisterSheet("core", foundry.appv1.sheets.ActorSheet);
    Items.unregisterSheet("core", foundry.appv1.sheets.ItemSheet);
  } catch (err) {
    console.warn("Silicon & Solstice | Could not unregister core sheets", err);
  }
  Actors.registerSheet(ID, SnSCharacterSheet, { types: ["character"], makeDefault: true, label: "Reclaimer sheet" });
  Actors.registerSheet(ID, SnSEnemySheet, { types: ["enemy"], makeDefault: true, label: "Threat record" });
  Actors.registerSheet(ID, SnSCompanionSheet, { types: ["companion"], makeDefault: true, label: "Companion sheet" });
  Actors.registerSheet(ID, SnSFrameSheet, { types: ["frame"], makeDefault: true, label: "Exo-frame sheet" });
  Items.registerSheet(ID, SnSItemSheet, { makeDefault: true, label: "Silicon & Solstice item" });

  // Handlebars helpers
  Handlebars.registerHelper("snsSigned", n => {
    n = Number(n) || 0;
    return n >= 0 ? `+${n}` : `${n}`;
  });
  Handlebars.registerHelper("snsLookup", (obj, key) => obj?.[key] ?? "");
  Handlebars.registerHelper("snsNum", n => (Number(n) || 0).toLocaleString());

  // RIN interface theme (per player, so anyone can switch it off if a module clashes).
  game.settings.register(ID, "rinTheme", {
    name: "RIN interface theme",
    hint: "Restyle all of Foundry to match the Silicon & Solstice Wiki. Turn off to use Foundry's own look.",
    scope: "client",
    config: true,
    type: Boolean,
    default: true,
    requiresReload: true
  });
  setRinTheme(game.settings.get(ID, "rinTheme"));

  // The Wiki's fonts, for text and drawing tools (the files load through styles/sns.css).
  for (const family of ["Chakra Petch", "IBM Plex Sans", "IBM Plex Mono"]) {
    CONFIG.fontDefinitions[family] = { editor: true, fonts: [] };
  }

  // Item detail templates are pulled in as partials.
  const T = `systems/${ID}/templates/item/details`;
  const loader = foundry.applications.handlebars?.loadTemplates ?? globalThis.loadTemplates;
  loader([
    ...Object.keys(ITEM_MODELS).map(t => `${T}/${t}.hbs`),
    `systems/${ID}/templates/actor/talent-row.hbs`,
    `systems/${ID}/templates/actor/feature-row.hbs`,
    `systems/${ID}/templates/creature/attacks.hbs`,
    `systems/${ID}/templates/creature/health.hbs`
  ]);
});

/**
 * Companions grow with their owner, and a frame fights with its pilot's numbers. When one changes, the other is
 * worked out again, and any open sheet that shows it is redrawn.
 */
const redraw = actor => Object.values(actor?.apps ?? {}).forEach(app => app.render());

function refreshLinked(actor, userId) {
  if (!actor || actor.pack || !game.actors) return;
  for (const unit of actor.linkedUnits ?? []) {
    const full = unit.fullPools();
    unit.reset();
    if (userId === game.user.id && unit.isOwner) unit.keepFull(full);
    redraw(unit);
  }
  const holder = game.actors.get(actor.type === "companion" ? actor.system.owner : actor.type === "frame" ? actor.system.pilot : "");
  if (holder) redraw(holder);
}
Hooks.on("updateActor", (actor, changed, options, userId) => refreshLinked(actor, userId));
for (const event of ["createItem", "deleteItem"]) Hooks.on(event, (item, options, userId) => { if (item.parent?.documentName === "Actor") refreshLinked(item.parent, userId); });
Hooks.on("updateItem", (item, changed, options, userId) => { if (item.parent?.documentName === "Actor") refreshLinked(item.parent, userId); });
Hooks.once("ready", () => {
  // At load, a companion may have been prepared before its owner.
  for (const actor of game.actors) if (["companion", "frame"].includes(actor.type)) actor.reset();
});

/**
 * Pause banner: a line of "// PAUSED" scrolling left, the Banded Star, and a
 * second line scrolling right. Each line holds two identical halves and moves
 * by exactly one half, so the loop has no visible seam.
 */
Hooks.on("renderGamePause", (app, html) => {
  if (!document.body.classList.contains("sns-ui")) return;
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root) return;
  root.querySelector(".sns-pause")?.remove();
  const half = `<span>${"// PAUSED ".repeat(40)}</span>`;
  const line = dir => `<div class="sns-marquee ${dir}"><div class="sns-marquee-track">${half}${half}</div></div>`;
  const banner = document.createElement("div");
  banner.className = "sns-pause";
  banner.setAttribute("aria-hidden", "true"); // Foundry's own caption stays for screen readers
  banner.innerHTML = `${line("left")}<div class="sns-star"></div>${line("right")}`;
  root.append(banner);
});
