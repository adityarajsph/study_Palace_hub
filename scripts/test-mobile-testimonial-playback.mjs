// Read-only real YouTube playback regression for the homepage Testimonials carousel. No mocks, fixtures, or DB writes.
//   npm run test:mobile-testimonial-playback        (isolated test server, CMS_TEST_URL / localhost:3200)
//   ... --owner-read-only                            explicitly selects the owner-authorized localhost:3000 diagnostic
//   ... --profiles=mobile,hybrid,desktop             subset of input profiles (default: all three)
//
// Regression for the first-tap failure: Chromium discards input to a cross-origin frame that uses
// IntersectionObserver v2 (the YouTube player) for 500 ms after the frame moves, so a single tap right after a
// slide change was lost. Every trial navigates (Next / Previous / swipe), then taps ONCE at the player's centre
// (raw screen coordinates, like a user; never Playwright's element-targeted tap, which would wait for the page)
// 0-500 ms after the new slide became active. It passes only if that slide reaches PLAYING and its time advances.
// Also checked: one playing player, outgoing pause, iframe identity per slide, position kept when revisiting,
// no detached-player/duplicate-key console warnings, and native pause/resume/seek once the tap bridge is gone.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { testServerUrl } from './lib/test-safety.mjs';

const base = process.argv.includes('--owner-read-only') ? 'http://localhost:3000' : testServerUrl();
const only = process.argv.find(a => a.startsWith('--profiles='))?.slice(11).split(',');
const DELAYS = [0, 100, 150, 250, 300, 400, 500];
const REGION = '[aria-label="Student testimonials"]';
// Hybrid touch laptop: touch screen present, primary pointer is a mouse. Chromium's touch emulation always reports
// a coarse primary pointer, so primary-pointer queries are answered as fine (the carousel keeps its animation).
function primaryFinePointer() {
  const orig = window.matchMedia.bind(window);
  const swap = { '(pointer: coarse)': '(pointer: fine)', '(pointer: fine)': '(pointer: coarse)', '(hover: none)': '(hover: hover)', '(hover: hover)': '(hover: none)' };
  window.matchMedia = (q) => {
    if (q === '(prefers-reduced-motion: reduce), (pointer: coarse)') return orig('(prefers-reduced-motion: reduce)');
    if (!swap[q]) return orig(q);
    const real = orig(swap[q]);
    return { matches: !real.matches, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false };
  };
}
const PROFILES = {
  mobile: { context: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, input: 'touch', navs: ['next', 'previous', 'swipe'] },
  hybrid: { context: { viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: false }, init: primaryFinePointer, input: 'touch', navs: ['next', 'previous', 'swipe'] },
  desktop: { context: { viewport: { width: 1440, height: 900 } }, input: 'mouse', navs: ['next', 'previous'] },
};

