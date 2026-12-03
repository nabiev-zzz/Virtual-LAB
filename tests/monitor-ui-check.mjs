import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const viewports = [
  { name: 'phone-360x800', width: 360, height: 800, isMobile: true, hasTouch: true },
  { name: 'desktop-1920x1080', width: 1920, height: 1080, isMobile: false, hasTouch: false },
];
const experiments = [
  { label:'Qiya tekislik', id:'incline' },
  { label:'Havo relsi', id:'air-track' },
  { label:'Burchak ostida otish', id:'projectile' },
  { label:'Erkin tushish', id:'free-fall' },
  { label:'Aylanma harakat', id:'rotation' },
];
const diagnostics = [];
const failures = [];
fs.mkdirSync('artifacts', { recursive:true });

const browser = await chromium.launch({
  headless:true,
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist'],
});

try {
  for (const viewport of viewports) {
    const context = await browser.newContext({
      viewport:{width:viewport.width,height:viewport.height},
      deviceScaleFactor:1,
      isMobile:viewport.isMobile,
      hasTouch:viewport.hasTouch,
    });
    const page = await context.newPage();
    if (viewport.isMobile) {
      await page.addInitScript(() => {
        Object.defineProperty(navigator,'deviceMemory',{configurable:true,get:()=>2});
        Object.defineProperty(navigator,'hardwareConcurrency',{configurable:true,get:()=>2});
      });
    }
    const pageErrors = [];
    page.on('pageerror',error=>pageErrors.push(error.message));

    await page.goto('http://127.0.0.1:3000',{waitUntil:'domcontentloaded',timeout:30000});
    await page.locator('.launch-workbench').waitFor({state:'visible',timeout:30000});
    await page.locator('.launch-workbench').click();
    await page.locator('.topic-card').waitFor({state:'visible',timeout:15000});
    await page.locator('.topic-card').click();
    await page.locator('.workbench-canvas canvas').waitFor({state:'visible',timeout:30000});
    await page.locator('.data-panel').waitFor({state:'visible',timeout:15000});
    await page.locator('.lesson-start').click();
    await page.locator('.lesson-status.active').waitFor({state:'visible',timeout:10000});

    for (const experiment of experiments) {
      await page.locator('.experiment-link').filter({hasText:experiment.label}).click();
      await page.waitForTimeout(300);
      const controls = page.locator('.monitor-controls').first();
      await controls.waitFor({state:'visible',timeout:30000});
      const start = controls.locator('button').filter({hasText:'Boshlash'}).first();
      if (!(await start.count())) {
        failures.push(`${viewport.name}: ${experiment.label} start control missing`);
        continue;
      }
      await start.evaluate(element => element.click());
      await page.waitForTimeout(400);
      const controlState = await controls.evaluate(element => ({
        text:element.innerText,
        disabled:element.querySelector('fieldset')?.disabled ?? false,
        buttons:[...element.querySelectorAll('button')].map(button=>({text:button.innerText,disabled:button.disabled})),
      }));
      if (!controlState.buttons.some(button=>button.text.includes('Pauza'))) failures.push(`${viewport.name}: ${experiment.label} start click did not activate: ${JSON.stringify(controlState)}`);
      await page.waitForTimeout(viewport.isMobile ? 3500 : 2500);
      const sampleCount = Number((await page.locator('.data-row').first().locator('b').textContent().catch(()=> '0')) || 0);
      if (sampleCount < 1) failures.push(`${viewport.name}: ${experiment.label} did not publish live measurement samples (controls: ${JSON.stringify(controlState)})`);
      const pause = controls.locator('button').filter({hasText:'Pauza'}).first();
      if (await pause.count()) await pause.click({force:true});
      const reset = controls.locator('button').filter({hasText:'Qayta'}).first();
      if (await reset.count()) await reset.click({force:true});
    }

    await page.locator('.lesson-pause').click();
    if (!(await page.locator('.lesson-status.paused').isVisible())) failures.push(`${viewport.name}: teacher pause state did not appear`);
    const disabledControl = await page.locator('.monitor-controls button').first().isDisabled().catch(()=>false);
    if (!disabledControl) failures.push(`${viewport.name}: experiment controls remained enabled while lesson was paused`);
    await page.locator('.lesson-start').click();
    const forbidden = await page.locator('.teacher-caption,.move-pad,.camera-controls,.monitor-tabs,.immersive,.lesson-panel').count();
    if (forbidden) failures.push(`${viewport.name}: legacy room/avatar/monitor controls remain in the rendered workbench (${forbidden})`);

    const layout = await page.evaluate(() => {
      const rect = selector => {
        const el=document.querySelector(selector);
        if(!el)return null;
        const r=el.getBoundingClientRect();
        return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};
      };
      const overlap=(a,b)=>!!a&&!!b&&a.x<b.right&&a.right>b.x&&a.y<b.bottom&&a.bottom>b.y;
      return {
        viewport:{width:innerWidth,height:innerHeight},
        nav:rect('.experiment-nav'),
        canvas:rect('.workbench-canvas'),
        data:rect('.data-panel'),
        navCanvasOverlap:overlap(rect('.experiment-nav'),rect('.workbench-canvas')),
        canvasDataOverlap:overlap(rect('.workbench-canvas'),rect('.data-panel')),
        transitionDuration:getComputedStyle(document.querySelector('.workbench-app')).transitionDuration,
      };
    });
    if (!layout.canvas || layout.canvas.width < 220 || layout.canvas.height < 240) failures.push(`${viewport.name}: 3D work surface is too small or missing`);
    if (layout.canvas && (layout.canvas.x < -1 || layout.canvas.right > viewport.width + 1)) failures.push(`${viewport.name}: 3D work surface extends beyond viewport`);
    if (layout.navCanvasOverlap || layout.canvasDataOverlap) failures.push(`${viewport.name}: workbench panels overlap: ${JSON.stringify(layout)}`);
    if (layout.transitionDuration !== '0s') failures.push(`${viewport.name}: interface transition animation is still enabled`);
    if (pageErrors.length) failures.push(`${viewport.name}: browser errors: ${pageErrors.join(' | ')}`);

    diagnostics.push({viewport:viewport.name,...layout,pageErrors});
    await page.screenshot({path:path.join('artifacts',`workbench-${viewport.name}.png`),fullPage:false,animations:'disabled',timeout:60000});
    await page.locator('.close-workbench').click();
    await page.locator('.launch-workbench').waitFor({state:'visible',timeout:15000});
    await page.reload({waitUntil:'domcontentloaded'});
    await page.locator('.launch-workbench').waitFor({state:'visible',timeout:15000});
    await context.close();
  }
} finally {
  await browser.close();
  fs.writeFileSync('artifacts/workbench-diagnostics.json',JSON.stringify({diagnostics,failures},null,2));
}
if(failures.length){console.error(failures.join('\\n'));process.exit(1);}
console.log(JSON.stringify(diagnostics,null,2));
