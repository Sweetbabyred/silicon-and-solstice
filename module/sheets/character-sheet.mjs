import { SNS } from "../config.mjs";
import { signed } from "../documents/actor.mjs";

const { HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

const T = "systems/silicon-and-solstice/templates/actor";

const TABS = [
  { id: "main", label: "Record" },
  { id: "skills", label: "Skills" },
  { id: "combat", label: "Combat" },
  { id: "spheres", label: "Spheres" },
  { id: "gear", label: "Gear" },
  { id: "features", label: "Features" },
  { id: "bio", label: "Dossier" }
];

export class SnSCharacterSheet extends HandlebarsApplicationMixin(ActorSheetV2) {

  static DEFAULT_OPTIONS = {
    classes: ["sns", "sheet", "actor", "character"],
    position: { width: 960, height: 860 },
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: {
      editPortrait: SnSCharacterSheet.#onEditPortrait,
      rollAbility: SnSCharacterSheet.#onRollAbility,
      rollSave: SnSCharacterSheet.#onRollSave,
      rollSkill: SnSCharacterSheet.#onRollSkill,
      rollCustomSkill: SnSCharacterSheet.#onRollCustomSkill,
      rollInit: SnSCharacterSheet.#onRollInit,
      rollCMB: SnSCharacterSheet.#onRollCMB,
      rollMagic: SnSCharacterSheet.#onRollMagic,
      attack: SnSCharacterSheet.#onAttack,
      damage: SnSCharacterSheet.#onDamage,
      critDamage: SnSCharacterSheet.#onCritDamage,
      takeDamage: SnSCharacterSheet.#onTakeDamage,
      heal: SnSCharacterSheet.#onHeal,
      regen: SnSCharacterSheet.#onRegen,
      reboot: SnSCharacterSheet.#onReboot,
      rest: SnSCharacterSheet.#onRest,
      spendSP: SnSCharacterSheet.#onSpendSP,
      itemCreate: SnSCharacterSheet.#onItemCreate,
      itemEdit: SnSCharacterSheet.#onItemEdit,
      itemDelete: SnSCharacterSheet.#onItemDelete,
      itemChat: SnSCharacterSheet.#onItemChat,
      itemToggle: SnSCharacterSheet.#onItemToggle,
      addCustomSkill: SnSCharacterSheet.#onAddCustomSkill,
      deleteCustomSkill: SnSCharacterSheet.#onDeleteCustomSkill,
      addResource: SnSCharacterSheet.#onAddResource,
      deleteResource: SnSCharacterSheet.#onDeleteResource,
      cycleNetwork: SnSCharacterSheet.#onCycleNetwork
    }
  };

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

  tabGroups = { primary: "main" };

  /* -------------------------------------------- */

  _getTabs() {
    const active = this.tabGroups.primary;
    return Object.fromEntries(TABS.map(t => [t.id, {
      ...t, group: "primary", active: t.id === active, cssClass: t.id === active ? "active" : ""
    }]));
  }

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

    // Feats grouped by category
    const featGroups = Object.entries(SNS.featCategories).map(([key, label]) => ({
      key, label, items: items.filter(i => i.type === "feat" && i.system.category === key)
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
      classes: byType("class"),
      race: byType("race")[0] ?? null,
      magicTalents: talentGroups("magic"),
      combatTalents: talentGroups("combat"),
      originTalents: talentGroups("origin"),
      featGroups,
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

  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    context.tab = context.tabs?.[partId];
    return context;
  }

  /* -------------------------------------------- */

  async _onRender(context, options) {
    await super._onRender(context, options);

    // Inline edits of embedded items (class levels, charges, quantity...).
    for (const el of this.element.querySelectorAll("[data-item-field]")) {
      el.addEventListener("change", ev => {
        ev.stopPropagation();
        const id = el.closest("[data-item-id]")?.dataset.itemId;
        const item = this.actor.items.get(id);
        if (!item) return;
        let value = el.type === "checkbox" ? el.checked : el.value;
        if (el.type === "number") value = Number.isFinite(el.valueAsNumber) ? el.valueAsNumber : 0;
        item.update({ [el.dataset.itemField]: value });
      });
    }

    // Drag items out of the sheet (to the hotbar or another actor).
    for (const row of this.element.querySelectorAll("[data-item-id][draggable]")) {
      row.addEventListener("dragstart", ev => {
        const item = this.actor.items.get(row.dataset.itemId);
        if (item) ev.dataTransfer.setData("text/plain", JSON.stringify(item.toDragData()));
      });
    }

    // Accept dropped items, unless the base sheet already does.
    if (!this.#dropBound && typeof ActorSheetV2.prototype._onDropItem !== "function") {
      this.#dropBound = true;
      this.element.addEventListener("dragover", ev => ev.preventDefault());
      this.element.addEventListener("drop", this.#onDropFallback.bind(this));
    }
  }

  #dropBound = false;

  async #onDropFallback(event) {
    if (!this.isEditable) return;
    const TE = foundry.applications.ux.TextEditor.implementation;
    const data = TE.getDragEventData(event);
    if (data?.type !== "Item") return;
    event.preventDefault();
    const item = await Item.implementation.fromDropData(data);
    if (!item || item.parent === this.actor) return;
    await this.actor.createEmbeddedDocuments("Item", [item.toObject()]);
  }

  /* -------------------------------------------- */
  /*  Actions                                     */
  /* -------------------------------------------- */

  static #item(target) {
    const id = target.closest("[data-item-id]")?.dataset.itemId;
    return this.actor.items.get(id);
  }

  static #onEditPortrait(event, target) {
    if (!this.isEditable) return;
    const FP = foundry.applications.apps.FilePicker.implementation;
    new FP({
      type: "image",
      current: this.actor.img,
      callback: path => this.actor.update({ img: path })
    }).browse();
  }

  static #onRollAbility(event, target) { this.actor.rollAbility(target.dataset.key); }
  static #onRollSave(event, target) { this.actor.rollSave(target.dataset.key); }
  static #onRollSkill(event, target) { this.actor.rollSkill(target.dataset.key); }
  static #onRollCustomSkill(event, target) { this.actor.rollCustomSkill(target.dataset.id); }
  static #onRollInit() { this.actor.rollInitiativeCheck(); }
  static #onRollCMB() { this.actor.rollCMB(); }
  static #onRollMagic(event, target) { this.actor.rollMagic(target.dataset.kind); }

  static #onAttack(event, target) {
    const item = SnSCharacterSheet.#item.call(this, target);
    if (item) this.actor.rollAttack(item);
  }
  static #onDamage(event, target) {
    const item = SnSCharacterSheet.#item.call(this, target);
    if (item) this.actor.rollDamage(item);
  }
  static #onCritDamage(event, target) {
    const item = SnSCharacterSheet.#item.call(this, target);
    if (item) this.actor.rollDamage(item, { critical: true });
  }

  static #onTakeDamage() { this.actor.damageDialog(); }
  static #onHeal() { this.actor.healDialog(); }
  static #onRegen() { this.actor.regenerate(); }
  static async #onReboot() {
    const h = this.actor.system.health;
    if (!h.disrupted) return ui.notifications.warn("You can only Reboot while Disrupted.");
    const ok = await DialogV2.confirm({
      window: { title: "Reboot the Barrier?" },
      content: `<p>Full-round action, provokes attacks of opportunity. BP refills to ${h.bp.max} and Disrupted ends, at the cost of ${h.rebootBurn} Con burn (−${2 * h.rebootBurn} WP).</p>`,
      rejectClose: false
    });
    if (ok) this.actor.reboot();
  }
  static #onRest() { this.actor.restDialog(); }
  static #onSpendSP() { this.actor.spendDialog(); }

  static async #onItemCreate(event, target) {
    const type = target.dataset.type;
    const data = { name: `New ${game.i18n.localize(`TYPES.Item.${type}`)}`, type, system: {} };
    if (target.dataset.kind) data.system.kind = target.dataset.kind;
    if (target.dataset.category) data.system.category = target.dataset.category;
    const [item] = await this.actor.createEmbeddedDocuments("Item", [data]);
    item?.sheet.render({ force: true });
  }
  static #onItemEdit(event, target) {
    SnSCharacterSheet.#item.call(this, target)?.sheet.render({ force: true });
  }
  static async #onItemDelete(event, target) {
    const item = SnSCharacterSheet.#item.call(this, target);
    if (!item) return;
    const ok = await DialogV2.confirm({
      window: { title: `Delete ${item.name}?` },
      content: `<p>Remove <b>${item.name}</b> from ${this.actor.name}?</p>`,
      rejectClose: false
    });
    if (ok) item.delete();
  }
  static #onItemChat(event, target) {
    SnSCharacterSheet.#item.call(this, target)?.toChat();
  }
  static #onItemToggle(event, target) {
    const item = SnSCharacterSheet.#item.call(this, target);
    const field = target.dataset.field;
    if (item && field) item.update({ [field]: !foundry.utils.getProperty(item, field) });
  }

  static #onAddCustomSkill() {
    const id = foundry.utils.randomID();
    this.actor.update({ [`system.customSkills.${id}`]: { name: "Craft (…)", ability: "int", background: true } });
  }
  static #onDeleteCustomSkill(event, target) {
    this.actor.update({ [`system.customSkills.-=${target.dataset.id}`]: null });
  }
  static #onCycleNetwork() {
    const order = Object.keys(SNS.networkStates);
    const next = order[(order.indexOf(this.actor.system.magic.network) + 1) % order.length];
    this.actor.update({ "system.magic.network": next });
  }
  static #onAddResource() {
    const id = foundry.utils.randomID();
    this.actor.update({ [`system.resources.${id}`]: { name: "New resource", value: 0, max: 0 } });
  }
  static #onDeleteResource(event, target) {
    this.actor.update({ [`system.resources.-=${target.dataset.id}`]: null });
  }
}
