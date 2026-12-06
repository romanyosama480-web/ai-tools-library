// Logo option B (the approved lockup): the tile mark, then EAI in full weight with
// WORLD letterspaced under it. HTML text, not SVG text, so the type scales cleanly
// at every size.
//
// The mark itself is four tiles turned 45 degrees, so the cluster reads as one
// diamond of four diamonds (the owner's pick, Dec 2026). Each tile has its own
// colour token: the three ink tiles follow the logo ink until the owner gives one
// a colour of its own, and the fourth is his accent. Nothing is hardcoded here, so
// a change in Admin repaints the mark everywhere it appears.
const TILE = 24;
const RADIUS = 7;
const GAP = 6;
const A = (100 - (TILE * 2 + GAP)) / 2;
const B = A + TILE + GAP;

const Tiles = () => (
  <g transform="rotate(45 50 50)">
    <rect x={A} y={A} width={TILE} height={TILE} rx={RADIUS} fill="var(--t-logo-1, var(--t-logo-ink, currentColor))" />
    <rect x={B} y={A} width={TILE} height={TILE} rx={RADIUS} fill="var(--t-logo-2, var(--t-logo-ink, currentColor))" />
    <rect x={A} y={B} width={TILE} height={TILE} rx={RADIUS} fill="var(--t-logo-3, var(--t-logo-ink, currentColor))" />
    <rect x={B} y={B} width={TILE} height={TILE} rx={RADIUS} fill="var(--t-logo-4, var(--t-logo-ink, currentColor))" />
  </g>
);

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 100 100" role="img" aria-label="EAI World" xmlns="http://www.w3.org/2000/svg">
      <Tiles />
    </svg>
  );
}

export function LogoB({ className }: { className?: string }) {
  return (
    <span className={`logo-lockup${className ? ' ' + className : ''}`}>
      <LogoMark className="logo-tiles" />
      <span className="logo-words" aria-hidden="true">
        <b>EAI</b>
        <i>WORLD</i>
      </span>
    </span>
  );
}
