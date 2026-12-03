import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const viewports = [
  { name: 'phone-360x800', width: 360, height: 800, isMobile: true, hasTouch: true },
  { name: 'desktop-1920x1080', width: 1920, height: 1080, isMobile: false, hasTouch: false },
];
const tabNames = ['Qiya tekislik', 'Havo relsi', 'Otish', 'Erkin tushish', 'Aylanish'];
const diagnostics = [];
const failures = [];

fs.mkdirSync('artifacts', { recursive: true });

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});

try {
  for (const viewport of viewports) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: 1,
      isMobile: viewport.isMobile,
      hasTouch: viewport.hasTouch,
    });
    const page = await context.newPage();
    if (viewport.isMobile) {
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'deviceMemory', { configurable:true, get:()=>2 });
        Object.defineProperty(navigator, 'hardwareConcurrency', { configurable:true, get:()=>2 });
      });
    }
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));

    await page.goto('http://127.0.0.1:3000', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.locator('.launch-3d').waitFor({ state: 'visible', timeout: 30000 });
    await page.locator('.launch-3d').click();
    await page.waitForTimeout(1800);
    const monitorVisibleFromCorridor = await page.locator('.monitor-tabs').isVisible().catch(() => false);
    if (monitorVisibleFromCorridor) failures.push(`${viewport.name}: monitor HTML is visible from the corridor before entering the lab`);
    await page.locator('#topic-search').fill('Mexanik harakat');
    await page.locator('.immersive-results .result').click();

    await page.locator('.monitor-tabs').waitFor({ state: 'visible', timeout: 60000 });
    const foundTabs = await page.locator('.monitor-tabs button').allTextContents();
    for (const name of tabNames) {
      if (!foundTabs.some(text => text.includes(name))) failures.push(`${viewport.name}: missing tab ${name}`);
    }

    const topicSearchVisible = await page.locator('.immersive-controls').isVisible().catch(() => false);
    if (topicSearchVisible) failures.push(`${viewport.name}: topic picker remains visible after room entry`);

    if (await page.locator('.lesson-toggle,.lesson-panel,.teacher-caption').count()) failures.push(`${viewport.name}: separate AI/teacher overlay is still present`);
    if (!(await page.locator('.move-pad').isVisible().catch(() => false))) failures.push(`${viewport.name}: movement joystick is missing inside the room`);
    if (!(await page.locator('.camera-controls').isVisible().catch(() => false))) failures.push(`${viewport.name}: camera controls are missing inside the room`);
    if (!(await page.locator('.camera-overview').isVisible().catch(() => false))) failures.push(`${viewport.name}: overview reset button is missing`);
    await page.locator('.camera-overview').click();
    await page.locator('.camera-controls button[aria-label="Kattalashtirish"]').click();
    await page.locator('.camera-controls button[aria-label="Kichraytirish"]').click();
    await page.waitForTimeout(500);

    for (const name of tabNames) {
      const tab = page.locator('.monitor-tabs button').filter({ hasText: name });
      await tab.evaluate(element => element.click());
      await page.waitForTimeout(name === tabNames[0] ? 5000 : 1500);
      await page.locator('.monitor-controls').first().waitFor({ state:'visible', timeout:30000 });
      await page.locator('.monitor-analytics').waitFor({ state:'visible', timeout:30000 });
      if (name === tabNames[0]) {
        const before = await page.locator('.monitor-tabs').boundingBox();
        const slider = page.locator('.monitor-controls input[type="range"]').first();
        if (await slider.count()) {
          const bounds = await slider.boundingBox();
          if (bounds) {
            await page.mouse.move(bounds.x + bounds.width * 0.25, bounds.y + bounds.height / 2);
            await page.mouse.down();
            await page.mouse.move(bounds.x + bounds.width * 0.75, bounds.y + bounds.height / 2, { steps:3 });
            await page.mouse.up();
            await page.waitForTimeout(500);
            const after = await page.locator('.monitor-tabs').boundingBox();
            if (before && after && (Math.abs(before.x-after.x)>3 || Math.abs(before.y-after.y)>3)) failures.push(`${viewport.name}: camera moved while dragging a slider`);
          }
        }
      }
      const visibleControlCount = await page.locator('.monitor-controls').evaluateAll(nodes =>
        nodes.filter(node => {
          const style = getComputedStyle(node);
          const rect = node.getBoundingClientRect();
          return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
        }).length
      );
      if (visibleControlCount !== 1) failures.push(`${viewport.name}: ${name} has ${visibleControlCount} visible control panels`);
      if (!(await page.locator('.monitor-analytics').isVisible())) failures.push(`${viewport.name}: analytics missing for ${name}`);
      const startButton = page.locator('.monitor-controls button').filter({ hasText: 'Boshlash' }).first();
      if (!(await startButton.count())) {
        failures.push(`${viewport.name}: ${name} start button missing`);
      } else if (!(await startButton.isEnabled())) {
        failures.push(`${viewport.name}: ${name} controls remained disabled after teacher started the lesson`);
      } else if (viewport.isMobile) {
        await startButton.click({ force:true });
        await page.waitForTimeout(300);
        const pauseButton = page.locator('.monitor-controls button').filter({ hasText: 'Pauza' });
        if (!(await pauseButton.count())) {
          failures.push(`${viewport.name}: ${name} did not enter running state`);
        } else {
          await pauseButton.click({ force:true });
          await page.waitForTimeout(300);
          const resumeButton = page.locator('.monitor-controls button').filter({ hasText: 'Boshlash' }).first();
          if (!(await resumeButton.count())) failures.push(`${viewport.name}: ${name} did not pause`);
          else await resumeButton.click({ force:true });
        }
        await page.waitForTimeout(3500);
        const resultText = await page.locator('.monitor-results').innerText();
        const timeMatch = resultText.match(/Vaqt\s*(\d+(?:\.\d+)?)\s*s/);
        if (!timeMatch || Number(timeMatch[1]) <= 0.05) failures.push(`${viewport.name}: ${name} did not publish advancing simulation time (${resultText})`);
        const graphPaths = await page.locator('.monitor-analytics svg path').evaluateAll(paths => paths.map(path => path.getAttribute('d') || ''));
        if (!graphPaths.some(path => path.includes('L '))) failures.push(`${viewport.name}: ${name} live graph did not draw a trajectory`);
        const resetButton = page.locator('.monitor-controls button').filter({ hasText: 'Qayta' }).first();
        if (await resetButton.count()) await resetButton.click({ force:true });
      }
    }

    if (!(await page.locator('.monitor-back').isVisible())) failures.push(`${viewport.name}: monitor focus did not show Back control`);
    if (await page.locator('.move-pad').isVisible().catch(() => false)) failures.push(`${viewport.name}: joystick should be hidden while monitor is focused`);
    if (await page.locator('.camera-controls').isVisible().catch(() => false)) failures.push(`${viewport.name}: camera controls overlap monitor focus mode`);

    await page.waitForTimeout(5500);
    if (await page.locator('.hint').isVisible().catch(() => false)) failures.push(`${viewport.name}: hint did not disappear after five seconds`);

    const boxes = await page.evaluate(() => {
      const rect = selector => {
        const el = document.querySelector(selector);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x:r.x, y:r.y, width:r.width, height:r.height, right:r.right, bottom:r.bottom };
      };
      const overlap = (a,b) => !!a && !!b && a.x < b.right && a.right > b.x && a.y < b.bottom && a.bottom > b.y;
      const tabs = rect('.monitor-tabs');
      const controls = rect('.monitor-controls');
      const analytics = rect('.monitor-analytics');
      const back = rect('.monitor-back');
      return {
        tabs, controls, analytics, back,
        tabsControlsOverlap: overlap(tabs,controls),
        tabsAnalyticsOverlap: overlap(tabs,analytics),
        controlsAnalyticsOverlap: overlap(controls,analytics),
        viewport: { width:innerWidth, height:innerHeight },
        fpsText: document.querySelector('.performance-hud b')?.textContent ?? 'unavailable',
        joystickVisible: !!document.querySelector('.move-pad') && getComputedStyle(document.querySelector('.move-pad')).display !== 'none',
      };
    });

    for (const key of ['tabs','controls','analytics','back']) {
      const box = boxes[key];
      if (!box) failures.push(`${viewport.name}: ${key} not found for layout measurement`);
      else if (box.x < -1 || box.y < -1 || box.right > viewport.width + 1 || box.bottom > viewport.height + 1) {
        failures.push(`${viewport.name}: ${key} extends outside viewport: ${JSON.stringify(box)}`);
      }
    }
    if (boxes.controlsAnalyticsOverlap) failures.push(`${viewport.name}: controls overlap analytics`);
    if (boxes.tabsControlsOverlap || boxes.tabsAnalyticsOverlap) failures.push(`${viewport.name}: tabs overlap monitor content`);

    if (pageErrors.length) failures.push(`${viewport.name}: browser errors: ${pageErrors.join(' | ')}`);
    diagnostics.push({ viewport: viewport.name, ...boxes, pageErrors });
    try {
      await page.screenshot({ path: path.join('artifacts', `monitor-${viewport.name}.png`), fullPage: false, timeout: 60000, animations: 'disabled' });
    } catch (error) {
      console.warn(`${viewport.name}: screenshot skipped: ${error.message}`);
    }

    await page.locator('.monitor-back').evaluate(element => element.click());
    await page.waitForTimeout(350);
    const overlays = await page.evaluate(() => {
      const rect = selector => {
        const el = document.querySelector(selector);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x:r.x, y:r.y, right:r.right, bottom:r.bottom, width:r.width, height:r.height };
      };
      const overlap = (a,b) => !!a && !!b && a.x < b.right && a.right > b.x && a.y < b.bottom && a.bottom > b.y;
      const joystick = rect('.move-pad');
      const fps = rect('.performance-hud');
      return { joystick, fps, joystickFpsOverlap:overlap(joystick,fps) };
    });
    diagnostics[diagnostics.length-1].overlays = overlays;
    if (!(await page.locator('.move-pad').isVisible().catch(() => false))) failures.push(`${viewport.name}: joystick did not return after leaving monitor mode`);
    if (!(await page.locator('.camera-overview').isVisible().catch(() => false))) failures.push(`${viewport.name}: overview button did not return after leaving monitor mode`);
    if (overlays.joystickFpsOverlap) failures.push(`${viewport.name}: joystick and FPS overlays overlap`);

    // Leaving and re-entering the 3D room must restore the camera and controls.
    await page.locator('.exit-3d').click();
    await page.locator('.launch-3d').waitFor({ state:'visible', timeout:15000 });
    await page.locator('.launch-3d').click();
    await page.locator('#topic-search').fill('Mexanik harakat');
    await page.locator('.immersive-results .result').click();
    await page.locator('.camera-overview').waitFor({ state:'visible', timeout:30000 });
    if (!(await page.locator('.move-pad').isVisible())) failures.push(`${viewport.name}: controls missing after leaving and re-entering the lab`);

    // A full page reload must also start from the corridor and allow a clean room entry.
    await page.reload({ waitUntil:'domcontentloaded' });
    await page.locator('.launch-3d').waitFor({ state:'visible', timeout:30000 });
    await page.locator('.launch-3d').click();
    await page.locator('#topic-search').fill('Mexanik harakat');
    await page.locator('.immersive-results .result').click();
    await page.locator('.camera-overview').waitFor({ state:'visible', timeout:30000 });
    if (!(await page.locator('.move-pad').isVisible())) failures.push(`${viewport.name}: controls missing after full page reload`);
    await context.close();
  }
} finally {
  await browser.close();
  fs.writeFileSync('artifacts/monitor-diagnostics.json', JSON.stringify({ diagnostics, failures }, null, 2));
}

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log(JSON.stringify(diagnostics, null, 2));