const report = { base, delays: DELAYS, profiles: {}, failures: [] };
const browser = await chromium.launch({ headless: true });
try {
  for (const [name, profile] of Object.entries(PROFILES)) {
    if (only && !only.includes(name)) continue;
    const out = report.profiles[name] = { trials: [], checks: [], consoleWarnings: [] };
    const context = await browser.newContext(profile.context);
    if (profile.init) await context.addInitScript(profile.init);
    const page = await context.newPage();
    page.on('console', m => { if (/not attached to the DOM|same key|Encountered two children/i.test(m.text())) out.consoleWarnings.push(m.text().slice(0, 200)); });
    page.on('pageerror', e => out.consoleWarnings.push(`pageerror: ${e.message.slice(0, 200)}`));
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    assert.equal(new URL(page.url()).origin, new URL(base).origin);
    const region = page.locator(REGION);
    await region.scrollIntoViewIfNeeded();
    const total = await region.getByRole('group', { name: 'Choose slide', exact: true }).getByRole('button').count();
    assert.ok(total > 1, 'Requires published testimonials with at least two slides');
    // Every real slide's player must be ready before measuring input timing.
    await page.waitForFunction(sel => { const frames = [...document.querySelectorAll(`${sel} [aria-roledescription="slide"] iframe`)]; return frames.length > 0 && frames.every(f => window.sphVideoPlayback?.players.get(f)); }, REGION, { timeout: 60000 });

    const active = () => page.evaluate(sel => {
      const slide = document.querySelector(`${sel} [data-active="true"]`);
      const label = slide.getAttribute('aria-label');
      return { label, index: Number(label.match(/slide (\d+) of/)[1]) - 1 };
    }, REGION);
    const playerState = (handle) => handle.evaluate(f => { const p = window.sphVideoPlayback.players.get(f); return { state: p.getPlayerState(), time: p.getCurrentTime(), connected: f.isConnected }; });
    const tapPoint = async (x, y) => profile.input === 'touch' ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
    const tapPlayerCentre = async () => {
      const box = await region.locator('[data-active="true"] iframe').boundingBox();
      await tapPoint(box.x + box.width / 2, box.y + box.height / 2);
    };
    const cdp = profile.input === 'touch' ? await context.newCDPSession(page) : null;
    const navigate = async (nav) => {
      if (nav === 'swipe') {
        const box = await region.locator('[data-active="true"]').boundingBox();
        const y = Math.round(box.y + box.height - 24), from = Math.round(box.x + box.width * 0.8), to = Math.round(box.x + box.width * 0.2);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from, y }] });
        for (let i = 1; i <= 4; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from + (to - from) * i / 4, y }] });
        // The finger rests before lifting. A synthetic flick (lift while moving) starts an emulated fling that
        // headless Chromium never ends, after which no later tap anywhere produces a click - not even on the
        // site's own Next button 3 s later (work/first-tap-lab/debug-swipe3.mjs). That is a harness limitation.
        await page.waitForTimeout(150);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        return;
      }
      const button = region.getByRole('button', { name: nav === 'next' ? 'Next' : 'Previous', exact: true });
      if (profile.input === 'touch') await button.tap(); else await button.click();
    };

    const frames = new Map(); // slide index -> iframe handle (identity must never change)
    const lastTime = new Map();
    const frameFor = async (index) => {
      const handle = await region.locator('[data-active="true"] iframe').elementHandle();
      if (!frames.has(index)) frames.set(index, handle);
      else assert.equal(await handle.evaluate((a, b) => a === b, frames.get(index)), true, `slide ${index + 1}: iframe identity changed`);
      return frames.get(index);
    };

    // Trial 0: scroll the section into view and tap slide 1 straight away (page scrolling also moves the frame).
    const first = await active();
    const firstFrame = await frameFor(first.index);
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(500);
    const scrolledAt = Date.now();
    // Tap as soon as the scrolled position has been rendered (the earliest moment a user can see the player).
    await page.evaluate(sel => new Promise(done => { document.querySelector(sel).scrollIntoView({ block: 'center' }); requestAnimationFrame(() => requestAnimationFrame(done)); }), REGION);
    const scrollTap = Date.now();
    await tapPlayerCentre();
    const firstStarted = await page.waitForFunction(f => window.sphVideoPlayback.players.get(f)?.getPlayerState() === 1, firstFrame, { timeout: 8000 }).then(() => true, () => false);
    const f1 = await playerState(firstFrame); await page.waitForTimeout(1500); const f2 = await playerState(firstFrame);
    const scrollTrial = { nav: 'scroll-into-view', delay: 0, slide: first.index + 1, msActiveToTap: scrollTap - scrolledAt, started: firstStarted, advanced: +(f2.time - f1.time).toFixed(2) };
    scrollTrial.pass = firstStarted && f2.state === 1 && scrollTrial.advanced > 0.8;
    out.trials.push(scrollTrial);
    console.log(`${scrollTrial.pass ? 'PASS' : 'FAIL'} ${name.padEnd(7)} scroll   +  0ms slide ${scrollTrial.slide}: started=${firstStarted} advanced=${scrollTrial.advanced}s`);
    if (!scrollTrial.pass) {
      report.failures.push(`${name} scroll-into-view tap: ${JSON.stringify(scrollTrial)}`);
      // Recover (a second tap) so the navigation trials still measure their own first taps.
      await page.waitForTimeout(800); await tapPlayerCentre();
      await page.waitForFunction(f => window.sphVideoPlayback.players.get(f)?.getPlayerState() === 1, firstFrame, { timeout: 20000 });
    }

    for (const nav of profile.navs) for (const delay of DELAYS) {
      const before = await active();
      const outgoing = frames.get(before.index) ?? await frameFor(before.index);
      const navStart = Date.now();
      await navigate(nav);
      await page.waitForFunction(([sel, label]) => document.querySelector(`${sel} [data-active="true"]`)?.getAttribute('aria-label') !== label, [REGION, before.label], { timeout: 5000, polling: 'raf' });
      const activeAt = Date.now();
      if (delay) await page.waitForTimeout(Math.max(0, delay - (Date.now() - activeAt)));
      const target = await active();
      const frame = await frameFor(target.index);
      const resumeFrom = lastTime.get(target.index) ?? 0;
      const tapAt = Date.now();
      await tapPlayerCentre();
      const started = await page.waitForFunction(f => window.sphVideoPlayback.players.get(f)?.getPlayerState() === 1, frame, { timeout: 8000 }).then(() => true, () => false);
      const s1 = await playerState(frame);
      await page.waitForTimeout(1500);
      const s2 = await playerState(frame);
      const playingCount = await page.evaluate(() => [...document.querySelectorAll('iframe')].filter(f => window.sphVideoPlayback?.players.get(f)?.getPlayerState() === 1).length);
      const out2 = await playerState(outgoing);
      const trial = {
        nav, delay, slide: target.index + 1, fromSlide: before.index + 1,
        msNavToActive: activeAt - navStart, msActiveToTap: tapAt - activeAt,
        started, stateAfter: s2.state, advanced: +(s2.time - s1.time).toFixed(2), resumeFrom: +resumeFrom.toFixed(2), timeAtStart: +s1.time.toFixed(2),
        playingCount, outgoingState: out2.state, outgoingConnected: out2.connected,
      };
      trial.pass = started && s2.state === 1 && trial.advanced > 0.8 && playingCount === 1 && out2.connected
        && (before.index === target.index || out2.state !== 1) && s1.time + 0.6 >= resumeFrom;
      lastTime.set(target.index, s2.time);
      out.trials.push(trial);
      if (!trial.pass) report.failures.push(`${name} ${nav} +${delay}ms slide ${trial.slide}: ${JSON.stringify(trial)}`);
      console.log(`${trial.pass ? 'PASS' : 'FAIL'} ${name.padEnd(7)} ${nav.padEnd(8)} +${String(delay).padStart(3)}ms (tap ${trial.msActiveToTap} ms after active) slide ${trial.slide}: started=${started} advanced=${trial.advanced}s playing=${playingCount} outgoing=${out2.state}`);
    }
    const covered = new Set(out.trials.map(t => t.slide));
    out.checks.push({ name: 'all slides started by a single early tap', pass: covered.size === total && out.trials.filter(t => t.pass).length === out.trials.length, detail: [...covered].sort() });

    // Native controls once the bridge window has passed: YouTube receives the taps itself.
    await page.waitForTimeout(1200);
    const frame = await frameFor((await active()).index);
    if ((await playerState(frame)).state !== 1) { // precondition only (a failed trial above is already reported)
      await tapPlayerCentre();
      await page.waitForFunction(f => window.sphVideoPlayback.players.get(f).getPlayerState() === 1, frame, { timeout: 20000 });
      await page.waitForTimeout(1200);
    }
    const bridgeHidden = await region.locator('[data-active="true"]').evaluate(slide => slide.querySelector('[data-tap-bridge]')?.hidden ?? true);
    await tapPlayerCentre(); // native: pause
    const paused = await page.waitForFunction(f => window.sphVideoPlayback.players.get(f).getPlayerState() === 2, frame, { timeout: 6000 }).then(() => true, () => false);
    const pausedAt = (await playerState(frame)).time;
    await page.waitForTimeout(1000);
    const heldAt = (await playerState(frame)).time;
    await tapPlayerCentre(); // native: resume
    const resumed = await page.waitForFunction(f => window.sphVideoPlayback.players.get(f).getPlayerState() === 1, frame, { timeout: 6000 }).then(() => true, () => false);
    await page.waitForTimeout(1500);
    const resumedAt = (await playerState(frame)).time;
    out.checks.push({ name: 'native pause/resume after the bridge window (position held while paused)', pass: bridgeHidden && paused && resumed && Math.abs(heldAt - pausedAt) < 0.3 && resumedAt > pausedAt + 0.5, detail: { bridgeHidden, paused, pausedAt, heldAt, resumed, resumedAt } });
    // Native seek: YouTube's own progress bar (controls are shown after a tap / hover on the playing video).
    const yt = region.locator('[data-active="true"] iframe').contentFrame();
    const box = await region.locator('[data-active="true"] iframe').boundingBox();
    if (profile.input === 'touch') await tapPoint(box.x + box.width * 0.85, box.y + box.height * 0.3); else await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const bar = await yt.getByRole('slider', { name: 'Seek slider' }).boundingBox({ timeout: 3000 }).catch(() => null); // current YouTube embed UI
    let seek = { bar: !!bar };
    if (bar) {
      const duration = await frame.evaluate(f => window.sphVideoPlayback.players.get(f).getDuration());
      await tapPoint(bar.x + bar.width * 0.5, bar.y + bar.height / 2);
      await page.waitForTimeout(1500);
      const after = await playerState(frame);
      seek = { bar: true, duration, after: after.time, target: duration * 0.5 };
      seek.pass = Math.abs(after.time - duration * 0.5) < Math.max(8, duration * 0.08);
    }
    out.checks.push({ name: 'native seek via YouTube progress bar', pass: !!seek.pass, detail: seek });
    out.checks.push({ name: 'no detached-player / duplicate-key warnings or page errors', pass: out.consoleWarnings.length === 0, detail: out.consoleWarnings });
    for (const check of out.checks) {
      console.log(`${check.pass ? 'PASS' : 'FAIL'} ${name}: ${check.name} ${JSON.stringify(check.detail)}`);
      if (!check.pass) report.failures.push(`${name}: ${check.name}`);
    }
    await context.close();
  }
  const trials = Object.values(report.profiles).flatMap(p => p.trials);
  console.log(`\n${trials.filter(t => t.pass).length}/${trials.length} early-tap trials passed; ${report.failures.length} failure(s)`);
  assert.deepEqual(report.failures, []);
} catch (error) { report.error = error.message; console.error(error.message); process.exitCode = 1; }
finally {
  await mkdir('work/mobile-playback-investigation', { recursive: true });
  await writeFile('work/mobile-playback-investigation/permanent-regression.json', JSON.stringify(report, null, 2));
  await browser.close();
}
