// The gate is provider-first: it shows the provider routes first and only renders the email and
// password fields after one of the email routes is chosen. A suite that waits for the field on
// arrival is waiting for a page that no longer exists, so every suite opens the route through here.
export const openEmailForm = async (page, timeout = 25000) => {
  // A freshly loaded page can still be hydrating: neither the routes nor the field exist yet, so
  // deciding "already present" here would fall through to a wait for a page that never appears.
  await page.waitForFunction(
    () => !!document.querySelector('input[type=email]') ||
      [...document.querySelectorAll('button, [role="tab"]')]
        .some((x) => /بريد (جوجل|مايكروسوفت)|Google email|Microsoft email/i.test(x.textContent || '')),
    { timeout },
  );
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

// The gate keeps both auth forms mounted, so `page.type('input[type=email]')` can land in the
// hidden one and the visible form then submits empty (validation stops it, no request is made).
// Type and submit through the form the visitor can actually see.
const visibleForm = () => {
  const forms = [...document.querySelectorAll('form.auth-form')];
  return forms.find((f) => f.offsetParent !== null) || forms[0] || null;
};
// The gate asks one thing at a time: the address, then the password (or the code, then a password
// for a new account). A suite that types a password on arrival is typing into a screen that comes
// one step later, so this advances the form the way a visitor does and then fills every password
// field the screen shows (a new account asks for it twice, and a person types it twice).
const clickContinue = async (page) => {
  const ok = await page.evaluate(() => {
    const forms = [...document.querySelectorAll('form.auth-form')];
    const form = forms.find((f) => f.offsetParent !== null) || forms[0];
    const b = form && form.querySelector('button[type=submit]');
    if (!b || b.disabled) return false;
    b.click();
    return true;
  });
  if (!ok) throw new Error('the gate has no enabled continue button');
  await new Promise((r) => setTimeout(r, 700));
};
export const typeInGate = async (page, selector, value) => {
  const fill = () => page.evaluate((sel, val) => {
    const forms = [...document.querySelectorAll('form.auth-form')];
    const form = forms.find((f) => f.offsetParent !== null) || forms[0];
    if (!form) return 0;
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    const fields = [...form.querySelectorAll(sel)].filter((el) => el.offsetParent !== null);
    for (const el of fields) {
      el.focus();
      set.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return fields.length;
  }, selector, value);
  let n = await fill();
  if (n === 0) {
    await clickContinue(page);
    await page.waitForFunction(
      (sel) => {
        const forms = [...document.querySelectorAll('form.auth-form')];
        const form = forms.find((f) => f.offsetParent !== null) || forms[0];
        return !!form && [...form.querySelectorAll(sel)].some((el) => el.offsetParent !== null);
      },
      { timeout: 15000 },
      selector,
    );
    n = await fill();
  }
  if (n === 0) throw new Error(`the visible gate form has no ${selector}`);
};
export const submitGate = async (page) => {
  const ok = await page.evaluate(() => {
    const forms = [...document.querySelectorAll('form.auth-form')];
    const form = forms.find((f) => f.offsetParent !== null) || forms[0];
    const b = form && form.querySelector('button[type=submit]');
    if (!b) return false;
    b.click();
    return true;
  });
  if (!ok) throw new Error('the visible gate form has no submit button');
};
// The sign-up tab lives beside the sign-in tab; clicking a button whose text merely mentions
// sign-up (the submit button does) never switches the form.
export const chooseSignUpTab = async (page) => {
  const hit = await page.evaluate(() => {
    const tab = [...document.querySelectorAll('[role="tab"], button')]
      .find((x) => /^(حساب جديد|Sign up)$/i.test((x.textContent || '').trim()));
    if (!tab) return false;
    tab.click();
    return true;
  });
  if (!hit) throw new Error('the sign-up tab was not found');
  await new Promise((r) => setTimeout(r, 600));
};
export const chooseSignInTab = async (page) => {
  const hit = await page.evaluate(() => {
    const tab = [...document.querySelectorAll('[role="tab"], button')]
      .find((x) => /^(تسجيل الدخول|Sign in)$/i.test((x.textContent || '').trim()));
    if (!tab) return false;
    tab.click();
    return true;
  });
  if (!hit) throw new Error('the sign-in tab was not found');
  await new Promise((r) => setTimeout(r, 600));
};
