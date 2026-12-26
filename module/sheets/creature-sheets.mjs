import { SNS } from "../config.mjs";
import { ENEMY_BUILDS, BARRIERS, ADJUSTMENTS, COMPANION_KINDS, COMPANION_FORMS, COMPANION_CLASSES, FRAME } from "../creatures.mjs";
import { signed } from "../documents/actor.mjs";
import { SnSActorSheet } from "./base-sheet.mjs";

const C = "systems/silicon-and-solstice/templates/creature";
const F = "systems/silicon-and-solstice/templates/frame";
const labelsOf = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.label]));

/** Ability and save boxes along the top of a stat block. */
const abilityRows = system => Object.entries(system.abilities).map(([key, a]) => ({
  key, label: SNS.abilities[key], abbr: SNS.abilityAbbr[key], total: a.label, modLabel: a.none ? "—" : signed(a.mod), add: a.add,
  src: system._source.abilities?.[key]
}));
const saveRows = system => Object.entries(SNS.saves).map(([key, cfg]) => ({ key, ...cfg, ...system.attributes.saves[key], totalLabel: signed(system.attributes.saves[key].total) }));
const sorted = items => items.contents.slice().sort((a, b) => (a.sort || 0) - (b.sort || 0));
const statusChips = (h, dead) => {
  const out = [];
  if (h.dead) out.push({ label: dead, cls: "solid dead" });
  else if (h.wounded) out.push({ label: "Wounded", cls: "solid signal" });
  if (h.disrupted) out.push({ label: "Disrupted", cls: "signal" });
  return out;
};

/* -------------------------------------------- */
/*  Enemies and companions share one stat block */
/* -------------------------------------------- */

class SnSCreatureSheet extends SnSActorSheet {
  static DEFAULT_OPTIONS = { classes: ["creature"], position: { width: 920, height: 820 } };

  static SHEET_TABS = [
    { id: "main", label: "Stat Block" }, { id: "build", label: "Build" }, { id: "kit", label: "Talents & Gear" }, { id: "bio", label: "File" }
  ];

