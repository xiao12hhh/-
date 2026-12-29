(() => {
    const origin = 'http://127.0.0.1:18750';
    const lab = document.getElementById('algorithms');
    const scene = document.getElementById('scene');
    const notice = document.getElementById('notice');
    const links = [...document.querySelectorAll('.workspace a')];
    let timeout;
    function connect() {
        notice.textContent = '正在连接仓颉实验服务…';
        lab.src = origin + '/?embedded';
        timeout = setTimeout(() => {
            notice.textContent = '未连接到算法服务，请启动七算法实验服务后重试。';
            const retry = document.createElement('button');
            retry.textContent = '重新连接';
            retry.onclick = connect;
            notice.append(retry);
        }, 5000);
    }
    window.addEventListener('message', (event) => {
        if (event.source === lab.contentWindow && event.origin === origin && event.data === 'lab-ready') {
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
        if (active.hash === '#campus' && !scene.src) {
            scene.src = '/';
        }
    }
    window.addEventListener('hashchange', switchPage);
    switchPage();
})();
