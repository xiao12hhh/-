// Copyright (c) 2026 xiao12hhh
const $ = (id) => document.getElementById(id);
const svg = d3.select('#stage figure svg');
const map = svg.append('g');
const colors = ['#087668', '#ba510e', '#5446bb'];
const zoom = d3
    .zoom()
    .scaleExtent([1, 25])
    .on('zoom', (e) => {
        map.attr('transform', e.transform);
        if (layer) operations.scale(e.transform.k);
    });
svg.call(zoom);
$('reset').onclick = () => svg.call(zoom.transform, d3.zoomIdentity);
let selected = 0;
let fleet = [];
let layer;
let xy;
let busy = false;
let pending = null;
const tracks = new Map();
const line = d3.line();
function base(c) {
    const rings = c.campus.zones.flatMap((z) => z.rings);
    const [l, r] = d3.extent(rings.flat(), (p) => p[0]);
    const [t, b] = d3.extent(rings.flat(), (p) => p[1]);
    const k = Math.min(735 / (r - l), 456 / (b - t));
    xy = ([x, z]) => [400 + k * (x - (l + r) / 2), 260 + k * (z - (t + b) / 2)];
    function shape(points, fill, stroke, w) {
        map.append('path')
            .attr('d', `${line(points.map(xy))}${fill === 'none' ? '' : 'Z'}`)
            .attr('fill', fill)
            .attr('stroke', stroke)
            .attr('stroke-width', w);
    }
    rings.forEach((ring) => shape(ring, '#e3efea', '#aac7bd', 1.4));
    for (const f of c.features.filter((feature) => feature.in_campus)) {
        const g = f.geometry;
        if (g.type === 'LineString') {
            shape(g.coordinates, 'none', 'white', 4);
        }
        if (g.type === 'Polygon') {
            shape(g.coordinates[0], f.kind === 'building' ? '#c1d2d4' : '#bfdcc5', '#fff', 1);
        }
    }
    operations.attach(map, xy, svg, zoom);
    layer = map.append('g');
}
function render() {
    const active = fleet[selected];
    $('status').textContent =
        `本地仿真 · ${fleet.filter((r) => r.status === '巡检中').length} 台巡检中 · ${new Date().toLocaleTimeString()}`;
    const groups = layer
        .selectAll('g')
        .data(fleet, (r) => r.id)
        .join('g');
    const keys = fleet.flatMap((r) => r.queue.map((p) => JSON.stringify([p.x, p.z, p.name])));
    $('audit').textContent = `${keys.length} 个任务 · ${new Set(keys).size} 个不同站点`;
    groups.each(function (r, i) {
        const g = d3.select(this);
        const color = colors[i];
        const pos = xy([r.x, r.z]);
        const trail = tracks.get(r.id) || [];
        if (String(trail.at(-1)) !== String(pos)) {
            trail.push(pos);
        }
        if (trail.length > 900) {
            trail.shift();
        }
        tracks.set(r.id, trail);
        g.selectAll('*').remove();
        g.attr('opacity', i === selected ? 1 : 0.74);
        for (const [pts, dash] of [
            [trail, null],
            [[pos, ...r.path.map(xy)], '5 4'],
        ]) {
            if (pts.length > 1) {
                g.append('path')
                    .attr('d', line(pts))
                    .attr('fill', 'none')
                    .attr('stroke', color)
                    .attr('stroke-width', 2.6)
                    .attr('stroke-dasharray', dash);
            }
        }
        r.queue.forEach((p, j) => {
            const [x, y] = xy([p.x, p.z]);
            g.append('circle')
                .attr('cx', x)
                .attr('cy', y)
                .attr('r', 4)
                .attr('fill', color)
                .attr('stroke', 'white')
                .append('title')
                .text(p.name);
            if (i === selected) {
                g.append('text')
                    .attr('x', x + 6)
                    .attr('y', y - 6)
                    .attr('font-size', 12)
                    .attr('fill', color)
                    .text(`${j + 1} ${p.name}`);
            }
        });
        const marker = g.append('g').attr('transform', `translate(${pos})`);
        marker
            .append('circle')
            .attr('r', 12)
            .attr('fill', color)
            .attr('stroke', 'white')
            .attr('stroke-width', 3);
        marker.append('circle').attr('r', 4).attr('fill', 'white');
        marker.append('title').text(r.id);
    });
    groups.filter((r, i) => i === selected).raise();

    const cards = d3
        .select('#fleet')
        .selectAll('button')
        .data(fleet)
        .join('button')
        .attr('aria-pressed', (r, i) => i === selected)
        .style('--ink', (r, i) => colors[i])
        .on('click', (_, r) => {
            selected = fleet.indexOf(r);
            campusView.select(r.id);
            render();
        });
    cards.each(function ({
        id,
        status,
        navigation_blocked: blocked,
        plan_stats: plan,
        queue,
        queue_index: queueIndex,
        battery,
    }) {
        const card = d3.select(this);
        card.text('');
        let displayStatus = status;
        if (blocked && status === '巡检中') {
            displayStatus = plan?.reason === 'budget_exceeded' ? '规划中' : '路径受阻';
        }
        card.append('strong').text(id);
        card.append('em').text(displayStatus);
        const target = operations.home(id) ? '返航中' : queue[queueIndex]?.name || '默认路线';
        card.append('div').text(`目标 · ${target}`);
        card.append('small')
            .text(Math.round(battery) + '%')
            .style('--charge', battery + '%');
    });
    $('hint').textContent = `${active.id} · 深色标记当前目标`;
    d3.select('#queue')
        .selectAll('span')
        .data(active.queue)
        .join('span')
        .attr('class', (p, i) => (i === active.queue_index ? 'active' : ''))
        .text((p, i) => `${i + 1} ${p.category || ''} ${p.address || p.name}`);
    operations.draw(active, layer);
    $('go').disabled = fleet.every((r) => r.status !== '待命');
    $('pause').disabled = fleet.every((r) => r.status === '待命');
}
async function refresh(action) {
    if (busy) {
        if (action) {
            pending = action;
        }
        return;
    }
    busy = true;
    try {
        if (!layer) {
            base(await d3.json('/data/campus-local.json'));
        }
        if (action) {
            await d3.json(`/course/control/${action}`, { method: 'POST' });
        }
        await operations.load();
        fleet = await d3.json('/api/robots', { signal: AbortSignal.timeout(6000) });
        render();
    } catch (e) {
        $('status').textContent = `连接异常，正在重试 · ${e.message}`;
    } finally {
        busy = false;
        if (pending) {
            const next = pending;
            pending = null;
            refresh(next);
        }
    }
}
$('go').onclick = () => refresh('start');
$('pause').onclick = () => refresh('pause');
refresh();
setInterval(() => refresh(), 800);