  static PARTS = {
    header: { template: `${C}/header.hbs` },
    nav: { template: "systems/silicon-and-solstice/templates/actor/nav.hbs" },
    main: { template: `${C}/main.hbs`, scrollable: [""] },
    build: { template: `${C}/build.hbs`, scrollable: [""] },
    kit: { template: `${C}/kit.hbs`, scrollable: [""] },
    bio: { template: `${C}/bio.hbs`, scrollable: [""] }
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const { actor } = this, { system } = actor, h = system.health, at = system.attributes;
    const items = sorted(actor.items), of = t => items.filter(i => i.type === t);
    const src = system._source;

    const abilities = abilityRows(system).map(a => {
      const p = system.abilities[a.key].preset;
      const none = system.abilities[a.key].none && a.src.base !== null;
      return { ...a, fixed: p !== null || none, fixedLabel: none ? "—" : p };
    });
    const skills = Object.entries(system.customSkills).map(([id, s]) => ({ id, ...s, totalLabel: signed(s.total) })).sort((a, b) => a.name.localeCompare(b.name));
    const specials = Object.entries(system.specials).map(([id, s]) => ({ id, ...s })).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
    const weapons = this._weapons(items);
    const join = (...x) => x.filter(Boolean).join("; ");
    const defenses = [
      ["DR", join(system.resist, at.resistances)], ["Immune", join(system.immune, at.immunities)], ["Senses", at.senses], ["Traits", system.special],
      ["Type", join(system.details.type, system.details.alignment)], ["Space", system.details.space], ["Languages", system.details.languages], ["Gear", system.details.gear]
    ].filter(([, t]) => t).map(([label, text]) => ({ label, text }));
    const extra = weapons.filter(w => w.natural && w.item.system.count > 1).map(w => `Full attack: ${w.item.system.count} ${w.item.name.replace(/ \(.*/, "").toLowerCase()}s, each at ${w.stats.attackLabel}.`);
    const talents = kind => { const groups = this._talentGroups(items, kind); return { kind, label: kind === "magic" ? "Magic Talents" : "Combat Talents", groups, count: groups.reduce((n, g) => n + g.items.length, 0) }; };

    return Object.assign(context, {
      actor, system, source: src, config: SNS, editable: this.isEditable, tabs: this._getTabs(),
      abilities, saves: saveRows(system), skills, specials, weapons, defenses,
      armor: of("armor"), gear: items.filter(i => ["gear", "hypertech", "cybernetic"].includes(i.type)), feats: items.filter(i => ["feat", "class", "race"].includes(i.type)),
      talentPanels: [talents("magic"), talents("combat")],
      showMartial: !!system.martial.tradition || items.some(i => i.type === "talent" && i.system.kind === "combat"),
      fixedSpeed: at.speed.auto !== null,
      pools: [["wp", "Wounds", h.showWP], ["bp", "Barrier", true], ["vp", "Vigor", true]].filter(p => p[2]).map(([key, label]) => ({ key, label, max: h[key].max, src: src.health[key] })),
      choices: {
        saveRates: { "": "Auto", good: "Good", poor: "Poor" }, babRates: { "": "From its build", full: "Full", threeQuarter: "¾", half: "½" },
        casting: { "": "Default", none: "None", high: "High (= HD)", mid: "Mid (¾)", low: "Low (½)" }, magicTypes: SNS.magicTypes, mental: { ...SNS.mentalAbilities, con: "Constitution" },
        leftover: SNS.leftoverDrawbacks, abilities: { "": "None", ...SNS.abilities }, skillAbilities: { "": "—", ...SNS.abilityAbbr },
        skills: { "": "Custom skill", ...Object.fromEntries(Object.entries(SNS.skills).map(([k, s]) => [k, s.label]).sort((a, b) => a[1].localeCompare(b[1]))) }
      },
      labels: {
        init: signed(at.init.total), bab: at.bab.iteratives, cmb: signed(at.cmb.total), base: "Base", biography: "Biography", health: "Vitals", dead: h.body === "daemon" ? "Destroyed" : "Dead",
        fullAttack: extra.join(" "), practitioner: system.martial.ability ? `${SNS.abilityAbbr[system.martial.ability]} ${signed(system.martial.practitionerMod)}` : "—"
      },
      enriched: { biography: await this._enrich(system.biography), notes: await this._enrich(system.notes) }
    });
  }
}

export class SnSEnemySheet extends SnSCreatureSheet {
  static DEFAULT_OPTIONS = { classes: ["enemy"] };

  async _prepareContext(options) {
    const c = await super._prepareContext(options), { system } = this.actor, h = system.health;
    const build = ENEMY_BUILDS[system.build], size = SNS.sizes[system.sizeKey].label;
    const chips = [{ label: `Threat Level ${system.threat}`, cls: "solid sun" }, { label: `${build.label} ${system.hd}`, cls: "" }, { label: size, cls: "" }];
    if (system.adjustment !== "none") chips.push({ label: system.adjustment, cls: "champion" });
    if (system.magic.type !== "none") chips.push({ label: SNS.magicTypes[system.magic.type], cls: system.magic.type === "radiation" ? "rad" : "weave" });
    if (system.barrier === "bootleg") chips.push({ label: "Bootleg Barrier", cls: "signal dashed" });
    chips.push(...statusChips(h, h.body === "daemon" ? "Destroyed" : "Flatlined"));
    c.rin = {
      proc: `RIN // Threat record · TL ${system.threat}`, chips, network: this.#network(system),
      vitals: `Threat telemetry // ${h.dead ? "No vitals" : h.disrupted ? "Fault: Barrier Disrupted" : h.barrier ? `Barrier up · regen ${h.regen}/rd` : "No Barrier signature"}`
    };
    c.isEnemy = true;
    c.tactics = [["Before", system.tactics.before], ["During", system.tactics.during], ["Morale", system.tactics.morale], ["Weak to", system.details.weak]].filter(([, t]) => t).map(([label, text]) => ({ label, text }));
    Object.assign(c.choices, { builds: labelsOf(ENEMY_BUILDS), barriers: BARRIERS, adjustments: ADJUSTMENTS });
    c.labels.buildHint = `${build.hint}.`;
    c.labels.biography = "Description";
    return c;
  }

