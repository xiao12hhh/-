const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        const page = await browser.newPage({ viewport: { width: 1340, height: 900 } });
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        page.setDefaultTimeout(7000);
        await page.goto('http://127.0.0.1:18750/');
        await page.waitForSelector('g[data-id]');
        let count = 0;
        async function generate(click) {
            const request = page.waitForResponse((r) => r.url().endsWith('/list'));
            await click();
            const response = await request;
            const frames = await response.json();
            await page.waitForFunction(
                (c) => document.getElementById('msg').textContent === c,
                frames[0].caption
            );
            return frames;
        }
        for (const kind of [
            'single',
            'double',
            'stack',
            'deque',
            'hash',
            'quick',
            'heap',
            'binary',
            'bst',
            'avl',
            'btree',
            'rb',
            'dfs',
            'bfs',
            'topo',
            'prim',
            'kruskal',
            'critical',
            'dijkstra',
            'floyd',
        ]) {
            const initial = await generate(() => page.click('#' + kind));
            const actions = await page.locator('#mode option').allTextContents();
            for (let k = 0; k < actions.length; k++) {
                if (k) await page.selectOption('#mode', { index: k });
                const frames = k ? await generate(() => page.click('[type=submit]')) : initial;
                assert.equal(frames[0].data.kind, kind);
                const jump = (at) =>
                    page.evaluate((index) => {
                        const bar = document.getElementById('bar');
                        bar.value = index;
                        bar.dispatchEvent(new Event('input'));
                    }, at);
                const middle = Math.floor(frames.length / 2);
                for (const [t, frame] of frames.entries()) {
                    await jump(t);
                    const { rows, active } = frame.source;
                    assert.equal(
                        await page.innerText('#code [aria-current] span'),
                        String(rows[active][0])
                    );
                }
                await jump(middle);
                await page.uncheck('#follow');
                assert.equal(await page.isVisible('#source'), false);
                await page.check('#follow');
                assert.equal(await page.isVisible('#source'), true);
                assert.equal(await page.inputValue('#bar'), String(middle));
                if (!k && process.env.LAB_SHOTS)
                    await page.screenshot({
                        path: process.env.LAB_SHOTS + '/' + kind + '.png',
                    });
                await jump(frames.length - 1);
                assert.equal(await page.innerText('#op'), 'complete');
                await page.click('#prev');
                const back = frames.at(-2).source;
                assert.equal(
                    await page.innerText('#code [aria-current] span'),
                    String(back.rows[back.active][0])
                );
                assert.equal(await page.innerText('#msg'), frames.at(-2).caption);
                await page.click('#reset');
                assert.equal(await page.inputValue('#bar'), '0');
                const pending = page.waitForEvent('download');
                await page.click('#export');
                const file = await pending;
                assert.deepEqual(
                    JSON.parse(fs.readFileSync(await file.path(), 'utf8')),
                    frames
                );
                count++;
            }
        }
        await generate(() => page.click('#heap'));
        await page.fill('#values', '-5，0，-5,999');
        const custom = await generate(() => page.click('[type=submit]'));
        assert.deepEqual(custom.at(-1).data.a, [-5, -5, 0, 999]);
        await page.fill('#values', 'a');
        await page.click('[type=submit]');
        assert.ok(await page.isDisabled('#play'));
        await page.setViewportSize({ width: 390, height: 844 });
        await generate(() => page.click('#single'));
        const overflows = () => page.evaluate(() => {
            const canvas = document.querySelector('.canvas');
            return [document.body.scrollWidth > innerWidth, canvas.scrollWidth > canvas.clientWidth];
        });
        assert.deepEqual(await overflows(), [false, false]);
        await page.click('#zoom');
        assert.deepEqual(await overflows(), [false, true]);
        await generate(() => page.click('#dijkstra'));
        assert.deepEqual(await overflows(), [false, false]);
        assert.equal(await page.locator('svg.stacked').count(), 1);
        await page.setViewportSize({ width: 1280, height: 720 });
        await page.waitForSelector('svg.stacked', { state: 'detached' });
        assert.deepEqual(await overflows(), [false, false]);
        assert.deepEqual(errors, []);
        console.log(count, 'operations passed with playback and export');
    } finally {
        await browser.close();
    }
})().catch((e) => {
    console.error(e);
    process.exitCode = 1;
});
