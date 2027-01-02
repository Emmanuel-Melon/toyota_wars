export type Faction = "ally" | "enemy";
export type StencilKind = "crosshatch" | "chevron" | "diag_stripes" | "slash_triple";
export type EmblemKind = "shield" | "star_ring" | "crossed_swords" | "crescent_badge";

export interface FactionLiveryPool {
  bodyColors: string[];
  paintColors: string[];
  accentColors: string[];
  doorSlogans: string[];
  bedSlogans: string[];
  tailgateSlogans: string[];
  emblems: EmblemKind[];
  stencils: StencilKind[];
  bedBannerChance: number;
  stencilChance: number;
}

export const FACTION_LIVERIES: Record<Faction, FactionLiveryPool> = {
  ally: {
    bodyColors: ["#c8b796", "#b8a882", "#59634e", "#8f8368"],
    paintColors: ["#f3efe4", "#e6b84c", "#d9d4c5"],
    accentColors: ["#2d5e3a", "#c97a2b"],
    doorSlogans: ["الكتيبة 07", "الصمود", "لواء النصر", "الفرقة الأولى", "سرية الدروع"],
    bedSlogans: ["الصمود", "لا تراجع", "المتحرك السريع", "درع الوطن", "كتيبة الصقور"],
    tailgateSlogans: ["07", "14", "22", "الصمود", "النصر"],
    emblems: ["shield", "star_ring"],
    stencils: ["chevron", "diag_stripes"],
    bedBannerChance: 0.45,
    stencilChance: 0.55,
  },
  enemy: {
    bodyColors: ["#222522", "#3a4230", "#4b4336", "#2f332c"],
    paintColors: ["#e8e3d5", "#c84630", "#d4b26a"],
    accentColors: ["#8f2820", "#1b1c1a"],
    doorSlogans: ["سرية العاصفة", "الذئب", "مجموعة 4", "فوج النار", "كتيبة البرق"],
    bedSlogans: ["العاصفة", "البرق", "خط النار", "الذئب الأسود", "قوات الاقتحام"],
    tailgateSlogans: ["404", "X-9", "العاصفة", "99"],
    emblems: ["crossed_swords", "crescent_badge"],
    stencils: ["crosshatch", "slash_triple"],
    bedBannerChance: 0.65,
    stencilChance: 0.75,
  },
};