  #network(system) {
    if (system.magic.type !== "weaving") return null;
    const n = system.magic.network;
    return { cls: n, label: `Uplink ${SNS.networkStates[n] ?? n}` };
  }
}

export class SnSCompanionSheet extends SnSCreatureSheet {
  static DEFAULT_OPTIONS = { classes: ["companion"] };

  async _prepareContext(options) {
    const c = await super._prepareContext(options), { system } = this.actor, h = system.health, kind = system.kind, cfg = COMPANION_KINDS[kind];
    const owner = globalThis.game?.actors?.get?.(system.owner) ?? null;
    const magic = kind === "daemon" || kind === "ghost" ? "weave" : kind === "progeny" ? "rad" : "";
    const chips = [{ label: cfg.label, cls: magic }];
    if (system.formLabel) chips.push({ label: system.formLabel, cls: "" });
    if (system.clsLabel) chips.push({ label: system.clsLabel, cls: ["virus", "unstable"].includes(system.clsKey) ? "signal" : "" });
    chips.push({ label: `${system.rank} HD`, cls: "sun" }, { label: SNS.sizes[system.sizeKey].label, cls: "" });
    if (system.scattered) chips.push({ label: "Scattered", cls: "solid signal" });
    chips.push(...statusChips(h, h.body === "daemon" ? "Core ejected" : "Flatlined"));
    c.rin = {
      proc: `RIN // ${cfg.proc} · ${owner ? `answers to ${owner.name}` : "Unregistered"}`, chips, network: null,
      vitals: `Unit telemetry // ${h.dead ? "No vitals" : system.scattered ? "Signal lost" : h.disrupted ? "Fault: Barrier Disrupted" : h.barrier ? `Link nominal · regen ${h.regen}/rd` : "Vitals nominal"}`
    };
    Object.assign(c, { isCompanion: true, isGhost: kind === "ghost", isCrew: ["crew", "animal", "custom"].includes(kind), owner: owner ? { id: owner.id, name: owner.name } : null });
    if (system.details.role) c.defenses.unshift({ label: "Role", text: system.details.role });
    const pick = (list, keys) => Object.fromEntries(keys.map(k => [k, list[k].label]));
    Object.assign(c.choices, {
      kinds: labelsOf(COMPANION_KINDS), forms: COMPANION_FORMS[kind] ? labelsOf(COMPANION_FORMS[kind]) : null, classes: COMPANION_CLASSES[kind] ? labelsOf(COMPANION_CLASSES[kind]) : null,
      wild: { str: "Strength", dex: "Dexterity" }, owners: this._actorChoices(["character", "enemy"], "Unassigned"),
      sizes: ["daemon", "progeny"].includes(kind) ? null : pick(SNS.sizes, kind === "ghost" ? ["small", "medium", "large"] : ["tiny", "small", "medium", "large", "huge"])
    });
    Object.assign(c.labels, {
      form: cfg.form, cls: cfg.cls, wild: ["virus", "unstable"].includes(system.clsKey), from: cfg.from, base: COMPANION_FORMS[kind]?.[system.formKey]?.str !== undefined ? cfg.form : "Base",
      level: kind === "animal" ? "Effective level" : kind === "ghost" ? "Echo Rank" : "Hit Dice", applied: system.applied.join(", ")
    });
    return c;
  }
}

/* -------------------------------------------- */
/*  Exo-frame                                   */
/* -------------------------------------------- */

export class SnSFrameSheet extends SnSActorSheet {
  static DEFAULT_OPTIONS = { classes: ["creature", "frame"], position: { width: 920, height: 820 } };

  static SHEET_TABS = [{ id: "main", label: "Telemetry" }, { id: "build", label: "Fit-out" }, { id: "bio", label: "File" }];

