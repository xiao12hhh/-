// Run against a fresh isolated COURSE_DB on port 18752 only.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = 'http://127.0.0.1:18752';
(async () => {
    const browser = await chromium.launch({
        channel: 'msedge',
        args: ['--enable-unsafe-swiftshader'],
    });
    const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
    const errors = [];
    page.on('pageerror', (e) => {
        errors.push(e.message);
        console.error(e.message);
    });
    page.on('response', (r) => {
        if (r.status() >= 400) console.error(r.url(), r.status());
    });
    page.setDefaultTimeout(30000);
    const shot = (name) =>
        page.screenshot({ path: process.env.LAB_SHOTS + '/ops-' + name + '.png' });
    const click = (s) => page.click(s);
    const tab = (name) => page.locator('#tools button', { hasText: name }).click();
    const wait = (s, t) => page.locator(s, { hasText: t }).waitFor();
    try {
        await page.goto(base + '/course/#patrol');
        await page.waitForSelector('#fleet button');
        const scene = page.frameLocator('#scene');
        await scene.locator('canvas').waitFor();
        await page.waitForSelector('#loading', { state: 'hidden' });
        await click('#cinema');
        await page.waitForSelector('#patrol.theater');
        await page.keyboard.press('Escape');
        await page.waitForSelector('#patrol:not(.theater)');
        await page.selectOption('#day', '黄昏');
        await scene.locator('button.on', { hasText: '黄昏' }).waitFor({ state: 'attached' });
        await page.waitForTimeout(1600);
        await shot('evening');
        await page.selectOption('#day', '日间');
        await click('#align');
        await click('[data-view=near]');
        await scene
            .locator('button.primary', { hasText: '近距离第三人称' })
            .waitFor({ state: 'attached' });
        await click('[data-view=eye]');
        await scene.getByText('退出第一人称', { exact: true }).waitFor({ state: 'attached' });
        await click('[data-view=wide]');
        await page.waitForTimeout(1500);
        await shot('start');
        await click('#go');
        await page.locator('#fleet button').nth(1).click();
        await tab('双向日志');
        await wait('#entry', '记录 2');
        await click('#prev');
        await wait('#entry', '记录 1');
        await click('#next');
        await wait('#entry', '记录 2');
        await page.waitForTimeout(2400);
        await click('#pause');
        await page.locator('#fleet button').first().click();
        await tab('返航栈');
        console.log(await page.innerText('#stack'));
        await click('#return');
        await wait('#tool-id', '原路返航完成');
        await wait('#stack', '栈深 0');
        await tab('充电网络');
        await wait('#tree-count', '16 / 16');
        await page.waitForSelector('#stage.expanded');
        await click('#swap');
        await page.waitForSelector('#stage:not(.expanded)');
        await click('#swap');
        await shot('power');
        await click('#replay');
        await page.waitForFunction(
            () => Number(document.getElementById('edge-count').value) > 0
        );
        await click('#replay');
        await wait('#replay', '自动回放');
        await click('#all-edges');
        await click('#less');
        await wait('#tree-count', '15 / 16');
        await tab('A* 与堆');
        await click('#compare');
        await wait('#stats', '入堆');
        console.log(await page.innerText('#stats'));
        await shot('plan');
        await tab('历史索引');
        await click('#lookup');
        await wait('#records', 'visits_time');
        console.log((await page.innerText('#records')).slice(0, 150));
        await tab('行人避碰');
        await click('[data-cmd=people]');
        await wait('#people-report', '行人 36');
        await click('[data-cmd=clear]');
        await wait('#people-report', '行人 0');
        await tab('空间树');
        await page.locator('#hierarchy select').nth(1).selectOption({ index: 1 });
        const address = await page.innerText('#address');
        await click('#send-space');
        await wait('#tool-id', '队尾追加');
        await tab('任务调度');
        await wait('#queue span:last-child', address);
        await click('[data-category=火情]');
        await wait('#queue span:first-child', '火情');
        await click('#pause');
        await page.setViewportSize({ width: 390, height: 844 });
        await shot('mobile');
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert.deepEqual(errors, []);
        console.log('PASS');
    } catch (e) {
        await shot('fail');
        console.error(await page.innerText('#status'), await page.innerText('#feedback'));
        throw e;
    } finally {
        await browser.close();
    }
})();
