import { chatCard } from "./actor.mjs";

export class SnSItem extends Item {

  /** A Reclaimer has one race: adding a new one replaces the old. */
  async _preCreate(data, options, user) {
    const allowed = await super._preCreate(data, options, user);
    if (allowed === false) return false;
    if (this.type === "race" && this.parent?.documentName === "Actor") {
      const old = this.parent.items.filter(i => i.type === "race").map(i => i.id);
      if (old.length) await this.parent.deleteEmbeddedDocuments("Item", old);
    }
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
