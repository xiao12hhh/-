// Compact line glyphs for the patrol instruments.
const instruments = (() => {
    const outlines = {
        mark: 'M2 18 7 5h14l-2 5H9l-3 8H2Zm8 0 2-5h5l-2 5Z',
        dog: 'M3 7h16l2 4H5L2 5M7 11l-3 5 3 4m4-9-2 5 2 3m6-8-3 5 3 4m4-9-2 5 2 3M11 7V4h4v3',
        lab: 'm8 6-6 6 6 6m8-12 6 6-6 6M14 3l-4 18',
        pin: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
        dispatch: 'M4 5h16M4 12h16M4 19h16M8 3v4m8 3v4m-7 3v4',
        journal: 'M5 3h14v18H5zM9 8h6M9 12h5M3 7h3M3 17h3',
        backtrack: 'M4 7h10a7 7 0 1 1 0 14H8M9 2 4 7l5 5',
        space: 'M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4',
        collision: 'M12 2a10 10 0 1 0 10 10M12 7a5 5 0 1 0 5 5M12 12l8-9',
        power: 'M13 2 4 14h7v8l9-12h-7z',
        plan: 'M7 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Zm0 0h9a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h13m-4-4 4 4-4 4',
        history: 'M3 11a9 9 0 1 1 2 7M3 4v7h6M12 7v6l4 2',
        focus: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
        eye: 'M1 12q11-16 22 0-11 16-22 0Zm14 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
        cube: 'm12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10',
        sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
        expand: 'M15 3h6v6m0-6-6 6M3 15v6h6m-6 0 6-6',
        link: 'M10 5H4v15h15v-6M13 3h8v8m0-8L10 14',
        play: 'M6 4v16l14-8Z',
        pause: 'M8 5v14m8-14v14',
        plus: 'M4 12h16M12 4v16',
        fire: 'M10 2c1 8-5 7-5 13a7 7 0 0 0 14 0q0-5-3-7l-2 5q2-6-4-11Z',
        alert: 'M12 2 1 21h22zM12 9v5m0 3v.2',
        pulse: 'M1 12h6l3-8 4 16 3-8h6',
    };
    function icon(key) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('class', 'ico');
        svg.setAttribute('aria-hidden', 'true');
        const line = document.createElementNS(svg.namespaceURI, 'path');
        line.setAttribute('d', outlines[key]);
        svg.append(line);
        return svg;
    }
    for (const slot of document.querySelectorAll('[data-icon]'))
        slot.replaceWith(icon(slot.dataset.icon));
    function row(parent, tag, text, cls = '') {
        const n = document.createElement(tag);
        n.textContent = text;
        n.className = cls;
        parent.append(n);
        return n;
    }
    function metrics(box, values) {
        box.replaceChildren();
        for (const [name, value] of values) {
            const tile = row(box, 'div', '');
            row(tile, 'small', name);
            row(tile, 'b', value);
        }
    }
    function bars(box, values) {
        box.replaceChildren();
        const max = Math.max(1, ...values.map((v) => v[1]));
        for (const [name, value] of values) {
            const r = row(box, 'div', '');
            row(r, 'small', name);
            row(r, 'b', value);
            row(r, 'i', '').style.width = (value / max) * 100 + '%';
        }
    }
    function stack(trip) {
        const box = document.getElementById('stack');
        box.replaceChildren();
        row(box, 'b', '栈深 ' + trip.stack + '　已弹出 ' + trip.popped);
        const list = trip.trace.slice(-5).reverse();
        list.forEach(([x, z], i) =>
            row(
                box,
                'div',
                (i ? '#' + (trip.stack - i) : '栈顶') +
                    '　' +
                    x.toFixed(2) +
                    ' , ' +
                    z.toFixed(2)
            )
        );
        if (!list.length) row(box, 'p', '开始移动后，这里会逐步压入坐标。');
    }
    return { icon, row, metrics, bars, stack };
})();
