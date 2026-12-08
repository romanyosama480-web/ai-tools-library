// The bot's button lands here with the session token in the address (?tg=<32 hex>). The site
// adopts that token on load and finishes by itself, so nothing depends on a tab that is still
// watching a timer. The parameter is taken out of the address as it is read, so a refresh cannot
// replay a token that has already been spent.
export function takeHandoffToken(): string {
  try {
    const url = new URL(window.location.href);
    const token = String(url.searchParams.get('tg') || '').trim();
    if (!token) return '';
    url.searchParams.delete('tg');
    const clean = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(window.history.state, '', clean);
    return /^[0-9a-f]{32}$/.test(token) ? token : '';
  } catch {
    return '';
  }
}
