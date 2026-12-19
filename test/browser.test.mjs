// Browser test of the demo page with simulated sensors (Playwright).
// Run with: npm run test:browser. Set CHROME_PATH to use an installed Chrome instead of
// Playwright's bundled browser. Screenshots are written to test/screenshots/ (git-ignored).
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('..', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  try {
    const body = await readFile(join(root, path.endsWith('/') || path === '' ? join(path, 'index.html') : path));
    res.writeHead(200, { 'content-type': types[extname(path) || '.html'] ?? 'application/octet-stream' }).end(body);
  } catch { res.writeHead(404).end('not found'); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}/demo/`;
const shots = join(root, 'test', 'screenshots');
await mkdir(shots, { recursive: true });

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const phone = {
  viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
  userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 10 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36',
};
const errors = [];
let passed = 0;

async function open(query) {
  const context = await browser.newContext(phone);
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(`${query}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${query}: ${m.text()}`); });
  await page.goto(base + '?' + query);
  return page;
}
const value = (page, key) => page.locator(`dd[data-key="${key}"]`).textContent();
const slider = (page, name, v) => page.locator(`#sim-panel input[name=${name}]`).evaluate((el, x) => { el.value = String(x); el.dispatchEvent(new Event('input')); }, v);
async function check(name, fn) {
  try { await fn(); passed++; console.log('ok  -', name); }
  catch (error) { console.log('FAIL-', name); throw error; }
}

try {
  await check('map mode: intro, start, heading follows the phone', async () => {
    const page = await open('mode=map&sim=1&north=magnetic');
    await page.getByRole('heading', { name: 'Before you start' }).waitFor();
    await page.screenshot({ path: join(shots, 'intro-light.png') });
    await page.getByRole('button', { name: 'Allow and start' }).click();
    await page.locator('.gk-overlay').waitFor({ state: 'detached' });
    await page.waitForFunction(() => document.querySelector('dd[data-key="Heading"]')?.textContent?.startsWith('0°'));
    await slider(page, 'alpha', 90);
    await page.waitForFunction(() => document.querySelector('dd[data-key="Heading"]')?.textContent?.startsWith('270°'));
    assert.match(await value(page, 'Location'), /ok/);
    // Crossing north must turn the dial the short way, not spin it almost a full turn.
    await slider(page, 'alpha', 2);
    await page.waitForFunction(() => document.querySelector('dd[data-key="Heading"]')?.textContent?.startsWith('358°'));
    const before = Number(await page.locator('#rose').getAttribute('data-angle'));
    await slider(page, 'alpha', 358);
    await page.waitForFunction(() => document.querySelector('dd[data-key="Heading"]')?.textContent?.startsWith('2°'));
    const after = Number(await page.locator('#rose').getAttribute('data-angle'));
    assert.ok(Math.abs(after - before) < 10, `dial turned ${after - before}° instead of 4°`);
    await slider(page, 'beta', 88);
    await page.getByText('Hold the phone flat, like a tray.').waitFor();
    await page.screenshot({ path: join(shots, 'bar-flatter.png') });
    await page.context().close();
  });

  await check('aim mode with up/down reports pitch', async () => {
    const page = await open('mode=aim-pitch&sim=1&theme=dark&north=magnetic');
    await page.getByRole('button', { name: 'Allow and start' }).click();
    await slider(page, 'beta', 120);
    await page.waitForFunction(() => document.querySelector('dd[data-key="Up/down"]')?.textContent === '30°');
    assert.match(await value(page, 'Heading'), /^0°/);
    await page.screenshot({ path: join(shots, 'aim-dark.png') });
    await page.context().close();
  });

  await check('denied GPS shows Android steps and retry', async () => {
    const page = await open('mode=map&sim=1&theme=terminal&north=magnetic');
    await page.evaluate(() => { window.geoKitSim.denyGps = true; });
    await page.getByRole('button', { name: 'Allow and start' }).click();
    await page.getByRole('heading', { name: 'Location is not allowed' }).waitFor();
    await page.getByText('Motion sensors').count(); // not shown here
    await page.getByText('Location → Allow').first().waitFor();
    const bg = await page.locator('.gk-card').evaluate(el => getComputedStyle(el).backgroundColor);
    assert.equal(bg, 'rgb(3, 10, 3)', 'terminal theme applied');
    await page.screenshot({ path: join(shots, 'denied-terminal.png') });
    await page.evaluate(() => { window.geoKitSim.denyGps = false; });
    await page.getByRole('button', { name: 'Try again' }).click();
    await page.locator('.gk-overlay').waitFor({ state: 'detached' });
    await page.context().close();
  });

  await check('compass stopping gives a stale bar; no data at all gives a dismissible screen', async () => {
    const page = await open('mode=aim&sim=1&lang=sv&theme=parchment&north=magnetic');
    await page.getByRole('heading', { name: 'Innan du börjar' }).waitFor();
    await page.screenshot({ path: join(shots, 'intro-parchment-sv.png') });
    await page.getByRole('button', { name: 'Tillåt och starta' }).click();
    await slider(page, 'beta', 90);
    await page.waitForFunction(() => document.querySelector('dd[data-key="Compass"]')?.textContent === 'ok');
    await page.evaluate(() => { window.geoKitSim.compassOn = false; });
    await page.getByText('Kompassen pausad').waitFor({ timeout: 6000 });
    await page.context().close();

    const silent = await open('mode=aim&sim=1&lang=sv&north=magnetic');
    await silent.evaluate(() => { window.geoKitSim.compassOn = false; });
    await silent.getByRole('button', { name: 'Tillåt och starta' }).click();
    await silent.getByRole('heading', { name: 'Ingen kompassignal' }).waitFor({ timeout: 12000 });
    await silent.screenshot({ path: join(shots, 'missing-sv.png') });
    await silent.getByRole('button', { name: 'Fortsätt utan kompass' }).click();
    // F-031: the "without compass" bar can be tapped to get back to the compass screen.
    await silent.getByRole('button', { name: 'Utan kompass. Tryck för hjälp.' }).click();
    await silent.getByRole('heading', { name: 'Ingen kompassignal' }).waitFor();
    await silent.getByRole('button', { name: 'Fortsätt utan kompass' }).click();
    await silent.locator('.gk-bar').waitFor();
    await silent.context().close();
  });

  await check('required compass cannot be skipped', async () => {
    const page = await open('mode=aim&sim=1&require=1&north=magnetic');
    await page.evaluate(() => { window.geoKitSim.compassOn = false; });
    await page.getByRole('button', { name: 'Allow and start' }).click();
    await page.getByRole('heading', { name: 'No compass signal' }).waitFor({ timeout: 12000 });
    assert.equal(await page.getByRole('button', { name: 'Continue without compass' }).count(), 0);
    await page.context().close();
  });

  await check('calibration screen and north alignment', async () => {
    const page = await open('mode=map&sim=1&north=magnetic');
    await page.getByRole('button', { name: 'Allow and start' }).click();
    await slider(page, 'alpha', 40);
    await page.waitForFunction(() => document.querySelector('dd[data-key="Heading"]')?.textContent?.startsWith('320°'));
    // An earlier correction (here 30°) must survive "This is north" followed by Undo.
    await page.evaluate(() => window.geoKit.setHeadingOffset(30));
    await page.waitForFunction(() => document.querySelector('dd[data-key="Heading"]')?.textContent?.startsWith('350°'));
    await page.getByRole('button', { name: 'Calibrate screen' }).click();
    await page.getByRole('heading', { name: 'Calibrate the compass' }).waitFor();
    await page.screenshot({ path: join(shots, 'calibrate.png') });
    // F-031: "This is north" is a small link, not a second button; the button is "Done".
    assert.equal(await page.locator('.gk-link').count(), 1);
    assert.equal(await page.locator('.gk-btn').count(), 1);
    await page.getByRole('button', { name: 'This is north' }).click();
    await page.waitForFunction(() => document.querySelector('dd[data-key="Heading"]')?.textContent?.startsWith('0°'));
    // An Undo bar follows; tapping it takes the alignment back.
    await page.getByRole('button', { name: 'North is set. Tap to undo.' }).click();
    await page.waitForFunction(() => document.querySelector('dd[data-key="Heading"]')?.textContent?.startsWith('350°'));
    assert.equal(await page.locator('.gk-bar').filter({ hasText: 'North is set' }).count(), 0, 'the Undo bar goes away');
    await page.getByRole('button', { name: 'Calibrate screen' }).click();
    await page.getByRole('button', { name: 'This is north' }).click();
    await page.waitForFunction(() => document.querySelector('dd[data-key="Heading"]')?.textContent?.startsWith('0°'));
    await page.getByRole('button', { name: 'Reset north alignment' }).click();
    await page.waitForFunction(() => document.querySelector('dd[data-key="Heading"]')?.textContent?.startsWith('320°'));
    await page.context().close();
  });

  await check('target test: arrival needs several fixes', async () => {
    const page = await open('mode=map&sim=1&north=magnetic');
    await page.evaluate(() => localStorage.removeItem('geo-kit-demo-target'));
    await page.getByRole('button', { name: 'Allow and start' }).click();
    // The "requesting" card waits 300 ms before it shows (B-010), so wait for the first fix.
    await page.waitForFunction(() => window.geoKit.getState().location?.fix);
    await page.locator('.gk-overlay').waitFor({ state: 'detached' });
    await page.getByRole('button', { name: 'Target 40 m ahead' }).click();
    await page.waitForFunction(() => /^4\d m/.test(document.querySelector('dd[data-key="Target"]')?.textContent ?? ''));
    assert.equal(await value(page, 'At target'), 'no');
    await slider(page, 'north', 38);
    await page.waitForFunction(() => document.querySelector('dd[data-key="At target"]')?.textContent === 'yes', null, { timeout: 8000 });
    await page.context().close();
  });

  await check('true north: compass heading corrected with the World Magnetic Model', async () => {
    const page = await open('mode=map&sim=1');
    await page.getByRole('button', { name: 'Allow and start' }).click();
    await page.locator('.gk-overlay').waitFor({ state: 'detached' });
    // Uppsala: magnetic north is about 7.7° east of true north (WMM2025, late 2026).
    await page.waitForFunction(() => document.querySelector('dd[data-key="Heading"]')?.textContent?.startsWith('8°'));
    assert.match(await value(page, 'North'), /^true \(declination \+7\.\d°\)$/);
    await slider(page, 'alpha', 40);
    await page.waitForFunction(() => document.querySelector('dd[data-key="Heading"]')?.textContent?.startsWith('328°'));
    await page.waitForTimeout(1000); // let the smoothing settle, as a player holding still would
    await page.getByRole('button', { name: 'Calibrate screen' }).click();
    await page.getByRole('button', { name: 'This is north' }).click();
    await page.waitForTimeout(600);
    const aligned = parseFloat(await value(page, 'Heading'));
    assert.ok(aligned <= 1 || aligned >= 359, `after aligning to true north the heading was ${aligned}°`);
    await page.context().close();
  });

  await check('accuracy cone: estimated on Android, wider when the compass wavers (F-022)', async () => {
    const page = await open('mode=map&sim=1');
    await page.getByRole('button', { name: 'Allow and start' }).click();
    await page.waitForFunction(() => document.querySelector('dd[data-key="Heading accuracy"]')?.textContent === '±10° (estimated)');
    assert.equal(await page.locator('#cone').getAttribute('data-half'), '10');
    await slider(page, 'noise', 30);
    await page.waitForFunction(() => parseInt(document.querySelector('#cone')?.dataset.half ?? '0', 10) >= 18, null, { timeout: 8000 });
    await page.locator('.live').screenshot({ path: join(shots, 'accuracy-cone.png') });
    await slider(page, 'noise', 0);
    await page.waitForFunction(() => document.querySelector('#cone')?.dataset.half === '10', null, { timeout: 20000 });
    await page.context().close();
  });

  await check('sky target: guidance left/right and up/down, on target within 5° for 1 s (F-024)', async () => {
    const page = await open('mode=aim-pitch&sim=1&north=magnetic');
    await page.evaluate(() => localStorage.removeItem('geo-kit-demo-sky-target'));
    await page.getByRole('button', { name: 'Allow and start' }).click();
    await slider(page, 'beta', 120);
    await page.waitForFunction(() => document.querySelector('dd[data-key="Up/down"]')?.textContent === '30°');
    assert.ok(await page.locator('#sky-guide').isHidden(), 'no guidance without a target');
    await page.getByRole('button', { name: 'Target where I point' }).click();
    assert.equal(await value(page, 'Sky target'), '0°, 30° up');
    await page.waitForFunction(() => document.querySelector('dd[data-key="On target"]')?.textContent === 'yes', null, { timeout: 5000 });
    assert.equal(await page.locator('#sky-hint').textContent(), 'On target');
    await page.locator('#sky-panel').screenshot({ path: join(shots, 'sky-on-target.png') });
    // Look away: 40° to the left and 20° lower. The target is then up and to the right.
    await slider(page, 'alpha', 40);
    await slider(page, 'beta', 100);
    await page.waitForFunction(() => document.querySelector('#sky-hint')?.textContent === 'Turn right 40°, tilt up 20°');
    assert.equal(await value(page, 'On target'), 'no');
    assert.match(await page.locator('#sky-detail').textContent(), /^4\d(\.\d)?° off · on target: no$/);
    const arrow = Number(await page.locator('#sky-arrow').getAttribute('data-angle'));
    assert.ok(arrow > 45 && arrow < 80, `the arrow points up and to the right: ${arrow}°`);
    await page.locator('#sky-panel').scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(shots, 'sky-guidance.png') });
    // The other side, across north: the target is to the left and lower.
    await slider(page, 'alpha', 350);
    await slider(page, 'beta', 135);
    await page.waitForFunction(() => document.querySelector('#sky-hint')?.textContent === 'Turn left 10°, tilt down 15°');
    // Back again: on target only after it has been held.
    await slider(page, 'alpha', 2);
    await slider(page, 'beta', 121);
    await page.waitForFunction(() => document.querySelector('#sky-detail')?.textContent?.endsWith('on target: no') && parseFloat(document.querySelector('#sky-detail').textContent) < 5);
    await page.waitForFunction(() => document.querySelector('dd[data-key="On target"]')?.textContent === 'yes', null, { timeout: 5000 });
    // The target survives a reload (it is a direction, not a position), also with adaptive smoothing.
    await page.goto(base + '?mode=aim-pitch&sim=1&north=magnetic&smooth=adaptive');
    assert.equal(await page.evaluate(() => window.geoKit.exportReport().options.smoothing), 'adaptive');
    assert.equal(await page.locator('#setup select[name=smooth]').inputValue(), 'adaptive');
    await page.getByRole('button', { name: 'Allow and start' }).click();
    await slider(page, 'beta', 120);
    await page.waitForFunction(() => document.querySelector('dd[data-key="On target"]')?.textContent === 'yes', null, { timeout: 8000 });
    // A typed target: compass direction and height.
    await page.locator('#sky-form input[name=heading]').fill('90');
    await page.locator('#sky-form input[name=pitch]').fill('-10');
    await page.getByRole('button', { name: 'Set target' }).click();
    assert.equal(await value(page, 'Sky target'), '90°, 10° down');
    await page.waitForFunction(() => document.querySelector('#sky-hint')?.textContent === 'Turn right 90°, tilt down 40°');
    await slider(page, 'alpha', 270);
    await slider(page, 'beta', 80);
    await page.waitForFunction(() => document.querySelector('dd[data-key="On target"]')?.textContent === 'yes', null, { timeout: 8000 });
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    assert.ok(await page.locator('#sky-guide').isHidden());
    assert.equal(await page.evaluate(() => localStorage.getItem('geo-kit-demo-sky-target')), null);
    await page.context().close();

    // Without up/down the target is a compass direction only.
    const flat = await open('mode=map&sim=1&north=magnetic');
    await flat.evaluate(() => localStorage.removeItem('geo-kit-demo-sky-target'));
    await flat.getByRole('button', { name: 'Allow and start' }).click();
    await flat.waitForFunction(() => document.querySelector('dd[data-key="Heading"]')?.textContent?.startsWith('0°'));
    assert.ok(await flat.locator('#sky-form input[name=pitch]').isDisabled());
    await flat.getByRole('button', { name: 'Target where I point' }).click();
    assert.equal(await value(flat, 'Sky target'), '0°');
    await slider(flat, 'alpha', 340);
    await flat.waitForFunction(() => document.querySelector('#sky-hint')?.textContent === 'Turn left 20°');
    await flat.context().close();
  });

  await check('calibration suspicion: measured and recorded, nothing shown to the player (F-023)', async () => {
    const page = await open('mode=map&sim=1&north=magnetic');
    await page.getByRole('button', { name: 'Allow and start' }).click();
    await page.locator('.gk-overlay').waitFor({ state: 'detached' });
    await page.waitForFunction(() => document.querySelector('dd[data-key="Heading"]')?.textContent?.startsWith('0°'));
    // Still for a full window, then the compass swings 30° while the gyro stream stays put.
    await page.waitForTimeout(5500);
    assert.equal(await page.locator('dd[data-key="Calibration suspect"]').count(), 0);
    await slider(page, 'disturb', 30);
    await page.waitForFunction(() => document.querySelector('dd[data-key="Calibration suspect"]')?.textContent?.startsWith('offset-drift'), null, { timeout: 10000 });
    const state = await page.evaluate(() => window.geoKit.getState());
    assert.equal(state.compass.needsCalibration, false, 'phase 1: the calibration flag is untouched');
    assert.equal(await page.locator('.gk-bar').count(), 0, 'no status bar');
    assert.equal(await page.locator('.gk-overlay').count(), 0, 'no screen');
    await page.locator('.readout').screenshot({ path: join(shots, 'calibration-suspect.png') });
    const report = await page.evaluate(() => window.geoKit.exportReport());
    assert.equal(report.diagnostics.calibrationSuspect.reason, 'offset-drift');
    assert.ok(report.transitions.some(t => t.what === 'calibrationSuspect' && t.to === 'offset-drift'), 'in the transitions');
    assert.ok(report.windows.some(w => w.reason === 'calibration-suspect:offset-drift'), 'a frozen window');
    assert.ok(report.trace.columns.includes('calSuspect'));
    assert.ok(!JSON.stringify(report).includes('59.85') && !JSON.stringify(report).includes('17.63'), 'no coordinates in the report');
    // A lasting step stays suspected while the phone is still; once the phone has been turned
    // and held still again, the streams agree from there and it ends.
    await page.waitForTimeout(1500);
    assert.equal(await page.evaluate(() => window.geoKit.getDiagnostics().calibrationSuspect?.reason), 'offset-drift');
    await slider(page, 'alpha', 60);
    await page.waitForFunction(() => window.geoKit.getDiagnostics().calibrationSuspect === null, null, { timeout: 20000 });
    await page.waitForFunction(() => window.geoKit.exportReport().transitions.some(t => t.what === 'calibrationSuspect' && t.to === null));
    // A compass that wavers widely while the phone is still: the weaker signal.
    await slider(page, 'noise', 40);
    await page.waitForFunction(() => window.geoKit.getDiagnostics().calibrationSuspect?.reason === 'wide-accuracy', null, { timeout: 20000 });
    assert.equal(await page.evaluate(() => window.geoKit.getState().compass.needsCalibration), false);
    assert.equal(await page.locator('.gk-bar').count(), 0);
    await page.context().close();

    // With diagnostics off it is not measured at all.
    const off = await open('mode=map&sim=1&north=magnetic');
    await off.getByRole('button', { name: 'Allow and start' }).click();
    const result = await off.evaluate(async () => {
      const { GeoKit } = await import('../dist/index.js');
      const kit = new GeoKit({ heading: 'map', location: false, diagnostics: false });
      kit.start();
      window.geoKitSim.disturb = 0;
      await new Promise(resolve => setTimeout(resolve, 5500));
      window.geoKitSim.disturb = 30;
      await new Promise(resolve => setTimeout(resolve, 3000));
      const out = { heading: kit.getState().direction.heading, suspect: kit.getDiagnostics().calibrationSuspect, main: window.geoKit.getDiagnostics().calibrationSuspect?.reason ?? null };
      kit.destroy();
      return out;
    });
    assert.equal(result.suspect, null);
    assert.equal(result.main, 'offset-drift', 'the page\'s own kit, with diagnostics, did measure it');
    assert.ok(Math.abs(result.heading - 330) < 2, `the heading still follows the compass: ${result.heading}`);
    await off.context().close();
  });

  await check('known direction and coming back to the page (F-025, D-018)', async () => {
    const page = await open('mode=aim&sim=1');
    await page.getByRole('button', { name: 'Allow and start' }).click();
    await slider(page, 'beta', 90);
    await page.waitForFunction(() => window.geoKit.getState().compass?.status === 'ok' && window.geoKit.getState().direction.north === 'true');
    await page.getByRole('button', { name: 'Measure', exact: true }).click();
    assert.match(await page.locator('#known-status').textContent(), /Choose a saved object/);
    // Stand at the object and save it, then walk 200 m south of it and aim north at it.
    await page.getByRole('button', { name: 'Save object here' }).click();
    assert.match(await page.locator('#known-choice').inputValue(), /object-0/);
    await slider(page, 'north', -200);
    await page.waitForFunction(() => window.geoKit.getState().location?.fix?.lat < 59.857);
    // True north is about 7.7° east of magnetic here: turn the phone so the true heading is 0.
    const decl = await page.evaluate(() => window.geoKit.getState().direction.declination);
    await slider(page, 'alpha', Math.round(decl));
    await page.waitForFunction(() => { const h = window.geoKit.getState().direction.heading; return Math.min(h, 360 - h) < 0.6; });
    await page.getByRole('button', { name: 'Measure', exact: true }).click();
    await page.waitForFunction(() => /Measured #1/.test(document.querySelector('#known-status').textContent), null, { timeout: 5000 });
    assert.match(await page.locator('#known-list li').first().textContent(), /#1 200 m away: known 0°, compass (359\.\d|0(\.\d)?)° \([+-]0(\.\d)?°\), waver ±/);
    // The compass now points 10° west of the object.
    await slider(page, 'alpha', Math.round(decl) + 10);
    await page.waitForFunction(() => { const h = window.geoKit.getState().direction.heading; return Math.abs(h - 350) < 0.6; });
    await page.getByRole('button', { name: 'Measure', exact: true }).click();
    await page.waitForFunction(() => document.querySelectorAll('#known-list li').length === 2, null, { timeout: 5000 });
    assert.match(await page.locator('#known-list li').nth(1).textContent(), /\(-(9|10)(\.\d)?°\)/);
    assert.match(await page.locator('#known-summary').textContent(), /Average error -5(\.\d)?°/);
    assert.ok(!(await page.locator('#known-list').textContent()).includes('59.85'), 'no positions on the page list');
    await page.locator('#known-list').screenshot({ path: join(shots, 'known-direction.png') });
    // The measurements survive a reload.
    await page.reload();
    await page.locator('#known-list li').nth(1).waitFor();
    // The page is hidden for a while (phone locked), then shown again.
    await page.getByRole('button', { name: 'Allow and start' }).click().catch(() => {});
    await slider(page, 'beta', 90);
    await page.waitForFunction(() => window.geoKit.getState().compass?.status === 'ok' && window.geoKit.getState().location?.status === 'ok');
    await page.evaluate(() => {
      window.__hidden = true;
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.__hidden });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(1500);
    await page.evaluate(() => { window.__hidden = false; document.dispatchEvent(new Event('visibilitychange')); });
    await page.waitForFunction(() => /hidden 1\.\d s: compass after [\d.]+ s, GPS after [\d.]+ s/.test(document.querySelector('dd[data-key="Back after hiding"]')?.textContent ?? ''), null, { timeout: 8000 });
    await page.context().close();
  });

  await check('location already allowed: no "Getting your location" card flashes at start (B-010)', async () => {
    const context = await browser.newContext(phone);
    await context.grantPermissions(['geolocation', 'accelerometer', 'gyroscope', 'magnetometer']);
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(`b-010: ${e.message}`));
    await page.addInitScript(() => {
      window.__titles = [];
      new MutationObserver(() => { for (const h of document.querySelectorAll('.gk-title')) window.__titles.push(h.textContent); })
        .observe(document, { childList: true, subtree: true });
    });
    await page.goto(base + '?mode=map&sim=1');
    await page.waitForFunction(() => window.geoKit?.getState().location?.status === 'ok', null, { timeout: 10000 });
    const titles = await page.evaluate(() => window.__titles);
    // While the browser may still ask, nothing counts as playable during the 300 ms delay.
    const early = await browser.newContext(phone);
    const ask = await early.newPage();
    await ask.goto(base + '?mode=none&sim=1');
    const ready = await ask.evaluate(async () => {
      const { GeoKit, mountGeoKitUI } = await import('../dist/index.js');
      window.geoKitSim.denyGps = false;
      const kit = new GeoKit({ heading: false, autoStart: false });
      let readyCalls = 0;
      const box = document.createElement('div'); document.body.append(box);
      mountGeoKitUI(kit, { container: box, onReady: () => { readyCalls++; } });
      box.querySelector('[data-gk-action="start"]').click();
      await new Promise(resolve => setTimeout(resolve, 100));
      return { readyCalls, intro: !!box.querySelector('.gk-overlay') };
    });
    assert.deepEqual(ready, { readyCalls: 0, intro: true }, 'onReady waits, and the screen stays');
    await early.close();
    assert.ok(!titles.some(t => /Getting your location|Answer the question/.test(t)), `titles seen: ${[...new Set(titles)].join(' | ')}`);
    await context.close();
  });

  await check('map controls on Leaflet: double tap, one-handed zoom, buttons, delayed single tap (F-035, F-036)', async () => {
    const context = await browser.newContext(phone);
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(`map: ${e.message}`));
    await page.goto(base + 'map.html?lib=leaflet&lang=sv');
    await page.waitForFunction(() => window.geoKitMap?.map, null, { timeout: 20000 });
    const zoom = () => page.evaluate(() => window.geoKitMap.map.getZoom());
    const taps = () => page.evaluate(() => document.querySelector('dd[data-key="Taps on the map"]').textContent);
    assert.equal(await zoom(), 13);
    assert.equal(await page.locator('.leaflet-control-zoom').count(), 0, "Leaflet's own buttons are hidden");
    assert.equal(await page.getByRole('button', { name: 'Zooma in' }).count(), 1);
    const box = await page.locator('#map').boundingBox();
    const cx = box.x + box.width / 2, cy = box.y + box.height / 3;
    const cdp = await context.newCDPSession(page);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    // Double tap: one step in, and no tap reported.
    await touch('touchStart', cx, cy); await touch('touchEnd', cx, cy);
    await page.waitForTimeout(80);
    await touch('touchStart', cx, cy); await touch('touchEnd', cx, cy);
    await page.waitForFunction(() => window.geoKitMap.map.getZoom() === 14, null, { timeout: 3000 });
    await page.waitForTimeout(500);
    assert.match(await taps(), /^0 /, 'a double tap is not a tap');
    // Double tap, hold and swipe down 180 px: about one and a half levels in, snapped to a whole level.
    await touch('touchStart', cx, cy); await touch('touchEnd', cx, cy);
    await page.waitForTimeout(80);
    const tilesBefore = await page.evaluate(() => [...document.querySelectorAll('.leaflet-tile')]);
    await page.evaluate(() => { window.__resets = 0; window.geoKitMap.map.on('viewprereset', () => window.__resets++); window.__tiles = new Set(document.querySelectorAll('.leaflet-tile-loaded')); });
    await touch('touchStart', cx, cy);
    for (let dy = 20; dy <= 180; dy += 20) await touch('touchMove', cx, cy + dy);
    const during = await zoom();
    assert.ok(during > 15 && during < 16, `stepless while swiping: ${during}`);
    assert.equal(await page.evaluate(() => window.__resets), 0, 'no view reset while swiping (tiles are kept)');
    assert.ok(await page.evaluate(() => [...window.__tiles].some(t => t.isConnected)), 'the tiles stay on screen while swiping');
    void tilesBefore;
    await touch('touchEnd', cx, cy + 180);
    await page.waitForFunction(() => Number.isInteger(window.geoKitMap.map.getZoom()), null, { timeout: 3000 });
    assert.ok([15, 16].includes(await zoom()), `snapped: ${await zoom()}`);
    // The buttons (after the snap animation has finished).
    await page.waitForTimeout(600);
    const before = await zoom();
    await page.getByRole('button', { name: 'Zooma ut' }).click();
    await page.waitForFunction(z => window.geoKitMap.map.getZoom() === z - 1, before, { timeout: 3000 });
    await page.waitForTimeout(500);
    // A single tap is reported after the double-tap window (the click may have scrolled the page).
    const box2 = await page.locator('#map').boundingBox();
    const tx = box2.x + box2.width / 2, ty = box2.y + box2.height / 3;
    await touch('touchStart', tx, ty); await touch('touchEnd', tx, ty);
    await page.waitForFunction(() => /^1 /.test(document.querySelector('dd[data-key="Taps on the map"]').textContent), null, { timeout: 3000 });
    await page.locator('#map').screenshot({ path: join(shots, 'map-controls.png') });
    // A project's own button inside the map: two quick taps are two clicks, no zoom, no map tap.
    await page.evaluate(() => {
      const b = document.createElement('button'); b.id = 'own'; b.textContent = 'Own';
      Object.assign(b.style, { position: 'absolute', left: '12px', top: '12px', zIndex: 1000, width: '60px', height: '44px' });
      window.__own = 0; b.addEventListener('click', () => window.__own++);
      window.geoKitMap.map.getContainer().append(b);
    });
    await page.waitForTimeout(500);
    const z0 = await zoom(), t0 = await taps();
    const ob = await page.locator('#own').boundingBox();
    const ox = ob.x + 30, oy = ob.y + 22;
    await touch('touchStart', ox, oy); await touch('touchEnd', ox, oy); await page.waitForTimeout(80);
    await touch('touchStart', ox, oy); await touch('touchEnd', ox, oy); await page.waitForTimeout(700);
    assert.equal(await zoom(), z0, 'no zoom on a double tap on the project\'s own button');
    assert.equal(await taps(), t0, 'no map tap under the project\'s own button');
    // The project locked panning: a double tap must not turn it back on.
    await page.evaluate(() => window.geoKitMap.map.dragging.disable());
    await touch('touchStart', tx, ty); await touch('touchEnd', tx, ty); await page.waitForTimeout(80);
    await touch('touchStart', tx, ty); await touch('touchEnd', tx, ty); await page.waitForTimeout(700);
    assert.equal(await page.evaluate(() => window.geoKitMap.map.dragging.enabled()), false, 'panning stays as the project set it');
    await context.close();
  });

  await check('map controls on MapLibre: buttons, double tap, one-handed zoom (F-035, F-036)', async () => {
    const context = await browser.newContext(phone);
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(`maplibre: ${e.message}`));
    await page.goto(base + 'map.html?lib=maplibre');
    await page.waitForFunction(() => window.geoKitMap?.map, null, { timeout: 30000 });
    await page.waitForTimeout(1500);
    const zoom = () => page.evaluate(() => window.geoKitMap.map.getZoom());
    assert.equal(await zoom(), 4);
    assert.equal(await page.evaluate(() => window.geoKitMap.map.doubleClickZoom.isEnabled()), false, "MapLibre's own double-tap zoom is handed over");
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await page.waitForFunction(() => window.geoKitMap.map.getZoom() === 5, null, { timeout: 3000 });
    const box = await page.locator('#map').boundingBox();
    const cx = box.x + box.width / 2, cy = box.y + box.height / 3;
    const cdp = await context.newCDPSession(page);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await touch('touchStart', cx, cy); await touch('touchEnd', cx, cy); await page.waitForTimeout(80);
    await touch('touchStart', cx, cy); await touch('touchEnd', cx, cy);
    await page.waitForFunction(() => window.geoKitMap.map.getZoom() === 6, null, { timeout: 3000 });
    await page.waitForTimeout(400);
    await touch('touchStart', cx, cy); await touch('touchEnd', cx, cy); await page.waitForTimeout(80);
    await touch('touchStart', cx, cy);
    for (let dy = 20; dy <= 180; dy += 20) await touch('touchMove', cx, cy + dy);
    await touch('touchEnd', cx, cy + 180);
    // A vector map keeps the zoom where the finger left it (1.5 levels for 180 px), no snapping.
    await page.waitForTimeout(400);
    const after = await zoom();
    assert.ok(Math.abs(after - 7.5) < 0.1, `one-handed zoom on MapLibre: ${after}`);
    assert.equal(await page.evaluate(() => window.geoKitMap.map.touchZoomRotate._tapDragZoom?.isEnabled?.()), false, "MapLibre's own tap-and-drag zoom is handed over");
    await context.close();
  });

  await check('map remembers its zoom, not its place; "my position" moves without zooming (F-037, F-038)', async () => {
    const context = await browser.newContext(phone);
    await context.addInitScript(() => {
      // A fake GPS about 3 km north-east of the demo's start view.
      const fix = () => ({ coords: { latitude: 59.88, longitude: 17.68, accuracy: 6, speed: 0, heading: null, altitude: null }, timestamp: Date.now() });
      const geo = { getCurrentPosition(ok) { setTimeout(() => ok(fix()), 400); }, watchPosition(ok) { const id = setInterval(() => ok(fix()), 1000); setTimeout(() => ok(fix()), 400); return id; }, clearWatch(id) { clearInterval(id); } };
      Object.defineProperty(navigator, 'geolocation', { configurable: true, get: () => geo });
    });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(`map memory: ${e.message}`));
    await page.goto(base + 'map.html?lib=leaflet&lang=sv');
    await page.waitForFunction(() => window.geoKitMap?.map, null, { timeout: 20000 });
    const view = () => page.evaluate(() => { const m = window.geoKitMap.map, c = m.getCenter(); return { zoom: m.getZoom(), lat: c.lat, lng: c.lng }; });
    assert.equal((await view()).zoom, 13);
    await page.getByRole('button', { name: 'Zooma in' }).click();
    await page.waitForFunction(() => window.geoKitMap.map.getZoom() === 14);
    // No position yet: the button starts the GPS, says it is searching, then moves the map.
    await page.getByRole('button', { name: 'Visa min position' }).click();
    assert.equal(await page.locator('.gk-map-btn--position').getAttribute('aria-busy'), 'true');
    await page.waitForFunction(() => Math.abs(window.geoKitMap.map.getCenter().lat - 59.88) < 0.001, null, { timeout: 8000 });
    const moved = await view();
    assert.equal(moved.zoom, 14, 'the zoom is unchanged');
    assert.equal(await page.locator('.gk-map-btn--position').getAttribute('aria-busy'), null);
    await page.waitForTimeout(600);
    // The next visit starts at the remembered zoom, but at the project's own place.
    await page.reload();
    await page.waitForFunction(() => window.geoKitMap?.map, null, { timeout: 20000 });
    const again = await view();
    assert.equal(again.zoom, 14, 'the zoom is remembered');
    assert.ok(Math.abs(again.lat - 59.8586) < 0.001, 'the place is not remembered by default');
    // With the place turned on, it is remembered too.
    await page.goto(base + 'map.html?lib=leaflet&lang=sv&remember=center');
    await page.waitForFunction(() => window.geoKitMap?.map, null, { timeout: 20000 });
    await page.getByRole('button', { name: 'Visa min position' }).click();
    await page.waitForFunction(() => Math.abs(window.geoKitMap.map.getCenter().lat - 59.88) < 0.001, null, { timeout: 8000 });
    await page.waitForTimeout(600);
    await page.reload();
    await page.waitForFunction(() => window.geoKitMap?.map, null, { timeout: 20000 });
    assert.ok(Math.abs((await view()).lat - 59.88) < 0.001, 'the place is remembered when turned on');
    await context.close();
  });

  await check('map controls: blocked storage, denied location and a GPS resting before start (F-037, F-038, review)', async () => {
    const context = await browser.newContext(phone);
    await context.addInitScript(() => {
      // Storage blocked, as in a sandboxed frame or with all cookies blocked.
      Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('blocked', 'SecurityError'); } });
      const geo = { getCurrentPosition(ok, fail) { setTimeout(() => fail({ code: 1, message: 'denied' }), 200); }, watchPosition(ok, fail) { setTimeout(() => fail({ code: 1, message: 'denied' }), 200); return 1; }, clearWatch() {} };
      Object.defineProperty(navigator, 'geolocation', { configurable: true, get: () => geo });
    });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(`map review: ${e.message}`));
    await page.goto(base + 'map.html?lib=leaflet&lang=sv');
    await page.waitForFunction(() => window.geoKitMap?.controls, null, { timeout: 20000 });
    assert.equal(await page.getByRole('button', { name: 'Zooma in' }).count(), 1, 'works without storage');
    const reasons = await page.evaluate(async () => {
      const { attachMapControls } = await import('../dist/map.js');
      const { GeoKit } = await import('../dist/index.js');
      const { map, controls } = window.geoKitMap;
      controls.destroy();
      const out = [];
      const kit = new GeoKit({ heading: false, autoStart: false });
      const c = attachMapControls(map, { myPosition: kit, lang: 'sv', onPositionUnavailable: r => out.push(r) });
      document.querySelector('.gk-map-btn--position').click();
      await new Promise(r => setTimeout(r, 1500));
      c.destroy();
      // A GPS the project rested before it ever started: the first press wakes it.
      const resting = new GeoKit({ heading: false, autoStart: false });
      resting.standby();
      const d = attachMapControls(map, { myPosition: resting, remember: false });
      document.querySelector('.gk-map-btn--position').click();
      const status = resting.getState().location.status;
      d.destroy();
      return { out, status };
    });
    assert.deepEqual(reasons.out, ['denied'], 'a denied location ends the wait at once');
    assert.notEqual(reasons.status, 'standby', 'the first press wakes a GPS rested before start');
    await context.close();
  });

  await check('report: session trace, stream offset for diagnostics only, no coordinates', async () => {
    const page = await open('mode=aim-pitch&sim=1&north=magnetic');
    await page.getByRole('button', { name: 'Allow and start' }).click();
    await slider(page, 'beta', 90);
    const lastRow = (name, expected) => page.waitForFunction(([column, wanted]) => {
      const { trace } = window.geoKit.exportReport();
      const row = trace.rows.at(-1);
      return trace.rows.length >= 3 && row && row[trace.columns.indexOf(column)] === wanted
        && row[trace.columns.indexOf('compass')] === 'ok';
    }, [name, expected], { timeout: 10000 });
    await lastRow('relOffset', 50);
    assert.match(await value(page, 'Heading'), /^0°/);
    // The relative stream drifts 43° away: recorded, but the heading must not move.
    await slider(page, 'relOffset', 93);
    await lastRow('relOffset', 93);
    assert.match(await value(page, 'Heading'), /^0°/);
    assert.equal(await value(page, 'Stream offset'), '93°');
    const report = await page.evaluate(() => window.geoKit.exportReport());
    assert.equal(report.reportVersion, 3);
    assert.equal(report.diagnostics.offset, 93);
    assert.ok(report.transitions.some(t => t.what === 'compass' && t.to === 'ok'), 'compass start is in the transitions');
    assert.ok(report.transitions.some(t => t.what === 'location' && t.to === 'ok'), 'GPS start is in the transitions');
    assert.ok(report.samples.some(sample => sample.relOffset === 93), 'dense samples carry the offset');
    const headingColumn = report.trace.columns.indexOf('heading');
    assert.ok(report.trace.rows.slice(-2).every(row => row[headingColumn] === 0), 'trace shows the unchanged heading');
    const text = JSON.stringify(report);
    assert.ok(!text.includes('59.85') && !text.includes('17.63'), 'no coordinates in the report');
    await page.context().close();
  });

  await check('Playtest: nothing is loaded or asked without a tester link (F-017)', async () => {
    const page = await open('mode=map&sim=1');
    const asked = [];
    page.on('request', r => { if (r.url().includes('nk-admin') || r.url().includes('/playtest.js') && r.url().includes('vendor')) asked.push(r.url()); });
    await page.reload();
    await page.getByRole('button', { name: 'Allow and start' }).click();
    await page.waitForFunction(() => window.geoKitPlaytest === null);
    assert.deepEqual(asked, [], 'no request to the admin page and no panel code');
    await page.context().close();
  });

  await check('Playtest: panel above the screens, summary and recorded rows without coordinates (F-017, F-019)', async () => {
    const context = await browser.newContext(phone);
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(`playtest: ${e.message}`));
    const sent = { reports: [], batches: [] };
    await context.route('https://nk-admin.trythis.one/**', async route => {
      const url = route.request().url();
      const body = route.request().postData() ?? '';
      const reply = json => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(json) });
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST' } });
      if (url.endsWith('/playtest/v1/check')) return reply({ game: 'geo-kit', label: 'Testare', expires: Date.now() + 3600e3 });
      if (url.endsWith('/playtest/v1/report')) { sent.reports.push(body); return reply({ id: 'r1' }); }
      if (url.endsWith('/playtest/v1/record')) { sent.batches.push(body); return reply({ ok: true }); }
      return reply({});
    });
    await page.goto(base + '?mode=aim&sim=1&lang=sv#nk-tester=pt_test');
    await page.locator('.nkp').first().waitFor();
    // The intro screen shows; the panel must still be on top of it.
    await page.getByRole('heading', { name: 'Innan du börjar' }).waitFor();
    const onTop = await page.evaluate(() => {
      const panel = document.querySelector('.nkp');
      const r = panel.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(20, r.height / 2));
      return panel.contains(hit) || panel.shadowRoot?.contains(hit) || hit === panel || hit?.closest?.('.nkp') !== null;
    });
    assert.ok(onTop, 'the Playtest panel lies above geo-kit\'s screens');
    await page.screenshot({ path: join(shots, 'playtest-intro.png') });
    // On a phone the open panel covers the middle of the page; the tester folds it.
    await page.waitForFunction(() => window.geoKitPlaytest);
    await page.evaluate(() => window.geoKitPlaytest.panel.fold(true));
    await page.getByRole('button', { name: 'Tillåt och starta' }).click();
    await slider(page, 'beta', 90);
    await page.waitForFunction(() => window.geoKit.getState().compass?.status === 'ok' && window.geoKitPlaytest);
    // A fast turn, then still: the page measures how long the heading takes to settle.
    for (const alpha of [0, 40, 80, 120, 160, 120]) { await slider(page, 'alpha', alpha); await page.waitForTimeout(120); }
    await page.waitForTimeout(3500);
    await page.getByRole('button', { name: 'Something looks wrong' }).click();
    await page.waitForTimeout(500);
    // A sky target, held: in the summary as a direction and "on target".
    await page.getByRole('button', { name: 'Target where I point' }).click();
    await page.waitForFunction(() => document.querySelector('dd[data-key="On target"]')?.textContent === 'yes', null, { timeout: 5000 });
    await page.evaluate(async () => {
      const { panel, recorder } = window.geoKitPlaytest;
      panel.open('GK-4');
      panel.run.answers = ['2', '5'];
      await panel.finish('partly');
      await recorder.flush();
    });
    assert.equal(sent.reports.length, 1, 'one report sent');
    const report = JSON.parse(sent.reports[0]).report;
    assert.equal(report.testId, 'GK-4');
    const game = report.context.game;
    assert.equal(game.geoKit.mode, 'aim');
    assert.equal(game.now.compass, 'ok');
    assert.ok(game.measured.headingUpdates > 0 && game.measured.largestStepDeg > 0, 'heading changes measured');
    assert.equal(game.now.accuracySource, 'estimated', 'the cone is in the summary');
    assert.ok(game.knownDirection && Array.isArray(game.knownDirections) && game.resume && Array.isArray(game.resumes), 'F-025 and D-018 parts in the summary');
    assert.ok(game.measured.settledCount >= 1 && game.settles.length >= 1, `settling measured: ${JSON.stringify(game.settles)}`);
    assert.ok(game.changes.some(c => c.includes('compass')), 'state changes listed');
    assert.equal(game.geoKit.smoothing, 'fixed');
    assert.deepEqual([game.now.skyTarget, game.now.onTarget, game.now.targetFound], ['248°', true, 1], 'the sky target is in the summary (F-024)');
    assert.ok(game.now.aimAngle < 5, `degrees off: ${game.now.aimAngle}`);
    assert.equal(game.now.calibrationSuspect, null, 'the calibration suspicion is in the summary (F-023)');
    assert.deepEqual([game.measured.calSuspectCount, game.measured.calSuspectS, game.measured.calSuspectLongestS], [0, 0, 0]);
    assert.ok(game.frozenWindows.some(w => w.includes('marked')), `frozen windows listed: ${JSON.stringify(game.frozenWindows)}`);
    assert.ok(JSON.stringify(game).length < 8000, 'the summary is small');
    const rows = sent.batches.flatMap(b => JSON.parse(b).events).filter(e => e.k === 'row');
    assert.ok(rows.length >= 3, 'the session outline is recorded, about a row a second');
    assert.ok(rows.every(e => JSON.stringify(e).includes('"cs":null') && JSON.stringify(e).includes('"on":')), 'rows carry the calibration suspicion');
    assert.ok(sent.batches.flatMap(b => JSON.parse(b).events).some(e => e.k === 'mark'), 'the marked moment is recorded');
    const everything = sent.reports.join('') + sent.batches.join('');
    assert.ok(!everything.includes('59.85') && !everything.includes('17.63'), 'no coordinates sent');
    await context.close();
  });

  await check('desktop visitors are asked to use a phone', async () => {
    const context = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    const page = await context.newPage();
    await page.goto(base + '?mode=map');
    await page.getByRole('heading', { name: 'Use your phone' }).waitFor();
    await page.getByRole('button', { name: 'Continue anyway' }).click();
    await page.getByRole('heading', { name: 'Before you start' }).waitFor();
    await context.close();
  });

  await check('computers without GPS: warn, block and allow', async () => {
    const desktopPage = async query => {
      const context = await browser.newContext({ viewport: { width: 1200, height: 800 } });
      const page = await context.newPage();
      page.on('pageerror', e => errors.push(`${query}: ${e.message}`));
      await page.goto(base + '?' + query);
      await slider(page, 'accuracy', 900);
      return page;
    };
    const warn = await desktopPage('mode=none&sim=1&nogps=warn');
    await warn.getByRole('button', { name: 'Continue anyway' }).click();
    await warn.getByRole('button', { name: 'Allow and start' }).click();
    await warn.getByRole('heading', { name: 'This device has no GPS' }).waitFor();
    await warn.screenshot({ path: join(shots, 'no-gps-warn.png') });
    await warn.getByRole('button', { name: 'Continue anyway' }).click();
    await warn.getByText('Approximate position (±900 m)').waitFor();
    await warn.context().close();

    const blocked = await desktopPage('mode=none&sim=1&nogps=block');
    await blocked.getByRole('heading', { name: 'Use your phone' }).waitFor();
    assert.equal(await blocked.getByRole('button', { name: 'Continue anyway' }).count(), 0);
    await blocked.context().close();

    const allowed = await desktopPage('mode=map&sim=1&nogps=allow');
    await allowed.getByRole('button', { name: 'Allow and start' }).click();
    await allowed.getByText('Approximate position (±900 m)').waitFor();
    await allowed.context().close();
  });

  assert.deepEqual(errors, [], 'no console errors');
  console.log(`\n${passed} browser checks passed`);
} finally {
  await browser.close();
  server.close();
}
