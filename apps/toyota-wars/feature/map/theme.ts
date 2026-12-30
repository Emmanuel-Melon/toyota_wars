// apps/toyota-wars/feature/map/theme.ts
export const INK = "#2b2012";
export const PAPER_HALO = "rgba(226, 211, 176, 0.92)";
export const UNCONFIRMED_FILL = "#9a8e76";
export const SELECT = "#b45309";

/** id of the SVG stripe pattern used for "occupied" markers */
export const STRIPES_ID = "sm-stripes";

export const MAP_CSS = `
.sm-pulse{transform-box:fill-box;transform-origin:center;animation:sm-pulse 1.9s ease-out infinite}
@keyframes sm-pulse{0%{transform:scale(1);opacity:.85}100%{transform:scale(2);opacity:0}}
@media (prefers-reduced-motion:reduce){.sm-pulse{animation:none;opacity:.5}}
.sm-marker{cursor:pointer;outline:none}
.sm-marker:focus-visible .sm-hit{stroke:${SELECT};stroke-width:2}
.sm-btn{width:34px;height:34px;border:1px solid rgba(43,32,18,.55);background:rgba(226,211,176,.94);color:${INK};font:600 18px/1 Georgia,serif;cursor:pointer}
.sm-btn:hover{background:#eadcb8}
.sm-btn:focus-visible{outline:2px solid ${SELECT};outline-offset:1px}
`;
