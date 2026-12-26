import { pickBudgets, picksIn, spent } from "../documents/class-sync.mjs";
import { SNS } from "../config.mjs";
import { signed } from "../documents/actor.mjs";
import { SnSActorSheet } from "./base-sheet.mjs";

const T = "systems/silicon-and-solstice/templates/actor";

export class SnSCharacterSheet extends SnSActorSheet {

  static DEFAULT_OPTIONS = {
    classes: ["character"],
    position: { width: 960, height: 860 }
  };

  static SHEET_TABS = [
    { id: "main", label: "Record" },
    { id: "skills", label: "Skills" },
    { id: "combat", label: "Combat" },
    { id: "spheres", label: "Spheres" },
    { id: "gear", label: "Gear" },
    { id: "features", label: "Features" },
    { id: "bio", label: "Dossier" }
  ];

  static PARTS = {
    header: { template: `${T}/header.hbs` },
    nav: { template: `${T}/nav.hbs` },
    main: { template: `${T}/main.hbs`, scrollable: [""] },
    skills: { template: `${T}/skills.hbs`, scrollable: [""] },
    combat: { template: `${T}/combat.hbs`, scrollable: [""] },
    spheres: { template: `${T}/spheres.hbs`, scrollable: [""] },
    gear: { template: `${T}/gear.hbs`, scrollable: [""] },
    features: { template: `${T}/features.hbs`, scrollable: [""] },
    bio: { template: `${T}/bio.hbs`, scrollable: [""] }
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.actor;
    const system = actor.system;
    const items = actor.items.contents.sort((a, b) => (a.sort || 0) - (b.sort || 0));
    const byType = t => items.filter(i => i.type === t);

    const TE = foundry.applications.ux.TextEditor.implementation;
    const enrich = html => TE.enrichHTML(html ?? "", { relativeTo: actor, secrets: actor.isOwner });

    // Abilities
    const abilities = Object.entries(system.abilities).map(([key, a]) => ({
      key, label: SNS.abilities[key], abbr: SNS.abilityAbbr[key], ...a,
      src: system._source.abilities[key], modLabel: signed(a.mod)
    }));

    // Saves
    const saves = Object.entries(SNS.saves).map(([key, cfg]) => ({
      key, ...cfg, ...system.attributes.saves[key], totalLabel: signed(system.attributes.saves[key].total)
    }));

    // Skills
    const skillRow = (key, cfg) => {
      const sk = system.skills[key];
      return { key, ...cfg, ...sk, abbr: SNS.abilityAbbr[cfg.ability], totalLabel: signed(sk.total) };
    };
    const skillEntries = Object.entries(SNS.skills);
    const adventuring = skillEntries.filter(([, c]) => !c.bg).map(([k, c]) => skillRow(k, c));
    const background = skillEntries.filter(([, c]) => c.bg).map(([k, c]) => skillRow(k, c));
    const customSkills = Object.entries(system.customSkills).map(([id, sk]) => ({
      id, ...sk, totalLabel: signed(sk.total)
    })).sort((a, b) => a.name.localeCompare(b.name));

    // Weapons with their numbers
    const weapons = byType("weapon").map(item => ({ item, stats: actor.getWeaponStats(item) }));

    // Talents grouped by kind, then sphere
    const order = Object.keys(SNS.talentRoles);
    const talentGroups = kind => {
      const groups = {};
      for (const t of items.filter(i => i.type === "talent" && i.system.kind === kind)) {
        const sphere = t.system.sphere || "Unsorted";
        (groups[sphere] ??= []).push(t);
      }
      return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b)).map(([sphere, list]) => ({
        sphere, items: list.sort((a, b) => order.indexOf(a.system.role) - order.indexOf(b.system.role) || a.name.localeCompare(b.name))
      }));
    };

    // Class features, under the class they belong to
    const placed = new Set();
    const classFeatures = byType("class").map(c => {
      const mine = items.filter(i => i.type === "feat" && i.system.className === c.name && ["classFeature", "archetype"].includes(i.system.category));
      mine.forEach(i => placed.add(i.id));
      const archetypes = mine.filter(i => i.system.category === "archetype");
      const picks = pickBudgets(c.name, c.system.levels, archetypes).map(b => {
        const list = picksIn(actor, c.name, b.group).sort((x, y) => x.name.localeCompare(y.name));
        const used = spent(actor, c.name, b);
        return { ...b, items: list, used, over: used > b.max };
      });
      const chosen = new Set((SNS.classPicks[c.name] ?? []).map(p => p.group));
      // Options held before their Rank allows any still show, rather than vanish
      for (const g of chosen) {
        if (picks.some(p => p.group === g)) continue;
        const list = picksIn(actor, c.name, g);
        if (list.length) picks.push({ group: g, label: SNS.classPicks[c.name].find(p => p.group === g).label, items: list, used: list.length, max: 0, over: true });
      }
      const features = mine.filter(i => i.system.category === "classFeature" && !chosen.has(i.system.group))
        .sort((x, y) => x.system.rank - y.system.rank || x.sort - y.sort || x.name.localeCompare(y.name));
      return { id: c.id, name: c.name, rank: c.system.levels, path: c.system.path, archetypes, features, picks };
    });

    // Feats grouped by category
    const featGroups = Object.entries(SNS.featCategories).map(([key, label]) => ({
      key, label: key === "classFeature" ? "Other class feature" : label, items: items.filter(i => i.type === "feat" && i.system.category === key && !placed.has(i.id))
    }));

    const resources = Object.entries(system.resources).map(([id, r]) => ({ id, ...r }));

    // RIN voice: dossier line, chips and uplink state for the header
    const classKind = c => c.system.casting === "none" ? "martial" : c.system.combatTalents === "none" ? "magic" : "champion";
    const h = system.health;
    const status = [];
    if (h.dead) status.push({ label: "Flatlined", cls: "solid dead" });
    else if (h.wounded) status.push({ label: "Wounded", cls: "solid signal" });
    if (h.disrupted) status.push({ label: "Disrupted", cls: "signal" });
    if (!h.dead && !h.wounded && !h.disrupted) status.push({ label: "Cleared for contract", cls: "ok" });
    if (system.augmented) status.push({ label: "Augmented", cls: "weave dashed" });
    const network = system.magic.network || "saturated";
    const rin = {
      proc: `RIN // Reclaimer record · R${system.rank} · ${system.details.lodge || "Unaffiliated"}`,
      uplink: { cls: network, label: `Uplink ${SNS.networkStates[network] ?? network}` },
      raceChip: system.raceName ? { label: system.raceName } : null,
      classChips: byType("class").map(c => ({ label: `${c.name} ${c.system.levels}`, kind: classKind(c) })),
      magicChip: system.magic.type !== "none" ? { label: SNS.magicTypes[system.magic.type], kind: system.magic.type === "radiation" ? "rad" : "weave" } : null,
      status
    };

    Object.assign(context, {
      actor,
      system,
      source: system._source,
      config: SNS,
      editable: this.isEditable,
      tabs: this._getTabs(),
      abilities,
      saves,
      adventuring,
      background,
      customSkills,
      weapons,
      armor: byType("armor"),
      gear: byType("gear"),
      hypertech: byType("hypertech"),
      cybernetics: byType("cybernetic"),
      classes: byType("class").map(c => {
        const p = SNS.classPaths[c.name];
        return { id: c.id, name: c.name, img: c.img, system: c.system, pathLabel: p?.label, paths: p ? { "": `${p.label}…`, ...Object.fromEntries(p.options.map(o => [o, o])) } : null };
      }),
      race: byType("race")[0] ?? null,
      magicTalents: talentGroups("magic"),
      combatTalents: talentGroups("combat"),
      originTalents: talentGroups("origin"),
      featGroups,
      classFeatures,
      linked: (actor.linkedUnits ?? []).map(u => {
        const h = u.system.health;
        return { id: u.id, name: u.name, img: u.img, kind: u.type === "frame" ? "Exo-frame" : [SNS.companionKinds[u.system.kind], u.system.formLabel].filter(Boolean).join(" · "),
          bp: h.showBP ? `${h.bp.value}/${h.bp.max}` : "—", vp: h.showVP ? `${h.vp.value}/${h.vp.max}` : "—", wp: h.showWP ? `${h.wp.value}/${h.wp.max}` : "—",
          flag: h.wrecked ? "Wrecked" : h.dead ? "Down" : h.disrupted ? "Disrupted" : h.wounded ? "Wounded" : "" };
      }),
      resources,
      rin,
      labels: {
        init: signed(system.attributes.init.total),
        bab: system.attributes.bab.iteratives,
        cmb: signed(system.attributes.cmb.total),
        practitioner: system.martial.abilityKey ? `${SNS.abilityAbbr[system.martial.abilityKey]} ${signed(system.martial.practitionerMod)}` : "—",
        cam: `${SNS.abilityAbbr[system.magic.ability] ?? "—"} ${signed(system.magic.abilityMod)}`,
        size: SNS.sizes[system.sizeKey]?.label ?? "Medium"
      },
      choices: {
        abilities: SNS.abilities,
        mental: system.magic.ability === "con" || system.magic.boons.includes("Fortified") ? { ...SNS.mentalAbilities, con: "Constitution (Fortified)" } : SNS.mentalAbilities,
        leftover: SNS.leftoverDrawbacks,
        practitioner: { "": "From class", ...SNS.mentalAbilities, str: "Strength", dex: "Dexterity", con: "Constitution" },
        magicTypes: SNS.magicTypes,
        network: SNS.networkStates,
        fallout: SNS.fallout,
        sickness: SNS.sickness,
        bpMethod: { average: "Average of Hit Dice", manual: "Rolled (enter total)" }
      },
      enriched: {
        biography: await enrich(system.biography),
        notes: await enrich(system.notes)
      }
    });
    return context;
  }
}
