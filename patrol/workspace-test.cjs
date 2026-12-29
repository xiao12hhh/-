const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        page.setDefaultTimeout(12000);
        const tab = (id) => page.locator('nav a[href="#' + id + '"]').click();
        const shot = async (name) => {
            if (process.env.LAB_SHOTS) {
                await page.screenshot({ path: process.env.LAB_SHOTS + '/' + name + '.png' });
            }
        };
        await page.goto('http://127.0.0.1:18748/course/#lab');
        const lab = page.frameLocator('#algorithms');
        await lab.locator('#quick').click();
        await lab.locator('#next:enabled').click();
        await lab.locator('#play').click();
        await tab('patrol');
        await page.locator('#fleet button').last().click();
        const hint = await page.innerText('#hint');
        await shot('workspace-patrol');
        await tab('campus');
        await page.frameLocator('#scene').locator('canvas').first().waitFor({ timeout: 30000 });
        await page.waitForTimeout(1800);
        await shot('workspace-3d');
        await page.goBack();
        assert.equal(await page.innerText('#hint'), hint);
        await tab('lab');
        assert.equal(await lab.locator('#play').innerText(), '播放');
        assert.match(await lab.locator('#steps').innerText(), /^2 \//);
        await shot('workspace-lab');
        await page.setViewportSize({ width: 390, height: 844 });
        await tab('patrol');
        await shot('workspace-mobile');
        assert.equal(await page.evaluate(() => document.body.scrollWidth), 390);
        await tab('lab');
        await lab.locator('#heap').click();
        await lab.locator('#next:enabled').click();
        assert.equal(browser.contexts()[0].pages().length, 1);
        assert.deepEqual(errors, []);
        console.log('Workspace tabs, history, frame pause, selection and mobile navigation passed');
    } finally {
        await browser.close();
    }
})().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
