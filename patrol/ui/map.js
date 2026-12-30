// Copyright (c) 2026 xiao12hhh
const $ = (id) => document.getElementById(id);
const svg = d3.select('#stage figure svg');
const map = svg.append('g');
const colors = ['#68cafa', '#c2fc56', '#ffa978'];
const zoom = d3
    .zoom()
    .scaleExtent([1, 25])
    .on('zoom', (e) => {
        map.attr('transform', e.transform);
        if (layer) operations.scale(e.transform.k);
    });
svg.call(zoom);
$('reset').onclick = () => svg.call(zoom.transform, d3.zoomIdentity);
let selected = 1;
let fleet = [];
let layer;
let xy;
const walls = [];
function wallDistance({ x, z }) {
    let nearest = Infinity;
    for (const [a, b] of walls) {
        const dx = b[0] - a[0],
            dz = b[1] - a[1];
        const t = Math.min(
            1,
            Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))
        );
        nearest = Math.min(nearest, Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz));
    }
    return nearest;
}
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
    rings.forEach((ring) => shape(ring, '#1c3036', '#385359', 1.4));
    for (const f of c.features.filter((feature) => feature.in_campus)) {
        const g = f.geometry;
        if (g.type === 'LineString') {
            shape(g.coordinates, 'none', '#486266', 3);
        }
        if (g.type === 'Polygon') {
            if (f.kind === 'building') {
                const ring = g.coordinates[0];
                ring.forEach((a, i) => walls.push([a, ring[(i + 1) % ring.length]]));
            }
            shape(
                g.coordinates[0],
                f.kind === 'building' ? '#344951' : '#244444',
                '#597075',
                0.6
            );
        }
    }
    operations.attach(map, xy, svg, zoom);
    layer = map.append('g');
}
function render() {
    const active = fleet[selected];
    campusView.proximity(wallDistance(active));
    $('status').classList.remove('offline');
    $('status').textContent =
        `仿真在线　 ${new Date().toLocaleTimeString('zh-CN', { hour12: false })}`;
    const groups = layer
        .selectAll('g')
        .data(fleet, (r) => r.id)
        .join('g');
    const keys = fleet.flatMap((r) => r.queue.map((p) => p.name));
    $('audit').textContent = `${keys.length} 个任务 · ${new Set(keys).size} 个站点`;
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
        this.append(instruments.icon('dog'));
        card.append('strong').text(id);
        card.append('em').text(displayStatus);
        const target = operations.home(id) ? '返航中' : queue[queueIndex]?.name || '默认路线';
        card.append('div').text('→ ' + target);
        if (id === active.id) {
            $('unit').textContent = $('active-id').textContent = id;
            $('target').textContent = '目标　' + target;
            $('active-status').textContent = displayStatus;
            $('feed').textContent = displayStatus + '　/　' + Math.round(battery) + '%';
        }
        card.append('small')
            .text(Math.round(battery) + '%')
            .style('--charge', battery + '%');
    });
    const index = active.queue_index;
    const ordered = active.queue
        .slice(index)
        .concat(active.cooperative ? active.queue.slice(0, index) : []);
    $('hint').textContent = ordered.length + ' 站';
    d3.select('#queue')
        .selectAll('span')
        .data(ordered)
        .join('span')
        .attr('class', (_, i) => (i === 0 ? 'active' : ''))
        .each(function (p, i) {
            this.replaceChildren();
            instruments.row(this, 'i', String(i + 1).padStart(2, '0'));
            instruments.row(this, 'b', p.address || p.name);
            instruments.row(this, 'small', p.category || (i === 0 ? '当前目标' : '待巡检'));
        });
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
        $('status').classList.add('offline');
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
