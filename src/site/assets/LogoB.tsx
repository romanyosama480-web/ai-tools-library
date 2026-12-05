// Logo option B (the approved lockup): the tile mark, then EAI in full weight with
// WORLD letterspaced under it. HTML text, not SVG text, so the type scales cleanly
// at every size. The two colours are theme tokens (logoInk, logoMark) and appear in
// the Admin colour list with every other token.
const Tiles = () => (
  <>
    <rect x="22" y="42" width="26" height="26" rx="7" fill="currentColor" />
    <rect x="54" y="42" width="26" height="26" rx="7" fill="currentColor" />
    <rect x="22" y="74" width="26" height="26" rx="7" fill="currentColor" />
    <rect x="54" y="74" width="26" height="26" rx="7" fill="var(--t-logo-mark)" transform="rotate(-14 67 87)" />
  </>
);

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="16 36 76 76" role="img" aria-label="EAI World" xmlns="http://www.w3.org/2000/svg">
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
