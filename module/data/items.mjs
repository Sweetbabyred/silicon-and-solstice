import { SNS } from "../config.mjs";

const { SchemaField, NumberField, StringField, BooleanField, HTMLField } = foundry.data.fields;

const int = (initial = 0, opts = {}) => new NumberField({ required: true, nullable: false, integer: true, initial, ...opts });
const num = (initial = 0, opts = {}) => new NumberField({ required: true, nullable: false, initial, ...opts });
const str = (initial = "", opts = {}) => new StringField({ required: true, blank: true, initial, ...opts });
const bool = (initial = false) => new BooleanField({ initial });

/** Shared by every item type. */
class BaseItemData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      description: new HTMLField({ required: true, blank: true }),
      source: str()
    };
  }
}

/** Shared by things you carry. */
class PhysicalItemData extends BaseItemData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      quantity: int(1, { min: 0 }),
      weight: num(0, { min: 0 }),
      cost: int(0, { min: 0 }),
      equipped: bool(false)
    };
  }
}

const charges = () => new SchemaField({ value: int(0, { min: 0 }), max: int(0, { min: 0 }) });

/* -------------------------------------------- */

export class ClassData extends BaseItemData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      levels: int(1, { min: 0, max: 20 }),
      role: str(),
      hd: int(8, { choices: [6, 8, 10, 12] }),
      bab: str("full", { choices: Object.keys(SNS.babProgressions) }),
      saves: new SchemaField({ fort: bool(), ref: bool(), will: bool() }),
      skillsPerRank: int(4, { min: 0 }),
      casting: str("none", { choices: Object.keys(SNS.castingProgressions) }),
      magicType: str("none", { choices: Object.keys(SNS.magicTypes) }),
      combatTalents: str("none", { choices: Object.keys(SNS.combatTalentSchedules) }),
      practitioner: str(""),
      path: str(),
      bonusSphere: str(),
      bpPerRank: int(0),
      classSkills: new SchemaField(Object.fromEntries(Object.keys(SNS.skills).map(k => [k, bool()])))
    };
  }
}

export class RaceData extends BaseItemData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      creatureType: str("Humanoid"),
      size: str("medium", { choices: Object.keys(SNS.sizes) }),
      speed: int(30, { min: 0 }),
      abilityBonus: new SchemaField(Object.fromEntries(Object.keys(SNS.abilities).map(k => [k, int(0)]))),
      abilityChoice: int(0, { min: 0 }),
      augmented: bool(false),
      construct: bool(false),
      languages: str()
    };
  }
}

export class FeatData extends BaseItemData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      category: str("feat", { choices: Object.keys(SNS.featCategories) }),
      tags: str(),
      prerequisites: str(),
      uses: charges(),
      daily: bool(false),
      // Class features and the options you pick for them
      className: str(),
      rank: int(0, { min: 0, max: 20 }),
      group: str(),
      action: str(),
      cost: str(),
      points: int(0, { min: 0 }),
      free: bool(false)
    };
  }
}

export class TalentData extends BaseItemData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      sphere: str(),
      kind: str("magic", { choices: Object.keys(SNS.talentKinds) }),
      role: str("talent", { choices: Object.keys(SNS.talentRoles) }),
      tags: str(),
      free: bool(false),
      legendary: bool(false),
      advanced: bool(false),
      action: str(),
      cost: str(),
      prerequisites: str()
    };
  }
}

export class WeaponData extends PhysicalItemData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      family: str("mono", { choices: Object.keys(SNS.weaponFamilies) }),
      proficiency: str("simple", { choices: Object.keys(SNS.proficiencyGroups) }),
      handedness: str("one", { choices: Object.keys(SNS.weaponHandedness) }),
      rangeType: str("melee", { choices: Object.keys(SNS.weaponRanges) }),
      range: str(),
      damage: str("1d8"),
      damageType: str("S"),
      critRange: int(20, { min: 2, max: 20 }),
      critMult: int(2, { min: 1 }),
      charges: charges(),
      usage: int(0, { min: 0 }),
      usagePer: str("round", { choices: Object.keys(SNS.usagePer) }),
      modern: bool(true),
      energy: bool(false),
      penetrating: int(0, { min: 0 }),
      burnThrough: int(0, { min: 0 }),
      properties: str(),
      enhancement: int(0, { min: 0 }),
      attackAbility: str(""),
      damageAbility: str("str"),
      damageMult: str("1", { choices: Object.keys(SNS.damageMults) }),
      attackBonus: int(0),
      damageBonus: int(0),
      proficient: bool(true)
    };
  }
}

export class ArmorData extends PhysicalItemData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      category: str("light", { choices: Object.keys(SNS.armorCategories) }),
      armorBonus: int(0, { min: 0 }),
      enhancement: int(0, { min: 0 }),
      maxDex: new NumberField({ required: false, nullable: true, integer: true, initial: null, min: 0 }),
      acp: int(0, { max: 0 }),
      spellFailure: int(0, { min: 0, max: 100 }),
      touch: bool(false),
      material: str("standard", { choices: Object.keys(SNS.armorMaterials) }),
      charges: charges(),
      mods: str(),
      properties: str(),
      proficient: bool(true)
    };
  }
}

export class GearData extends PhysicalItemData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      category: str(),
      charges: charges()
    };
  }
}

export class HypertechData extends PhysicalItemData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      category: str("constant", { choices: Object.keys(SNS.hypertechCategories) }),
      slot: str("none", { choices: Object.keys(SNS.slots) }),
      casterLevel: int(0, { min: 0 }),
      charges: charges(),
      daily: bool(false),
      keyed: str(),
      woven: bool(false),
      irradiated: bool(false),
      effect: str()
    };
  }
}

export class CyberneticData extends BaseItemData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      grade: str("minor", { choices: Object.keys(SNS.cyberGrades) }),
      slot: str("none", { choices: Object.keys(SNS.slots) }),
      installed: bool(true),
      woven: bool(false),
      irradiated: bool(false),
      cost: int(0, { min: 0 }),
      effect: str()
    };
  }
}

export const ITEM_MODELS = {
  class: ClassData,
  race: RaceData,
  feat: FeatData,
  talent: TalentData,
  weapon: WeaponData,
  armor: ArmorData,
  gear: GearData,
  hypertech: HypertechData,
  cybernetic: CyberneticData
};
