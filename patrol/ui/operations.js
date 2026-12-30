const operations = (() => {
    const el = (id) => document.getElementById(id);
    const names = [
        '任务调度',
        '双向日志',
        '返航栈',
        '空间树',
        '行人避碰',
        '充电网络',
        'A* 与堆',
        '历史索引',
    ];
    const panels = [...document.querySelectorAll('.tool')];
    const coord = (p) => [p.x, p.z];
    const clock = (t) => new Date(t).toLocaleString('zh-CN', { hour12: false });
    let tool = 'dispatch',
        catalog,
        state,
        plot,
        project,
        svg,
        zoom,
        layer,
        current,
        route;
    let chosen = [],
        scaleFactor = 1,
        locked = false;
    const stations = new Map();
    function scale(k) {
        scaleFactor = k;
        if (!layer) return;
        layer
            .selectAll('text')
            .attr('font-size', 12 / k)
            .attr('dx', 6 / k - 6)
            .attr('dy', 6 - 6 / k)
            .style('stroke-width', 3 / k);
        layer.selectAll('circle').each(function () {
            const dot = d3.select(this);
            const initial = Number(dot.attr('data-r') || dot.attr('r'));
            dot.attr('data-r', initial)
                .attr('r', initial / k)
                .style('stroke-width', 1 / k);
        });
        layer
            .selectAll('path')
            .attr('stroke-width', 2.6 / k)
            .attr('stroke-dasharray', function () {
                return this.hasAttribute('stroke-dasharray') ? [5 / k, 4 / k].join(' ') : null;
            });
        plot.selectAll('path,circle').attr('vector-effect', 'non-scaling-stroke');
        plot.selectAll('circle').attr('r', function () {
            return Number(this.dataset.radius) / k;
        });
    }
    function fit(pts) {
        if (!pts.length) return;
        const projected = pts.map(project);
        const [l, r] = d3.extent(projected, (p) => p[0]);
        const [t, b] = d3.extent(projected, (p) => p[1]);
        const factor = Math.min(21, 630 / Math.max(1, r - l), 402 / Math.max(1, b - t));
        svg.call(
            zoom.transform,
            d3.zoomIdentity
                .translate(400, 260)
                .scale(factor)
                .translate(-(l + r) / 2, -(t + b) / 2)
        );
    }
    function focus() {
        let pts = [...stations.values()].map(coord);
        if (tool === 'plan' && route) pts = route.weighted.path.concat(route.shortest.path);
        if (tool === 'backtrack' || tool === 'collision')
            pts = [coord(current), ...state.robots[current.id].trace.slice(-25)];
        if (tool === 'journal') pts = [coord(state.robots[current.id].log.current)];
        if (tool === 'space') pts = [coord(stations.get(chosen[2]))];
        fit(pts);
    }
    function attach(map, xy, canvas, controller) {
        plot = map.append('g').attr('class', 'ops-layer');
        project = xy;
        svg = canvas;
        zoom = controller;
        el('fit').onclick = focus;
    }
    function mark(p, color, radius = 7) {
        const [x, y] = project(p);
        return plot
            .append('circle')
            .attr('cx', x)
            .attr('cy', y)
            .attr('data-radius', radius)
            .attr('fill', color)
            .attr('fill-opacity', 0.3)
            .attr('stroke', color)
            .attr('stroke-width', 2);
    }
    function path(points, color, width, dash = null) {
        plot.append('path')
            .attr('d', d3.line()(points.map(project)))
            .attr('stroke', color)
            .attr('stroke-width', width)
            .attr('fill', 'none')
            .attr('stroke-dasharray', dash);
    }
    function draw(robot, group) {
        if (!state) return;
        const initial = !current;
        const switched = initial || current.id !== robot.id;
        current = robot;
        layer = group;
        const info = state.robots[robot.id];
        el('tool-id').textContent = robot.id + '   /   ' + info.note;
        el('events').textContent = info.actions.slice(0, 3).join('\n');
        plot.selectAll('*').remove();
        layer.attr('opacity', ['plan', 'power'].includes(tool) ? 0.28 : 1);
        layer
            .selectAll('text')
            .attr('display', ['plan', 'power'].includes(tool) ? 'none' : null);
        const item = info.log.current;
        el('entry').textContent = [
            `记录 ${item.seq} / ${info.log.count}　${item.kind}`,
            item.name,
            clock(item.at),
            `坐标  ${item.x}, ${item.z}`,
        ].join('\n');
        el('prev').disabled = !info.log.prev;
        el('next').disabled = !info.log.next;
        el('stack').textContent =
            `栈深 ${info.stack}　已弹出 ${info.popped}\n` +
            info.trace
                .slice(-3)
                .reverse()
                .map(([x, z], i) => `${i ? '　　' : '栈顶'}　${x}, ${z}`)
                .join('\n');
        el('return').disabled = !info.stack || info.returning;
        el('cancel').disabled = !info.returning;
        const c = info.collision;
        el('people-report').textContent =
            `行人 ${state.people.length}　AVL 树高 ${c.height}\n横向候选 ${c.candidates}　相交 ${c.hits.length}\n最近一次避让　${info.hit || '暂无'}`;
        if (tool === 'journal') mark(coord(item), '#db6200', 16);
        if (tool === 'space') mark(coord(stations.get(chosen[2])), '#db6200', 15);
        if (tool === 'backtrack') path([...info.trace, coord(robot)], '#c44718', 5);
        if (tool === 'dispatch') mark(coord(stations.get(el('station').value)), '#165dc3', 9);
        if (tool === 'plan' && route) {
            path(route.weighted.path, '#057b66', 6);
            path(route.shortest.path, '#ee7716', 3, '6 4');
            route.stops.forEach((s) => mark(coord(s), '#2348a1', 6));
        }
        if (tool === 'power') {
            const count = Number(el('edge-count').value);
            const edges = catalog.network.slice(0, count);
            for (const e of edges) {
                path(
                    [coord(stations.get(e.a)), coord(stations.get(e.b))],
                    e === edges.at(-1) ? '#e16a18' : '#087668',
                    3
                );
            }
            for (const station of stations.values())
                mark(coord(station), '#0c6b60', 4).append('title').text(station.name);
            const edge = edges.at(-1);
            el('tree-count').textContent =
                `${stations.size} 个站点　已选 ${count} / ${catalog.network.length} 条边\n累计估算 ${edge?.total || 0} 米　跳过 ${edge?.rejected || 0} 条成环边`;
            el('edge-detail').textContent = edge
                ? `${edge.a} — ${edge.b} · ${edge.meters} 米`
                : '从最短的候选边开始';
        }
        state.people.forEach((p) =>
            mark(coord(p), c.hits.includes(p.id) ? '#ce2925' : '#ab521b', 3)
        );
        scale(scaleFactor);
        if (switched) focus();
    }
    function directory() {
        el('hierarchy').replaceChildren();
        let branch = catalog.paths;
        for (let depth = 1; depth <= 4; depth++) {
            const keys = [...new Set(branch.map(([, p]) => p[depth]).filter(Boolean))];
            if (!keys.length) break;
            const label = document.createElement('label');
            label.textContent = ['', '区域', '建筑 / 场地', '楼层 / 场地', '房间'][depth];
            const menu = document.createElement('select');
            keys.forEach((key) => menu.add(new Option(key, key)));
            if (!keys.includes(chosen[depth])) chosen[depth] = keys[0];
            menu.value = chosen[depth];
            menu.onchange = () => {
                chosen[depth] = menu.value;
                chosen.length = depth + 1;
                directory();
                repaint();
                focus();
            };
            label.append(menu);
            el('hierarchy').append(label);
            branch = branch.filter(([, p]) => p[depth] === chosen[depth]);
        }
        el('address').textContent = branch[0][1].join(' › ');
    }
    async function call(url, body) {
        const response = await fetch(url, {
            method: body ? 'POST' : 'GET',
            signal: AbortSignal.timeout(15000),
            ...(body
                ? {
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(body),
                  }
                : {}),
        });
        const result = await response.json();
        if (!response.ok)
            throw Error(typeof result.detail === 'string' ? result.detail : '请检查输入');
        return result;
    }
    function repaint() {
        if (current) draw(current, layer);
    }
    async function act(fn) {
        if (locked || !current) return;
        locked = true;
        el('feedback').textContent = '处理中…';
        try {
            const message = await fn();
            el('feedback').textContent = message || '';
        } catch (error) {
            el('feedback').textContent = error.message;
        } finally {
            locked = false;
        }
    }
    function command(action, category = '常规', station = el('station').value, address = '') {
        act(async () => {
            state = await call('/course/ops/command', {
                robot: current.id,
                action,
                category,
                station,
                address,
            });
            await refresh();
            repaint();
            if (tool === 'journal' || tool === 'backtrack') focus();
            if (action === 'dispatch') return category + ' · ' + station + ' 已加入任务';
        });
    }
    function init() {
        for (const p of catalog.stations) stations.set(p.name, p);
        ['station', 'from', 'to', 'filter'].forEach((id) => {
            if (id === 'filter') el(id).add(new Option('全部站点', ''));
            for (const name of stations.keys()) el(id).add(new Option(name, name));
        });
        el('from').value = '图书馆';
        el('to').value = '第二教学楼';
        el('station').onchange = repaint;
        directory();
        panels.forEach((panel, i) => {
            const tab = document.createElement('button');
            tab.textContent = names[i];
            tab.setAttribute('aria-pressed', String(panel.id === tool));
            tab.onclick = () => {
                tool = panel.id;
                campusView.showMap(
                    ['journal', 'backtrack', 'space', 'collision', 'plan', 'power'].includes(
                        tool
                    )
                );
                panels.forEach((p) => {
                    p.hidden = p !== panel;
                });
                for (const btn of el('tools').children)
                    btn.setAttribute('aria-pressed', String(tab === btn));
                el('feedback').textContent = '';
                panel.parentElement.scrollTop = 0;
                repaint();
                if (current) focus();
            };
            el('tools').append(tab);
        });
        for (const b of document.querySelectorAll('[data-category]'))
            b.onclick = () => command('dispatch', b.dataset.category);
        for (const b of document.querySelectorAll('[data-cmd]'))
            b.onclick = () => command(b.dataset.cmd);
        el('send-space').onclick = () =>
            command('dispatch', '常规', chosen[2], el('address').textContent);
        const range = el('edge-count');
        range.max = catalog.network.length;
        range.value = range.max;
        range.oninput = repaint;
        el('less').onclick = () => {
            range.stepDown();
            repaint();
        };
        el('more').onclick = () => {
            range.stepUp();
            repaint();
        };
        el('all-edges').onclick = () => {
            range.value = range.max;
            repaint();
        };
        const clearPlan = () => {
            route = null;
            el('stats').textContent = '';
            repaint();
        };
        for (const id of ['from', 'to', 'factor']) el(id).onchange = clearPlan;
        function plan(apply) {
            act(async () => {
                if (el('from').value === el('to').value) throw Error('请选择不同的起点与终点');
                if (apply && state.robots[current.id].returning) throw Error('请先终止返航');
                const robot = current.id;
                const args = {
                    stations: [el('from').value, el('to').value],
                    factor: Number(el('factor').value),
                };
                if (apply) args.robot_id = robot;
                route = await call('/api/navigation/global', args);
                const { weighted: w, shortest: s } = route;
                el('stats').textContent = [
                    `距离优先　${s.meters} 米 · 代价 ${s.score}`,
                    `综合路线　${w.meters} 米 · 代价 ${w.score}`,
                    `最小堆 · 入堆 ${w.stats.pushes} / 出堆 ${w.stats.pops}`,
                    `峰值 ${w.stats.peak} · 哈希判重命中 ${w.stats.duplicate_hits}`,
                ].join('\n');
                repaint();
                focus();
                return apply ? robot + ' 已出发，先前往起点' : '仅预览，两条路线可能重合';
            });
        }
        el('compare').onclick = () => plan(false);
        el('apply').onclick = () => plan(true);
        const now = new Date();
        const local = (ms) =>
            new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
        el('since').value = local(now.getTime() - 86400000);
        el('until').value = local(now.getTime() + 3600000);
        el('lookup').onclick = () =>
            act(async () => {
                const start = Date.parse(el('since').value),
                    end = Date.parse(el('until').value);
                if (!(end > start)) throw Error('请选择有效时间区间');
                const result = await call(
                    '/api/navigation/history?' +
                        new URLSearchParams({ start, end, station: el('filter').value })
                );
                el('records').textContent = [
                    `命中 ${result.rows.length}${result.more ? '＋' : ''} 条`,
                    ...result.plan,
                    ...result.rows.map(
                        (row) => `${clock(row.at_ms)} · ${row.robot} · ${row.station}`
                    ),
                ].join('\n');
            });
    }
    async function load() {
        if (!catalog) {
            catalog = await call('/course/ops/catalog');
            init();
        }
        state = await call('/course/ops/state');
    }
    return { attach, draw, load, scale, home: (id) => state?.robots[id]?.returning };
})();
