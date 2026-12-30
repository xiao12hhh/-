const campusView = (() => {
    const stage = document.getElementById('stage');
    const frame = document.getElementById('scene');
    const swap = document.getElementById('swap');
    const loading = document.getElementById('loading');
    const modes = [...document.querySelectorAll('[data-view]')];
    let id = 'SPOT-02',
        mode = 'near',
        ready = false;
    const button = (label) =>
        [...frame.contentDocument.querySelectorAll('button')].find(
            (b) => b.textContent.trim() === label
        );
    // Reuse the campus viewer's R / arrow camera controls without changing the campus project.
    function angle(side) {
        const doc = frame.contentDocument;
        function key(key) {
            doc.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
        }
        key('r');
        if (side) {
            for (let i = 0; i < 14; i++) key('ArrowDown');
            for (let i = 0; i < 17; i++) key('ArrowLeft');
        }
    }
    let preset;
    let cutaway = false;
    function updateBuildings() {
        if (!ready) return;
        const hidden = mode === 'near' && cutaway;
        const buildings = [...frame.contentDocument.querySelectorAll('.layers-menu label')]
            .find((l) => l.textContent.trim() === '建筑')
            ?.querySelector('input');
        if (buildings && buildings.checked === hidden) buildings.click();
        document.getElementById('wall-note').hidden = !hidden || !buildings;
    }
    function camera(view, side = false) {
        clearTimeout(preset);
        stage.dataset.mode = view;
        mode = view;
        updateBuildings();
        modes.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === mode)));
        if (!ready) return;
        const row = [...frame.contentDocument.querySelectorAll('.robot-row')].find((b) =>
            b.textContent.includes(id)
        );
        if (row && !row.classList.contains('selected')) row.click();
        requestAnimationFrame(() => {
            if (mode === 'wide') button('回到全景')?.click();
            if (mode === 'near') button('近距离第三人称')?.click();
            if (mode === 'eye') button('机器狗第一人称')?.click();
            if (mode !== 'wide') preset = setTimeout(() => angle(side && mode === 'near'), 140);
        });
    }
    function showMap(expand) {
        stage.classList.toggle('expanded', expand);
        swap.querySelector('span').textContent = expand ? '返回 3D' : '巡检地图';
    }
    const align = document.getElementById('align');
    align.onclick = () => camera(mode);
    const light = document.getElementById('day');
    light.onchange = () => button(light.value)?.click();
    const cinema = document.getElementById('cinema');
    function theater(on) {
        document.getElementById('patrol').classList.toggle('theater', on);
        cinema.setAttribute('aria-pressed', String(on));
    }
    cinema.onclick = () => theater(cinema.getAttribute('aria-pressed') !== 'true');
    const exit = (e) => {
        if (e.key === 'Escape') theater(false);
    };
    window.addEventListener('keydown', exit);
    swap.onclick = () => showMap(!stage.classList.contains('expanded'));
    modes.forEach((b) => (b.onclick = () => camera(b.dataset.view)));
    frame.onload = () => {
        if (!frame.getAttribute('src')) return;
        const doc = frame.contentDocument;
        doc.addEventListener('keydown', exit);
        const style = doc.createElement('style');
        style.textContent = `
            html,body,#root,.app,main,.stage,.scene-wrap{display:block!important;position:absolute!important;inset:0!important;width:100%!important;height:100%!important;max-height:none!important;min-height:0!important;min-width:0!important;margin:0!important;padding:0!important;border:0!important;border-radius:0!important;overflow:hidden!important}
            .app > :not(main),main > :not(.stage),.stage > :not(.scene-wrap),.scene-hint,.map-brand-chip,.map-compass,.map-status{display:none!important}
            .map-attribution{color:white!important;text-shadow:0 1px 3px black!important;opacity:1!important}
        `;
        doc.head.append(style);
        let attempts = 0;
        const check = setInterval(() => {
            if (doc.querySelector('canvas') && button('回到全景')) {
                clearInterval(check);
                loading.hidden = true;
                ready = true;
                light.onchange();
                const labels = [...doc.querySelectorAll('.layers-menu label')]
                    .find((l) => l.textContent.trim() === '地名标注')
                    ?.querySelector('input');
                if (labels?.checked) labels.click();
                const sync = new MutationObserver(() => {
                    const selected = doc.querySelector('.robot-row.selected');
                    const card = [...document.querySelectorAll('#fleet button')].find((el) =>
                        selected?.textContent.includes(el.querySelector('strong').textContent)
                    );
                    if (card && card.getAttribute('aria-pressed') !== 'true') card.click();
                });
                for (const row of doc.querySelectorAll('.robot-row'))
                    sync.observe(row, { attributes: true, attributeFilter: ['class'] });
                camera(mode, true);
            } else if (++attempts > 100) {
                clearInterval(check);
                loading.textContent = '3D 模型加载较慢，可先使用巡检地图';
                showMap(true);
            }
        }, 200);
    };
    return {
        showMap,
        proximity(distance) {
            // Hysteresis keeps the layer stable while walking alongside a wall.
            const next = distance < (cutaway ? 0.65 : 0.43);
            if (cutaway !== next) {
                cutaway = next;
                updateBuildings();
            }
        },
        start() {
            if (!frame.getAttribute('src')) frame.src = '/?m=robot&v=twin&cam=48,63,58,-8,0,-7';
        },
        select(robot) {
            id = robot;
            camera(mode === 'eye' ? 'eye' : 'near', true);
        },
    };
})();
(() => {
    const origin = 'http://127.0.0.1:18750';
    const lab = document.getElementById('algorithms');

    const notice = document.getElementById('notice');
    const links = [...document.querySelectorAll('.workspace a')];
    let timeout;
    function connect() {
        notice.textContent = '正在连接仓颉实验服务…';
        lab.src = origin + '/?embedded';
        timeout = setTimeout(() => {
            notice.textContent = '未连接到算法服务，请启动算法实验服务后重试。';
            const retry = document.createElement('button');
            retry.textContent = '重新连接';
            retry.onclick = connect;
            notice.append(retry);
        }, 5000);
    }
    window.addEventListener('message', (event) => {
        if (
            event.source === lab.contentWindow &&
            event.origin === origin &&
            event.data === 'lab-ready'
        ) {
            clearTimeout(timeout);
            notice.hidden = true;
            lab.hidden = false;
        }
    });
    function switchPage() {
        const active = links.find((link) => link.hash === location.hash) || links[1];
        for (const link of links) {
            document.getElementById(link.hash.slice(1)).hidden = active !== link;
            if (link === active) {
                link.setAttribute('aria-current', 'page');
            } else {
                link.removeAttribute('aria-current');
            }
        }
        document.title = active.textContent + ' · 数据结构实验室';
        if (active.hash === '#lab') {
            if (!lab.src) {
                connect();
            }
        } else if (lab.src) {
            lab.contentWindow.postMessage('pause', origin);
        }
        if (active.hash === '#patrol') campusView.start();
    }
    window.addEventListener('hashchange', switchPage);
    switchPage();
})();
