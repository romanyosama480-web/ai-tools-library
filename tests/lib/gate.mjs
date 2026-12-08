// The gate is provider-first: it shows the provider routes first and only renders the email and
// password fields after one of the email routes is chosen. A suite that waits for the field on
// arrival is waiting for a page that no longer exists, so every suite opens the route through here.
export const openEmailForm = async (page, timeout = 25000) => {
  if (await page.$('input[type=email]')) return 'present';
  const hit = await page.evaluate(() => {
    const route = /بريد (جوجل|مايكروسوفت)|Google email|Microsoft email/i;
    const link = /الربط|link/i;
    const el = [...document.querySelectorAll('button, [role="tab"]')]
      .find((x) => { const t = (x.textContent || '').trim(); return route.test(t) && !link.test(t); });
    if (!el) return null;
    el.click();
    return (el.textContent || '').trim().slice(0, 40);
  });
  await new Promise((r) => setTimeout(r, 500));
  await page.waitForSelector('input[type=email]', { timeout });
  return hit || 'waited';
};
