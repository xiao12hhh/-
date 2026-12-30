const assert = require('node:assert/strict');
const fs = require('node:fs');
const lines = {};
let count = 0;
async function run(kind, input, mode = 'run', key = 1, pos = 1) {
    const query = [kind + '_' + mode, pos, key, input].join(';');
    const body = await (
        await fetch('http://127.0.0.1:18750/list', {
            signal: AbortSignal.timeout(7000),
            headers: { 'X-List': query },
        })
    ).text();
    assert.ok(body.startsWith('['), query + ' ' + body.slice(0, 100));
    const frames = JSON.parse(body);
    assert.equal(frames.at(-1).op, 'complete');
    for (const f of frames) {
        const { file, rows, active } = f.source;
        lines[file] ??= fs
            .readFileSync(__dirname + '/server/src/' + file, 'utf8')
            .split(/\r?\n/);
        const [number, text] = rows[active];
        assert.equal(lines[file][number - 1].split(' // @')[0], text);
        const ids = new Set(f.data.points.map((p) => p[0]));
        assert.equal(ids.size, f.data.points.length);
        for (const [u, v] of f.data.edges) assert.ok(ids.has(u) && ids.has(v));
    }
    count++;
    return frames.at(-1).data;
}
function validate(d, expected) {
    const { points, edges, kind } = d;
    assert.deepEqual(
        points.flatMap((p) => p[1].split(',').map(Number)).sort((a, b) => a - b),
        [...expected].sort((a, b) => a - b)
    );
    if (!points.length) return;
    assert.equal(edges.length, points.length - 1);
    const root = points.find((p) => p[3] === 0);
    const depths = new Set();
    function visit(p, lo, hi) {
        const keys = p[1].split(',').map(Number);
        if (kind !== 'binary')
            keys.forEach((v, i) => assert.ok(v > (i ? keys[i - 1] : lo) && v < hi));
        const children = edges
            .filter((e) => e[0] === p[0])
            .map((e) => points.find((pt) => pt[0] === e[1]));
        for (const c of children) assert.equal(c[3], p[3] + 1);
        if (kind === 'btree') {
            assert.ok(keys.length >= 1 && keys.length <= 3);
            if (children.length) assert.equal(children.length, keys.length + 1);
            else depths.add(p[3]);
            children.forEach((c, i) =>
                visit(c, i ? keys[i - 1] : lo, i < keys.length ? keys[i] : hi)
            );
            return;
        }
        const l = children.find((c) => c[2] < p[2]),
            r = children.find((c) => c[2] > p[2]);
        const a = l ? visit(l, lo, keys[0]) : 0,
            b = r ? visit(r, keys[0], hi) : 0;
        if (kind === 'avl') assert.ok(Math.abs(a - b) <= 1);
        if (kind === 'rb') {
            assert.equal(a, b);
            if (p[4] === 'red')
                assert.ok(p !== root && children.every((c) => c[4] === 'black'));
            return a + Number(p[4] === 'black');
        }
        return 1 + Math.max(a, b);
    }
    visit(root, -Infinity, Infinity);
    assert.ok(depths.size < 2);
}
(async () => {
    const g = '6,1-2-3,1-6-2,2-3-4,2-5-2,6-5-3,3-4-2,5-4-3,1-5-8';
    for (const k of [
        'dfs',
        'bfs',
        'topo',
        'critical',
        'prim',
        'kruskal',
        'dijkstra',
        'floyd',
    ]) {
        const d = await run(k, g);
        console.log(k, d.result, d.table.at(-1));
        if (['prim', 'kruskal'].includes(k)) assert.match(d.result, /12$/);
        if (k === 'dijkstra')
            assert.equal(d.result.split('距离')[1].trim(), '0  3  7  8  5  2');
        if (k === 'critical') assert.match(d.result, /工期 11/);
        if (k === 'floyd') assert.match(d.table[2], /8\/2/);
        if (k === 'dfs') assert.match(d.result, /1  2  3  4  5  6/);
        if (k === 'bfs') assert.match(d.result, /1  2  5  6  3  4/);
        if (k === 'topo') assert.match(d.result, /1  2  6  3  5  4/);
        await run(k, '1');
    }
    for (const k of ['topo', 'critical'])
        assert.match((await run(k, '3,1-2-1,2-3-1,3-1-1')).result, /环/);
    for (const k of ['prim', 'kruskal'])
        assert.match((await run(k, '3,1-2-0')).result, /不连通/);
    validate(await run('binary', '4,2,7', 'add', 9, 7), [4, 2, 7, 9]);
    for (const [seq, v] of [
        ['30,20', 10],
        ['10,20', 30],
        ['30,10', 20],
        ['10,30', 20],
    ]) {
        const d = await run('avl', seq, 'add', v);
        assert.equal(d.points.find((p) => p[3] === 0)[1], '20');
    }
    for (const k of ['bst', 'avl', 'rb'])
        assert.equal((await run(k, '8,1,10,6', 'walk')).result.trim(), '中序   1  6  8  10');
    for (let i = 0; i < 6; i++) {
        const input = ['7'];
        for (let u = 1; u <= 7; u++)
            for (let v = 1; v <= 7; v++) {
                if (u !== v && (u * 17 + v * 7 + i * 3) % 5 < 2)
                    input.push([u, v, (u * v + i) % 11].join('-'));
            }
        const raw = input.join(',');
        const matrix = (await run('floyd', raw)).table.slice(2);
        for (let v = 1; v <= 7; v++) {
            const path = await run('dijkstra', raw, 'run', v);
            const distances = path.result.split('距离')[1].trim().split(/\s+/);
            const cells = matrix[v - 1].split('|')[1].trim().split(/\s+/);
            assert.deepEqual(
                cells.map((cell) => cell.split('/')[0]),
                distances
            );
        }
    }
    let seed = 725;
    for (let i = 0; i < 28; i++) {
        const a = Array.from({ length: 1 + (i % 10) }, (_, k) => k - 4);
        if (i > 9)
            for (let j = a.length - 1; j > 0; j--) {
                seed = (seed * 16807) % 2147483647;
                const k = seed % (j + 1);
                [a[k], a[j]] = [a[j], a[k]];
            }
        for (const kind of ['binary', 'bst', 'avl', 'rb', 'btree']) {
            for (const x of a)
                validate(
                    await run(kind, a.join(','), 'del', x),
                    a.filter((v) => v !== x)
                );
            if (kind !== 'binary')
                validate(await run(kind, a.join(','), 'add', 25), [...a, 25]);
        }
    }
    console.log(count, 'tree and graph checks passed');
})().catch((e) => {
    console.error(e);
    process.exitCode = 1;
});
