const assert = require('node:assert/strict');
const fs = require('node:fs');
const sourceFiles = new Map(['list.cj', 'algorithms.cj'].map((file) => [
    file, fs.readFileSync(__dirname + '/server/src/' + file, 'utf8').split(/\r?\n/),
]));
const url = 'http://127.0.0.1:18750/';
let count = 0;
async function trace(action, values, value = 0, pos = 1) {
    const raw = [action, pos, value, values.join(',')].join(';');
    const response = await fetch(url + 'list', { headers: { 'X-List': raw } });
    const frames = await response.json();
    assert.equal(frames.at(-1).op, 'complete', raw);
    frames.forEach((f, i) => {
        assert.equal(f.seq, i + 1);
        assert.ok(f.caption && f.op && f.data);
        const { file, rows, active } = f.source;
        const lines = sourceFiles.get(file);
        assert.ok(lines && rows[active], raw);
        for (const [line, text] of rows) {
            assert.equal(lines[line - 1].split(' // @')[0], text, file + ':' + line);
        }
        assert.ok(lines[rows[active][0] - 1].includes(' // @'));
    });
    count++;
    return frames;
}

async function check() {
    const sorted = (a) => [...a].sort((a, b) => a - b);
    for (let n = 0; n <= 10; n++) {
        const a = Array.from({ length: n }, (_, i) => (i % 3) - 1);
        for (const action of ['dinsert', 'ddelete']) {
            const insert = action === 'dinsert';
            for (let p = 1; p <= n + Number(insert); p++) {
                const frames = await trace(action, a, 7, p);
                const d = frames.at(-1).data;
                const nodes = new Map(d.nodes.map((v) => [v.id, v]));
                const expected = [...a];
                expected.splice(p - 1, insert ? 0 : 1, ...(insert ? [7] : []));
                for (const reverse of [false, true]) {
                    const order = [];
                    let id = reverse ? d.tail : d.head;
                    while (id) {
                        assert.ok(order.length < nodes.size);
                        order.push(nodes.get(id).value);
                        id = nodes.get(id)[reverse ? 'prev' : 'next'];
                    }
                    assert.deepEqual(order, reverse ? [...expected].reverse() : expected);
                }
            }
        }
        for (const op of [
            'push',
            'pop',
            'drain',
            'frontIn',
            'frontOut',
            'backIn',
            'backOut',
            'alternate',
        ]) {
            const expected = [...a];
            for (const part of op === 'alternate'
                ? ['frontIn', 'backOut', 'backIn', 'frontOut']
                : [op]) {
                if (part === 'drain') expected.length = 0;
                if (part === 'pop' || part === 'backOut') expected.pop();
                if (part === 'frontOut') expected.shift();
                if (expected.length < 10 && part === 'frontIn') expected.unshift(7);
                if (expected.length < 10 && ['push', 'backIn'].includes(part))
                    expected.push(7);
            }
            assert.deepEqual((await trace(op, a, 7)).at(-1).data.a, expected);
        }
        const keys = Array.from({ length: n }, (_, i) => 55 * i - 110);
        for (const input of [keys, a]) {
            for (const v of [0, -110, 999]) {
                for (const op of ['put', 'find', 'erase']) {
                    const frames = await trace(op, input, v);
                    const set = new Set(input);
                    if (op === 'find')
                        assert.equal(frames.at(-1).caption.includes('未找到'), !set.has(v));
                    if (op === 'put') set.add(v);
                    if (op === 'erase') set.delete(v);
                    assert.deepEqual(frames.at(-1).data.a, [...set]);
                    for (const { data: d } of frames) {
                        assert.ok(d.a.length <= d.cap);
                        if (d.bucket >= 0)
                            assert.equal(d.bucket, ((d.key % d.cap) + d.cap) % d.cap);
                    }
                }
            }
        }
        if (!n) continue;
        for (const input of [
            a,
            keys,
            [...keys].reverse(),
            Array(n).fill(-999),
            ...Array.from({ length: 10 }, (_, j) =>
                a.map((_, i) => ((i * i * 37 + j * i * 13) % 29) - 14)
            ),
        ]) {
            for (const op of ['quick', 'heap']) {
                const frames = await trace(op, input);
                const want = sorted(input);
                assert.deepEqual(frames.at(-1).data.a, want);
                for (const { data: d, op: step } of frames) {
                    assert.deepEqual(sorted(d.a), want);
                    if (op === 'heap')
                        assert.deepEqual(d.a.slice(d.heapSize), want.slice(d.heapSize));
                    if (step === 'place') assert.equal(d.a[d.pivot], want[d.pivot]);
                }
            }
        }
    }
    console.log(count, 'algorithm cases passed');
}
check().catch((e) => {
    console.error(e);
    process.exitCode = 1;
});
