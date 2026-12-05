// Logo option B: four rounded tiles, the fourth knocked out of line in the mark
// colour. Both colours are theme tokens, so the owner can change them from Admin
// like every other colour on the site.
export function LogoB({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="16 34 316 88" role="img" aria-label="EAI World" xmlns="http://www.w3.org/2000/svg">
      <rect x="22" y="42" width="26" height="26" rx="7" fill="currentColor" />
      <rect x="54" y="42" width="26" height="26" rx="7" fill="currentColor" />
      <rect x="22" y="74" width="26" height="26" rx="7" fill="currentColor" />
      <rect x="54" y="74" width="26" height="26" rx="7" fill="var(--t-logo-mark)" transform="rotate(-14 67 87)" />
      <text x="96" y="84" fontFamily="var(--t-font-head)" fontSize="44" fontWeight="800" letterSpacing="-1" fill="currentColor">EAI</text>
      <text x="99" y="106" fontFamily="var(--t-font-head)" fontSize="12" fontWeight="600" letterSpacing="6.5" fill="currentColor" opacity="0.62">WORLD</text>
    </svg>
  );
}