  static PARTS = {
    header: { template: `${F}/header.hbs` },
    nav: { template: "systems/silicon-and-solstice/templates/actor/nav.hbs" },
    main: { template: `${F}/main.hbs`, scrollable: [""] },
    build: { template: `${F}/build.hbs`, scrollable: [""] },
    bio: { template: `${F}/bio.hbs`, scrollable: [""] }
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const { actor } = this, { system } = actor, h = system.health, at = system.attributes, ac = at.ac;
    const items = sorted(actor.items);
    const linked = globalThis.game?.actors?.get?.(system.pilot) ?? null, ph = linked?.system.health;
    const pools = ph ? [["BP", ph.bp, ph.disrupted ? "Disrupted" : ""], ["VP", ph.vp], ["WP", ph.wp, ph.dead ? "dead" : ph.wounded ? "wounded" : ""]].filter(([, p]) => p?.max > 0).map(([label, p, note]) => ({ label, value: p.value, max: p.max, note })) : [];
    const mods = [...system.modList].map(m => m.item), own = mods.filter(m => items.includes(m));
    const chips = [{ label: `${system.built ? "Rank" : "Rating"} ${system.rank}`, cls: "solid sun" }, { label: FRAME.sizes[system.size], cls: "" }];
    if (system.details.pattern) chips.push({ label: system.details.pattern, cls: "" });
    chips.push({ label: system.details.network === "irradiated" ? "Irradiated" : "Woven", cls: system.details.network === "irradiated" ? "rad" : "weave" });
    if (system.mode !== "piloted") chips.push({ label: FRAME.modes[system.mode], cls: "dashed" });
    if (system.surge) chips.push({ label: "Servo Surge", cls: "sun" });
    if (!system.powered) chips.push({ label: "Unpowered", cls: "solid signal" });
    if (h.wrecked) chips.push({ label: "Wrecked", cls: "solid dead" });
    if (h.disrupted) chips.push({ label: "Disrupted", cls: "signal" });
    const b = system.mountBonus;

    return Object.assign(context, {
      actor, system, source: system._source, config: SNS, editable: this.isEditable, tabs: this._getTabs(), isFrame: true,
      abilities: abilityRows(system).map(a => ({ ...a, src: null })), saves: saveRows(system), weapons: this._weapons(items),
      pilot: linked ? { id: linked.id, name: linked.name, pools } : null,
      pilotMods: mods.filter(m => !own.includes(m)), mods: items.filter(i => i.type === "feat"),
      cargo: items.filter(i => !["feat", "weapon"].includes(i.type)),
      choices: { pilots: this._actorChoices(["character", "enemy", "companion"], "No pilot"), modes: FRAME.modes, sizes: FRAME.sizes, network: { woven: "Woven (Intrusion host)", irradiated: "Irradiated" } },
      labels: {
        init: signed(at.init.total), bab: at.bab.iteratives, cmb: signed(at.cmb.total), biography: "Build Log",
        noRegen: h.disrupted && !system.fullMatrix, hasSurge: system.surgeCost !== null, hasProjector: mods.some(m => m.name === "Hardlight Projector"),
        acLine: [["armor", ac.armor], ["shield", ac.shield], ["Dex", ac.dex], ["natural", ac.natural], ["deflection", ac.deflection], ["dodge", ac.dodge], ["size", ac.size], ["misc", ac.misc]].filter(([, v]) => v).map(([n, v]) => `${v > 0 ? "+" : "−"}${Math.abs(v)} ${n}`).join(", "),
        mountBonus: b.attack || b.damage ? `Weapons on hardpoints: ${signed(b.attack)} attack${b.damage ? `, ${signed(b.damage)} damage` : ""}.` : ""
      },
      rin: {
        proc: `RIN // Frame telemetry · ${linked ? `piloted by ${linked.name}` : "no pilot signature"}`, chips,
        vitals: `Barrier Matrix // ${h.wrecked ? "Frame lost" : h.disrupted ? "Fault: Frame Disrupted" : `Matrix nominal · regen ${h.regen}/rd`}`
      },
      enriched: { biography: await this._enrich(system.biography), notes: await this._enrich(system.notes) }
    });
  }
}
