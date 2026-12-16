// The title-bar logo wakes up after 3 seconds of hovering (the animated drawing goes inline) and
// goes still when the pointer leaves. Checks all four family sites, which share
// web/public/logo-alive.js:   node test/browser/logo.test.mjs [local base for uploadmycut]
import { chromium } from 'playwright-core';
import { CHROME, OUT, check, failed } from './lib.mjs';

const sites = ['uploadmycode', 'uploadmylaser', 'uploadmymodel', 'uploadmycut'];
const browser = await chromium.launch({ executablePath: CHROME });
for (const site of sites) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`https://${site}.com/`);
  const logo = page.locator('img[data-logo]').first();
  await logo.waitFor();
  const alive = () => page.evaluate(() => {
    const img = document.querySelector('img[data-logo]');
    const next = img.nextElementSibling;
    return !!next && next.nodeName.toLowerCase() === 'svg' && getComputedStyle(img).display === 'none';
  });
  const box = await logo.boundingBox();
  await logo.hover();
  await page.waitForTimeout(1500);
  check(`${site}: still after 1.5 s`, !(await alive()));
  await page.waitForTimeout(2000);
  check(`${site}: awake after 3.5 s`, await alive());
  const clip = { x: box.x - 2, y: box.y - 2, width: box.width + 4, height: box.height + 4 };
  const a = await page.screenshot({ clip });
  await page.waitForTimeout(190);
  const b = await page.screenshot({ clip });
  await page.screenshot({ path: `${OUT}logo-${site}.png`, clip });
  check(`${site}: the drawing moves`, !a.equals(b));
  check(`${site}: same size as the still logo`, await page.evaluate(() => {
    const svg = document.querySelector('img[data-logo] + svg').getBoundingClientRect();
    const img = document.querySelector('img[data-logo]');
    return Math.abs(svg.width - img.width) < 1 && Math.abs(svg.height - img.height) < 1;
  }));
  await page.mouse.move(700, 500);
  await page.waitForTimeout(200);
  check(`${site}: still again after leaving`, !(await alive()) && (await logo.isVisible()));
  check(`${site}: no page errors`, errors.length === 0, errors.join(' | '));
  await page.close();
}
// Phones: tap to wake, tap to stop, stops by itself after 6 s, and a tap never follows a link.
for (const site of sites) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`https://${site}.com/`);
  const logo = page.locator('img[data-logo]').first();
  await logo.waitFor();
  const alive = () => page.evaluate(() => !!document.querySelector('img[data-logo] + svg'));
  await logo.tap();
  await page.waitForTimeout(600);
  check(`${site} phone: tap wakes it`, await alive());
  await page.locator('img[data-logo] + svg').tap();
  await page.waitForTimeout(300);
  check(`${site} phone: tap again stops it`, !(await alive()) && (await logo.isVisible()));
  await logo.tap();
  await page.waitForTimeout(600);
  check(`${site} phone: wakes again`, await alive());
  await page.waitForTimeout(6200);
  check(`${site} phone: stops by itself after 6 s`, !(await alive()));
  check(`${site} phone: no page errors`, errors.length === 0, errors.join(' | '));
  await ctx.close();
}
// Every teacher page's logo is a link back to the student page (Dalton 2026-12-16): a click, a click on
// the moving robot, and a tap all go to /.
const teacherPages = { uploadmycode: '/teacher', uploadmylaser: '/teacher/', uploadmymodel: '/teacher/', uploadmycut: '/teacher/' };
const home = (page) => new URL(page.url()).pathname === '/';
for (const site of sites) {
  const url = `https://${site}.com${teacherPages[site]}`;
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  await page.goto(url);
  await Promise.all([page.waitForURL((u) => u.pathname === '/', { timeout: 5000 }), page.locator('img[data-logo]').first().click()]).catch(() => {});
  check(`${site} teacher: logo click goes to the student page`, home(page), page.url());
  await page.goto(url);
  const logo = page.locator('img[data-logo]').first();
  await logo.hover();
  await page.waitForTimeout(3500);
  const moving = page.locator('img[data-logo] + svg');
  check(`${site} teacher: logo still wakes on hover`, await moving.count() === 1);
  await Promise.all([page.waitForURL((u) => u.pathname === '/', { timeout: 5000 }), moving.click()]).catch(() => {});
  check(`${site} teacher: click on the moving robot goes to the student page`, home(page), page.url());
  await page.close();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const phone = await ctx.newPage();
  await phone.goto(url);
  await Promise.all([phone.waitForURL((u) => u.pathname === '/', { timeout: 5000 }), phone.locator('img[data-logo]').first().tap()]).catch(() => {});
  check(`${site} teacher phone: tap goes to the student page`, home(phone), phone.url());
  await ctx.close();
}

// Less motion asked for: never wakes.
const calm = await browser.newPage({ reducedMotion: 'reduce' });
await calm.goto('https://uploadmycut.com/');
await calm.locator('img[data-logo]').first().hover();
await calm.waitForTimeout(3600);
check('reduced motion: stays still', await calm.evaluate(() => !document.querySelector('img[data-logo] + svg')));
await browser.close();
process.exitCode = failed() ? 1 : 0;
