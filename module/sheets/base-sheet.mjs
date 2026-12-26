import { syncClass } from "../documents/class-sync.mjs";
import { SNS } from "../config.mjs";
import { chatCard } from "../documents/actor.mjs";

const { HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

/** What every actor sheet shares: tabs, buttons, dropping and dragging. */
export class SnSActorSheet extends HandlebarsApplicationMixin(ActorSheetV2) {

  /** The tabs along the top, in order. Each sheet sets its own. */
  static SHEET_TABS = [];

  static DEFAULT_OPTIONS = {
    classes: ["sns", "sheet", "actor"],
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: {
      editPortrait: SnSActorSheet.#onEditPortrait,
      rollAbility: SnSActorSheet.#onRollAbility,
      rollSave: SnSActorSheet.#onRollSave,
      rollSkill: SnSActorSheet.#onRollSkill,
      rollCustomSkill: SnSActorSheet.#onRollCustomSkill,
      rollInit: SnSActorSheet.#onRollInit,
      rollCMB: SnSActorSheet.#onRollCMB,
      rollMagic: SnSActorSheet.#onRollMagic,
      attack: SnSActorSheet.#onAttack,
      damage: SnSActorSheet.#onDamage,
      critDamage: SnSActorSheet.#onCritDamage,
      takeDamage: SnSActorSheet.#onTakeDamage,
      heal: SnSActorSheet.#onHeal,
      regen: SnSActorSheet.#onRegen,
      reboot: SnSActorSheet.#onReboot,
      rest: SnSActorSheet.#onRest,
      spendSP: SnSActorSheet.#onSpendSP,
      itemCreate: SnSActorSheet.#onItemCreate,
      itemEdit: SnSActorSheet.#onItemEdit,
      itemDelete: SnSActorSheet.#onItemDelete,
      itemChat: SnSActorSheet.#onItemChat,
      itemToggle: SnSActorSheet.#onItemToggle,
      addCustomSkill: SnSActorSheet.#onAddCustomSkill,
      deleteCustomSkill: SnSActorSheet.#onDeleteCustomSkill,
      addResource: SnSActorSheet.#onAddResource,
      deleteResource: SnSActorSheet.#onDeleteResource,
      cycleNetwork: SnSActorSheet.#onCycleNetwork,
      syncClass: SnSActorSheet.#onSyncClass,
      addSkill: SnSActorSheet.#onAddSkill,
      addSpecial: SnSActorSheet.#onAddSpecial,
      deleteSpecial: SnSActorSheet.#onDeleteSpecial,
      specialChat: SnSActorSheet.#onSpecialChat,
      restoreAll: SnSActorSheet.#onRestoreAll,
      openActor: SnSActorSheet.#onOpenActor,
      spendCore: SnSActorSheet.#onSpendCore,
      surge: SnSActorSheet.#onSurge,
      refuel: SnSActorSheet.#onRefuel,
      service: SnSActorSheet.#onService,
      toggleMount: SnSActorSheet.#onToggleMount
    }
  };

  tabGroups = { primary: "main" };

  _getTabs() {
    const active = this.tabGroups.primary;
    return Object.fromEntries(this.constructor.SHEET_TABS.map(t => [t.id, {
      ...t, group: "primary", active: t.id === active, cssClass: t.id === active ? "active" : ""
    }]));
  }

  /** Weapons with their numbers: natural ones first, then what it carries. */
  _weapons(items) {
    return [...(this.actor.system.attacks ?? []), ...items.filter(i => i.type === "weapon")].map(item => ({ item, natural: !!item.natural, mounted: !!item.flags?.["silicon-and-solstice"]?.mounted, stats: this.actor.getWeaponStats(item) }));
  }

  /** Talents of one kind, grouped by sphere. */
  _talentGroups(items, kind) {
    const order = Object.keys(SNS.talentRoles), groups = {};
    for (const t of items.filter(i => i.type === "talent" && i.system.kind === kind)) (groups[t.system.sphere || "Unsorted"] ??= []).push(t);
    return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b)).map(([sphere, list]) => ({
      sphere, items: list.sort((a, b) => order.indexOf(a.system.role) - order.indexOf(b.system.role) || a.name.localeCompare(b.name))
    }));
  }

  /** Every actor of these types the player can see, for an owner or pilot picker. */
  _actorChoices(types, none) {
    const list = globalThis.game?.actors?.filter?.(a => types.includes(a.type) && a.visible !== false) ?? [];
    return { "": none, ...Object.fromEntries(list.sort((a, b) => a.name.localeCompare(b.name)).map(a => [a.id, a.name])) };
  }

  _enrich(html) {
    const TE = foundry.applications.ux.TextEditor.implementation;
    return TE.enrichHTML(html ?? "", { relativeTo: this.actor, secrets: this.actor.isOwner });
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

  /** Carried weapons and natural ones alike. */
  static #attack(target) { return this.actor.getAttack(target.closest("[data-item-id]")?.dataset.itemId); }

  static #onAttack(event, target) {
    const item = SnSActorSheet.#attack.call(this, target);
    if (item) this.actor.rollAttack(item);
  }
  static #onDamage(event, target) {
    const item = SnSActorSheet.#attack.call(this, target);
    if (item) this.actor.rollDamage(item);
  }
  static #onCritDamage(event, target) {
    const item = SnSActorSheet.#attack.call(this, target);
    if (item) this.actor.rollDamage(item, { critical: true });
  }

  static #onTakeDamage() { this.actor.damageDialog(); }
  static #onHeal() { this.actor.healDialog(); }
  static #onRegen() { this.actor.regenerate(); }
  static #onReboot() { return this.actor.rebootDialog(); }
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
  static #onSyncClass(event, target) {
    const cls = SnSActorSheet.#item.call(this, target);
    if (!cls) return;
    if (SNS.classPaths[cls.name] && !cls.system.path) ui.notifications.warn(`Choose a ${SNS.classPaths[cls.name].label} for ${cls.name} beside its Rank.`);
    syncClass(this.actor, cls);
  }
  static #onItemEdit(event, target) {
    SnSActorSheet.#item.call(this, target)?.sheet.render({ force: true });
  }
  static async #onItemDelete(event, target) {
    const item = SnSActorSheet.#item.call(this, target);
    if (!item) return;
    const ok = await DialogV2.confirm({
      window: { title: `Delete ${item.name}?` },
      content: `<p>Remove <b>${item.name}</b> from ${this.actor.name}?</p>`,
      rejectClose: false
    });
    if (ok) item.delete();
  }
  static #onItemChat(event, target) {
    SnSActorSheet.#item.call(this, target)?.toChat();
  }
  static #onItemToggle(event, target) {
    const item = SnSActorSheet.#item.call(this, target);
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

  /* ----- Enemies, companions and frames ----- */

  static #onAddSkill(event, target) {
    const key = target.closest(".add-skill")?.querySelector("select")?.value ?? "";
    const known = SNS.skills[key];
    this.actor.update({ [`system.customSkills.${foundry.utils.randomID()}`]: known
      ? { name: known.label, ability: known.ability, acp: !!known.acp } : { name: "New skill", ability: "" } });
  }
  static #onAddSpecial() {
    const list = Object.values(this.actor.system.specials);
    this.actor.update({ [`system.specials.${foundry.utils.randomID()}`]: { name: "New ability", kind: "Ex", text: "", sort: Math.max(0, ...list.map(s => s.sort)) + 1 } });
  }
  static #onDeleteSpecial(event, target) {
    this.actor.update({ [`system.specials.-=${target.dataset.id}`]: null });
  }
  static #onSpecialChat(event, target) {
    const s = this.actor.system.specials[target.dataset.id];
    if (!s) return;
    const safe = t => foundry.utils.escapeHTML?.(t) ?? t.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
    ChatMessage.implementation.create({ speaker: this.actor.speaker, content: chatCard(safe(s.name), { label: `RIN // ${safe(this.actor.name)}`, tone: "sun", subtitle: safe(s.kind), notes: safe(s.text).split(/\n+/) }) });
  }
  static #onRestoreAll() { this.actor.restoreAll(); }
  static #onOpenActor(event, target) { game.actors.get(target.dataset.actorId)?.sheet.render({ force: true }); }
  static #onSurge() { this.actor.toggleSurge(); }
  static #onRefuel() { this.actor.refuelCore(); }
  static #onService() { this.actor.serviceFrame(); }
  static #onToggleMount(event, target) {
    const item = SnSActorSheet.#item.call(this, target);
    if (item) item.update({ "flags.silicon-and-solstice.mounted": !item.flags?.["silicon-and-solstice"]?.mounted });
  }
  static async #onSpendCore() {
    const core = this.actor.system.core;
    const amount = await DialogV2.prompt({
      window: { title: `Spend core charges: ${this.actor.name}` },
      content: `<div class="sns-dialog"><p class="proc">RIN // Frame telemetry · core draw</p><div class="form-group"><label>Charges</label><input type="number" name="amount" value="1" min="1" max="${core.value}" autofocus></div><p class="hint">${core.value}/${core.max} available.</p></div>`,
      ok: { label: "Spend", callback: (event, button) => Number(button.form.elements.amount.value) || 0 },
      rejectClose: false
    });
    if (amount > 0) this.actor.spendCore(amount);
  }
}
