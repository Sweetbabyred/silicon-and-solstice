/**
 * Silicon & Solstice — Foundry VTT system entry point (V13).
 */
import { SNS } from "./config.mjs";
import { CharacterData } from "./data/character.mjs";
import { ITEM_MODELS } from "./data/items.mjs";
import { SnSActor } from "./documents/actor.mjs";
import { SnSItem } from "./documents/item.mjs";
import { SnSCharacterSheet } from "./sheets/character-sheet.mjs";
import { SnSItemSheet } from "./sheets/item-sheet.mjs";

const ID = "silicon-and-solstice";

Hooks.once("init", () => {
  console.log("Silicon & Solstice | Initializing");
  CONFIG.SNS = SNS;
  game.sns = { config: SNS };

  CONFIG.Actor.documentClass = SnSActor;
  CONFIG.Item.documentClass = SnSItem;
  CONFIG.Actor.dataModels = { character: CharacterData };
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
    onChange: on => document.body.classList.toggle("sns-ui", on)
  });
  document.body.classList.toggle("sns-ui", game.settings.get(ID, "rinTheme"));

  // The Wiki's fonts, for text and drawing tools (the files load through styles/sns.css).
  for (const family of ["Chakra Petch", "IBM Plex Sans", "IBM Plex Mono"]) {
    CONFIG.fontDefinitions[family] = { editor: true, fonts: [] };
  }

  // Item detail templates are pulled in as partials.
  const T = `systems/${ID}/templates/item/details`;
  const loader = foundry.applications.handlebars?.loadTemplates ?? globalThis.loadTemplates;
  loader([
    ...Object.keys(ITEM_MODELS).map(t => `${T}/${t}.hbs`),
    `systems/${ID}/templates/actor/talent-row.hbs`
  ]);
});

/* RIN voice on the pause screen. */
Hooks.on("renderGamePause", (app, html) => {
  if (!document.body.classList.contains("sns-ui")) return;
  const root = html instanceof HTMLElement ? html : html?.[0];
  const caption = root?.querySelector?.("figcaption, .pause-label") ?? document.querySelector("#pause figcaption");
  if (caption) caption.textContent = "RIN // Session Hold";
});
