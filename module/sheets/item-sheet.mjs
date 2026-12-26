import { SNS } from "../config.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ItemSheetV2 } = foundry.applications.sheets;

const T = "systems/silicon-and-solstice/templates/item";

export class SnSItemSheet extends HandlebarsApplicationMixin(ItemSheetV2) {

  static DEFAULT_OPTIONS = {
    classes: ["sns", "sheet", "item"],
    position: { width: 600, height: 680 },
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: {
      editImage: SnSItemSheet.#onEditImage
    }
  };

  static PARTS = {
    header: { template: `${T}/header.hbs` },
    body: { template: `${T}/body.hbs`, scrollable: [""] }
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const item = this.item;
    const TE = foundry.applications.ux.TextEditor.implementation;
    Object.assign(context, {
      item,
      system: item.system,
      source: item.system._source,
      config: SNS,
      editable: this.isEditable,
      typeLabel: item.type === "feat" ? SNS.featCategories[item.system.category] : game.i18n.localize(`TYPES.Item.${item.type}`),
      detailsPartial: `${T}/details/${item.type}.hbs`,
      enrichedDescription: await TE.enrichHTML(item.system.description ?? "", { relativeTo: item, secrets: item.isOwner }),
      skillList: Object.entries(SNS.skills).map(([key, cfg]) => ({
        key, label: cfg.label, bg: !!cfg.bg, on: !!item.system.classSkills?.[key]
      })),
      abilityList: Object.entries(SNS.abilities).map(([key, label]) => ({
        key, label, abbr: SNS.abilityAbbr[key], value: item.system.abilityBonus?.[key] ?? 0
      })),
      choices: {
        hd: { 6: "d6", 8: "d8", 10: "d10", 12: "d12" },
        practitioner: { "": "None", ...SNS.abilities },
        yesNo: { true: "Yes", false: "No" }
      }
    });
    return context;
  }

  static #onEditImage() {
    if (!this.isEditable) return;
    const FP = foundry.applications.apps.FilePicker.implementation;
    new FP({ type: "image", current: this.item.img, callback: path => this.item.update({ img: path }) }).browse();
  }
}
