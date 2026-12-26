import { SNS } from "../config.mjs";
import { chatCard } from "./actor.mjs";

export class SnSItem extends Item {

  /** Rules for what a Reclaimer can hold: one race, and one entry per class. */
  async _preCreate(data, options, user) {
    const allowed = await super._preCreate(data, options, user);
    if (allowed === false) return false;
    const actor = this.parent;
    if (actor?.documentName !== "Actor") return;

    if (this.type === "class" && actor.items.some(i => i.type === "class" && i.name === this.name)) {
      ui.notifications.warn(`${actor.name} already has ${this.name}. Raise its Rank on the Features tab instead.`);
      return false;
    }

    if (this.type === "race") {
      const bonus = this.system.abilityChoice;
      if (bonus > 0) {
        const key = await this.#chooseAbility(bonus);
        if (!key) return false; // closed without choosing: leave the character as it was
        this.updateSource({ [`system.abilityBonus.${key}`]: this.system.abilityBonus[key] + bonus, "system.abilityChoice": 0 });
      }
      const old = actor.items.filter(i => i.type === "race").map(i => i.id);
      if (old.length) await actor.deleteEmbeddedDocuments("Item", old);
    }
  }

  /** A class brings its magic type with it, if the character has none yet. */
  _onCreate(data, options, userId) {
    super._onCreate(data, options, userId);
    if (userId !== game.user.id || this.type !== "class" || this.parent?.documentName !== "Actor") return;
    const type = this.system.magicType;
    if (type !== "none" && this.parent.system.magic?.type === "none") this.parent.update({ "system.magic.type": type });
  }

  async #chooseAbility(bonus) {
    const options = Object.entries(SNS.abilities).map(([k, label]) => `<option value="${k}">${label}</option>`).join("");
    return foundry.applications.api.DialogV2.prompt({
      window: { title: `${this.name}: ability score` },
      content: `<div class="sns-dialog"><p class="proc">RIN // Registration · choose one</p>
        <div class="form-group"><label>+${bonus} to</label><select name="ability">${options}</select></div></div>`,
      ok: { label: "Confirm", callback: (event, button) => button.form.elements.ability.value },
      rejectClose: false
    });
  }

  /** Post the item's description to chat. */
  async toChat() {
    const enriched = await foundry.applications.ux.TextEditor.implementation.enrichHTML(this.system.description ?? "", {
      relativeTo: this, secrets: false
    });
    const s = this.system;
    const tags = [];
    if (this.type === "talent") tags.push(s.sphere, s.legendary ? "Legendary" : "", s.action, s.cost);
    if (this.type === "feat") tags.push(s.tags);
    if (this.type === "hypertech") tags.push(s.effect);
    if (this.type === "cybernetic") tags.push(s.effect);
    return ChatMessage.implementation.create({
      speaker: ChatMessage.implementation.getSpeaker({ actor: this.actor }),
      content: chatCard(this.name, { label: `RIN // Data entry · ${game.i18n.localize(`TYPES.Item.${this.type}`)}`, tone: "sun", tags }) + `<div class="sns-chat-desc">${enriched}</div>`
    });
  }
}
