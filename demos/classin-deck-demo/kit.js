/* classin-deck · kit.js — 「一拍一屏」网页演示内核 + 讲台工具箱（通用，不含单套稿件内容）
   用法：index.html 里放 <div id="stage">…</div>，依次引入 content.js / kit.js / main.js；
   main.js 调 Stage.open({ id, name, tone, content: window.DECK, beats, onBeat, files, extra })。
   beats 每一拍写 { t: 标题, n: 讲稿, r: 版式规则, tone }。
   画面元素写 data-b="0"、"1-3"、"2,5"、"4+"，到那一拍自动加 .on；写 data-c="封面.标题" 从 content 取值。
   快捷键：→/空格 下一拍，← 上一拍，F 全屏；工具箱 L 激光笔、D 粉笔、S 聚光灯、Z 放大、B 黑屏、O 总览、P 演讲者视图。
   调字工具：Stage.count(el, 目标值) 数字滚动；Stage.tabs(root) 切页签；Stage.late(秒) 延迟入场。
   可选：Stage.open 传 edit:true 才出现「E 改字 / 下载单文件」面板；默认关闭（改字走 content.js）。 */
(() => {
  'use strict';
  const Stage = window.Stage = {};
  const $ = (tag, cls = '', html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
  const inline = window.__FILES__ || {};
  Stage.file = p => inline[p] || p;
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  Stage.html = s => esc(s).replace(/\n/g, '<br>').replace(/\*(.+?)\*/g, '<em>$1</em>');

  /* ---------- 内容：content.js 是原稿，改过的字存在本机浏览器 ---------- */
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  const kin = (o, v) => !isObj(o) || !isObj(v) || (o.版 === v.版 && Object.keys(v).every(k => k in o));
  const merge = (a, b) => {
    if (b === undefined) return a;
    if (Array.isArray(a)) return Array.isArray(b) ? b.map((v, i) => { const o = a[Math.min(i, a.length - 1)]; return kin(o, v) ? merge(o, v) : v; }) : a;
    if (isObj(a)) { if (!isObj(b)) return a; const o = {}; for (const k in a) o[k] = merge(a[k], b[k]); return o; }
    return typeof a === typeof b ? b : a;
  };
  const store = id => 'classin-deck:' + id;
  let data;
  Stage.content = (id, origin) => {
    let saved = window.__CONTENT__;
    if (!saved) try { saved = JSON.parse(localStorage.getItem(store(id))); } catch { saved = null; }
    data = saved ? merge(origin, saved) : structuredClone(origin);
    return data;
  };
  Stage.swap = v => { data = v; };

  /* ---------- 按拍显隐、字段绑定、逐字入场 ---------- */
  const inBeat = (rule, i) => String(rule).split(',').some(r => {
    r = r.trim();
    if (r.endsWith('+')) return i >= +r.slice(0, -1);
    const [a, b] = r.split('-');
    return b === undefined ? i === +a : i >= +a && i <= +b;
  });
  Stage.fill = (root = document) => {
    root.querySelectorAll('[data-c]').forEach(e => {
      const v = e.dataset.c.split('.').reduce((o, k) => o?.[k], data);
      if (v !== undefined) e.innerHTML = Stage.html(v);
    });
    root.querySelectorAll('.lift').forEach(Stage.split);
  };
  /* 逐字入场：保留换行和强调，英文和数字不拆开 */
  Stage.split = el => {
    if (el.dataset.split) return;
    el.dataset.split = 1;
    let k = 0;
    const walk = n => {
      for (const c of [...n.childNodes]) {
        if (c.nodeType !== 3) { if (c.nodeName !== 'BR') walk(c); continue; }
        const f = document.createDocumentFragment();
        for (const part of c.textContent.split(/([\w.%+:\-]+)/)) {
          const host = /^[\w.%+:\-]+$/.test(part) ? f.appendChild($('span', 'w')) : f;
          for (const ch of part) {
            if (ch === ' ') { host.append(' '); continue; }
            const s = $('span', 'ch');
            s.textContent = ch;
            s.style.setProperty('--k', k++);
            host.append(s);
          }
        }
        c.replaceWith(f);
      }
    };
    walk(el);
  };
  Stage.late = sec => {
    document.body.classList.toggle('st-late', sec > 0);
    document.body.style.setProperty('--late', (sec || 0) + 's');
  };

  /* ---------- 轻交互：数字滚动、页签切换 ---------- */
  /* el 的文本从 from 滚到 to（约 900ms），opt.fmt 可改格式（如 v => v + '%'） */
  Stage.count = (el, to, opt = {}) => {
    if (!el) return;
    const from = opt.from ?? 0, dur = opt.dur ?? 900, fmt = opt.fmt || (v => v.toLocaleString('zh-CN'));
    const t0 = performance.now();
    const tick = now => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(Math.round(from + (to - from) * e));
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  /* 页签：按钮写 data-tab="名字"，面板写 data-tabpanel="名字"；点按钮切 .hidden */
  Stage.tabs = (root = document) => {
    const buttons = [...root.querySelectorAll('[data-tab]')];
    const panels = [...root.querySelectorAll('[data-tabpanel]')];
    const show = name => {
      buttons.forEach(b => { b.setAttribute('aria-selected', b.dataset.tab === name); b.classList.toggle('on', b.dataset.tab === name); });
      panels.forEach(p => { p.hidden = p.dataset.tabpanel !== name; });
    };
    buttons.forEach(b => { b.type = 'button'; b.onclick = () => show(b.dataset.tab); });
    if (buttons[0]) show(buttons[0].dataset.tab);
  };

  /* ---------- Deck：1920×1080 等比缩放 + 翻页 ---------- */
  function Deck({ beats, onBeat }) {
    const W = 1920, H = 1080;
    const stage = document.getElementById('stage');
    let sb = 1, zk = 1, zoomCx = innerWidth / 2, zoomCy = innerHeight / 2;
    const paint = () => {
      if (zk === 1) { stage.style.transformOrigin = '50% 50%'; stage.style.transform = `translate(-50%,-50%) scale(${sb})`; return; }
      const ox = zoomCx - innerWidth / 2 + W / 2, oy = zoomCy - innerHeight / 2 + H / 2;
      stage.style.transformOrigin = `${ox}px ${oy}px`;
      stage.style.transform = `translate(-50%,-50%) scale(${sb * zk})`;
    };
    const fit = () => { sb = Math.min(innerWidth / W, innerHeight / H); paint(); };
    addEventListener('resize', fit); fit();

    const chrome = $('div', 'kit-chrome',
      `<div class="kit-prog"><i></i></div><span class="kit-count"></span>` +
      `<button class="kit-fs" type="button" aria-label="全屏（F）" title="全屏（F）">⛶</button>` +
      `<p class="kit-hint">→ 空格 下一拍　← 上一拍　O 总览　P 演讲者视图</p>` +
      `<button class="kit-zone kit-prev" type="button" aria-label="上一拍"></button>` +
      `<button class="kit-zone kit-next" type="button" aria-label="下一拍"></button>`);
    document.body.append(chrome);
    const barEl = chrome.querySelector('.kit-prog i'), count = chrome.querySelector('.kit-count');
    const toggleFs = () => {
      document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
    };
    chrome.querySelector('.kit-fs').onclick = e => { e.currentTarget.blur(); toggleFs(); };
    chrome.querySelector('.kit-prev').onclick = () => deck.prev();
    chrome.querySelector('.kit-next').onclick = () => deck.next();

    let i = -1;
    const go = n => {
      n = Math.max(0, Math.min(beats.length - 1, n | 0));
      if (!beats.length || n === i) return;
      const d = i < 0 ? 0 : n > i ? 1 : -1;
      i = n;
      barEl.style.width = ((i + 1) / beats.length * 100) + '%';
      count.textContent = String(i + 1).padStart(2, '0') + ' / ' + String(beats.length).padStart(2, '0');
      if (location.hash.slice(1) !== String(i)) history.replaceState(null, '', '#' + i);
      document.body.dataset.beat = i;
      onBeat?.(i, d, beats[i]);
    };
    const deck = {
      go, next: () => go(i + 1), prev: () => go(i - 1),
      get index() { return i; },
      get zoom() { return zk; },
      setZoom(k, cx, cy) {
        zk = Math.max(1, Math.min(5, k));
        if (cx != null) { zoomCx = cx; zoomCy = cy; }
        paint();
      },
      toggleFs
    };

    addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t?.closest?.('input,textarea,select,[contenteditable]')) return;
      const k = e.key;
      if (['ArrowRight', 'ArrowDown', ' ', 'PageDown', 'Enter'].includes(k)) {
        if (t?.closest?.('button,a,summary,label')) return;
        e.preventDefault(); deck.next();
      } else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(k)) {
        e.preventDefault(); deck.prev();
      } else if (k === 'Home') { e.preventDefault(); go(0); }
      else if (k === 'End') { e.preventDefault(); go(beats.length - 1); }
      else if (k === 'f' || k === 'F') { toggleFs(); }
    });

    /* 触屏左右滑 */
    let tx = 0, ty = 0;
    addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') { tx = e.clientX; ty = e.clientY; } }, true);
    addEventListener('pointerup', e => {
      if (e.pointerType === 'mouse' || document.body.dataset.tool === 'chalk') return;
      const dx = e.clientX - tx, dy = e.clientY - ty;
      if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) dx < 0 ? deck.next() : deck.prev();
    }, true);

    /* 鼠标动一下才露出页码与提示 */
    let awake;
    addEventListener('pointermove', () => {
      document.body.classList.add('kit-awake');
      clearTimeout(awake);
      awake = setTimeout(() => document.body.classList.remove('kit-awake'), 1800);
    }, { passive: true });
    return deck;
  }

  /* ---------- 规范标注 G：12 栏 + 安全边距 + 本拍规则 ---------- */
  Stage.rule = beats => {
    let el, cssAdded = false;
    const css = '.rule{position:absolute;inset:0;z-index:40;pointer-events:none}.rule i{position:absolute;top:84px;bottom:64px;background:#2ee06614;box-shadow:inset 1px 0 #2ee06666,inset -1px 0 #2ee06666}.rule b{position:absolute;left:120px;right:120px;top:84px;bottom:64px;box-shadow:0 0 0 1px #2ee066}.rule p{position:absolute;left:50%;top:22px;translate:-50% 0;margin:0!important;white-space:nowrap;padding:8px 20px;font:22px/1.5 var(--sans)!important;background:#2ee066;color:#01281c!important}';
    const turn = () => { if (el) el.querySelector('p').textContent = `${+document.body.dataset.beat + 1} · ${beats[+document.body.dataset.beat]?.r || ''}`; };
    new MutationObserver(turn).observe(document.body, { attributes: true, attributeFilter: ['data-beat'] });
    return ['rule', 'G', '规范标注', '<path d="M4 4h16v16H4zM9.3 4v16M14.7 4v16M4 9h16"/>', () => {
      if (el) { el.remove(); el = null; return false; }
      if (!cssAdded) { const s = $('style'); s.textContent = css; document.head.append(s); cssAdded = true; }
      el = $('div', 'rule');
      const w = (1680 - 11 * 32) / 12;
      el.innerHTML = '<b></b>' + Array.from({ length: 12 }, (_, n) => `<i style="left:${120 + n * (w + 32)}px;width:${w}px"></i>`).join('') + '<p></p>';
      document.getElementById('stage').append(el);
      turn();
      return true;
    }];
  };

  /* ---------- 讲台工具箱 ---------- */
  const I = {
    laser: '<path d="M4 20 15 9m2-5v3m4 1h-3m1-5-2 2m3 6-2-2"/>',
    chalk: '<path d="m4 20 1-5L16 4l4 4L9 19zM13 7l4 4"/>',
    spot: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4m0-12.8L17 7M7 17l-1.4 1.4"/>',
    zoom: '<circle cx="11" cy="11" r="7"/><path d="m21 21-5-5M8 11h6m-3-3v6"/>',
    black: '<rect x="3" y="5" width="18" height="13" rx="2" fill="currentColor"/><path d="M8 21h8"/>',
    grid: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',
    speaker: '<path d="M3 5h18v11H3zM12 16v4m-4 0h8M7 9h6m-6 3h4"/>',
    edit: '<path d="M4 6h16M4 12h10M4 18h7m5 2 5-5-2-2-5 5v2z"/>'
  };
  const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;

  function kitTools(ctx) {
    const ui = $('div', 'st'), ink = $('canvas', 'st-ink'), spot = $('div', 'st-spot'), black = $('div', 'st-black');
    ui.append(ink, spot, black); document.body.append(ui);
    const LIST = [['laser', 'L', '激光笔'], ['chalk', 'D', '粉笔'], ['spot', 'S', '聚光灯'], ['zoom', 'Z', '放大'], ['black', 'B', '黑屏'], 0, ['grid', 'O', '总览'], ['speaker', 'P', '演讲者视图'], ...(ctx.extra.length ? [0, ...ctx.extra] : []), ...(ctx.edit ? [0, ['edit', 'E', '改内容']] : [])];
    const bar = $('div', 'st-bar'); bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', '讲台工具');
    const btn = {};
    for (const t of LIST) {
      if (!t) { bar.append($('i')); continue; }
      const b = btn[t[0]] = $('button', '', (t[3] ? `<svg viewBox="0 0 24 24" aria-hidden="true">${t[3]}</svg>` : svg(t[0])) + `<span>${t[2]}<kbd>${t[1]}</kbd></span>`);
      b.type = 'button';
      b.setAttribute('aria-label', `${t[2]}（${t[1]}）`);
      b.onclick = () => { run(t[0]); b.blur(); };
      bar.append(b);
    }
    document.body.append(bar);

    let mode = '', px = innerWidth / 2, py = innerHeight / 2;
    const g = ink.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
    let strokes = [], cur = null, chalkColor = 0;
    const COLORS = { dark: ['#fdfdf4', '#ffe27a', '#7df5a5'], light: ['#013a28', '#d9552b', '#0b7bd0'] };
    const colorNow = () => COLORS[document.body.dataset.tone === 'light' ? 'light' : 'dark'][chalkColor];
    const redraw = () => { g.clearRect(0, 0, innerWidth, innerHeight); for (const s of strokes) for (let i = 1; i < s.p.length; i++) chalkSeg(s.p[i - 1], s.p[i], s.c); };
    const size = () => { const keep = ink.width ? ink.toDataURL() : 0; ink.width = innerWidth * dpr; ink.height = innerHeight * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0); if (keep && strokes.length) redraw(); };
    addEventListener('resize', size); size();

    function setMode(m) {
      mode = mode === m ? '' : m;
      document.body.dataset.tool = mode;
      for (const k of ['laser', 'chalk', 'spot', 'zoom', 'black']) btn[k].setAttribute('aria-pressed', mode === k);
      ink.classList.toggle('live', mode === 'chalk');
      spot.classList.toggle('on', mode === 'spot');
      black.classList.toggle('on', mode === 'black');
      palette.hidden = mode !== 'chalk';
      if (mode === 'laser') trail();
      if (mode === 'spot') light();
      ctx.deck.setZoom(mode === 'zoom' ? 2 : 1, px, py);
    }
    let rad = 170;
    const light = () => { spot.style.background = `radial-gradient(circle at ${px}px ${py}px,transparent ${rad}px,#000c ${rad + 3}px)`; };
    let pts = [], running = false;
    const trail = () => {
      if (running) return;
      running = true;
      const f = () => {
        const now = performance.now();
        pts = pts.filter(p => now - p[2] < 420);
        if (mode !== 'laser') { running = false; pts = []; redraw(); return; }
        redraw();
        g.save(); g.lineCap = 'round'; g.globalCompositeOperation = 'lighter';
        for (let i = 1; i < pts.length; i++) {
          const k = 1 - (now - pts[i][2]) / 420;
          g.strokeStyle = `rgba(46,224,102,${.75 * k})`;
          g.lineWidth = 2 + 9 * k;
          g.shadowColor = '#2ee066'; g.shadowBlur = 22;
          g.beginPath(); g.moveTo(pts[i - 1][0], pts[i - 1][1]); g.lineTo(pts[i][0], pts[i][1]); g.stroke();
        }
        g.fillStyle = '#eafff0'; g.shadowBlur = 26;
        g.beginPath(); g.arc(px, py, 6, 0, 7); g.fill();
        g.restore();
        requestAnimationFrame(f);
      };
      f();
    };
    const chalkSeg = (a, b, c) => {
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, d / 1.6 | 0);
      g.fillStyle = c;
      for (let i = 0; i < n; i++) {
        const t = i / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
        for (let k = 0; k < 7; k++) {
          const s = Math.sin((x * 12.9898 + y * 78.233 + k * 37.7)) * 43758.5453, r = s - Math.floor(s);
          const s2 = Math.sin(x * 39.3 + y * 11.1 + k * 17.3) * 24634.6345, r2 = s2 - Math.floor(s2);
          g.globalAlpha = .18 + .5 * r;
          g.fillRect(x + (r - .5) * 7, y + (r2 - .5) * 7, 1.5, 1.5);
        }
      }
      g.globalAlpha = 1;
    };
    const wipe = () => { if (!strokes.length) return; ink.classList.add('wipe'); setTimeout(() => { strokes = []; redraw(); ink.classList.remove('wipe'); }, 380); };
    ink.addEventListener('pointerdown', e => { if (mode !== 'chalk') return; cur = { c: colorNow(), p: [[e.clientX, e.clientY]] }; strokes.push(cur); ink.setPointerCapture(e.pointerId); });
    ink.addEventListener('pointermove', e => { if (!cur) return; const q = [e.clientX, e.clientY]; chalkSeg(cur.p.at(-1), q, cur.c); cur.p.push(q); });
    ink.addEventListener('pointerup', () => cur = null);
    const palette = $('div', 'st-pal'); palette.hidden = true;
    for (let i = 0; i < 3; i++) { const b = $('button', 'c' + i); b.type = 'button'; b.setAttribute('aria-label', '粉笔颜色 ' + (i + 1)); b.onclick = () => { chalkColor = i; pal(); }; palette.append(b); }
    const clear = $('button', 'clr', '擦掉 C'); clear.type = 'button'; clear.onclick = wipe; palette.append(clear);
    bar.append(palette);
    const pal = () => [...palette.children].slice(0, 3).forEach((b, i) => { b.style.background = COLORS[document.body.dataset.tone === 'light' ? 'light' : 'dark'][i]; b.setAttribute('aria-pressed', i === chalkColor); });
    pal();

    let seen = 0;
    addEventListener('pointermove', e => {
      px = e.clientX; py = e.clientY;
      seen ||= performance.now();
      bar.classList.toggle('near', e.clientY > innerHeight - 130 || performance.now() - seen < 2500);
      if (mode === 'laser') pts.push([px, py, performance.now()]);
      if (mode === 'spot') light();
      if (mode === 'zoom') ctx.deck.setZoom(ctx.deck.zoom, px, py);
    }, { passive: true });
    addEventListener('wheel', e => {
      if (mode === 'spot') { rad = Math.max(70, Math.min(520, rad - e.deltaY * .4)); light(); }
      if (mode === 'zoom') ctx.deck.setZoom(ctx.deck.zoom * (e.deltaY < 0 ? 1.08 : .926), px, py);
    }, { passive: true });

    /* 总览 */
    let over;
    const overview = () => {
      if (over) { over.remove(); over = null; return; }
      over = $('div', 'st-over');
      over.innerHTML = `<div class="st-cards">${ctx.beats.map((b, i) => `<button type="button" data-i="${i}" ${i === ctx.deck.index ? 'aria-current="true"' : ''}>${b.img || (ctx.thumbs && !window.__FILES__) ? `<img src="${b.img || `thumbs/${i}.webp`}" alt="" onerror="this.remove()">` : ''}<span><b>${i + 1}</b>${esc(b.t || '')}</span></button>`).join('')}</div>`;
      over.onclick = e => { const b = e.target.closest('button'); if (b) { ctx.deck.go(+b.dataset.i); overview(); } };
      document.body.append(over);
      over.querySelector('[aria-current]')?.focus();
    };

    /* 演讲者视图：另开一个窗口，拖到自己的屏幕上 */
    let pw, t0 = 0, tick, syncSpeaker = null;
    const mmss = s => `${String(s / 60 | 0).padStart(2, '0')}:${String(s % 60 | 0).padStart(2, '0')}`;
    const speaker = () => {
      if (pw && !pw.closed) { pw.focus(); return; }
      pw = open('', 'classin-speaker', 'width=1080,height=720');
      if (!pw) return toast('浏览器拦住了新窗口，允许弹出窗口后再按 P');
      t0 = performance.now();
      const thumbBase = new URL('thumbs/', location.href).href;
      pw.document.write(`<!doctype html><meta charset="utf-8"><title>演讲者 · ${esc(ctx.name)}</title><style>*{box-sizing:border-box}body{margin:0;background:#0c1512;color:#eef4ee;font:16px/1.6 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;height:100vh;display:grid;grid-template:64px 1fr 76px/1.15fr 1fr;gap:0 28px;padding:0 28px}header{grid-column:1/3;display:flex;align-items:center;gap:22px;border-bottom:1px solid #ffffff1c}header b{font-size:17px}time{font:600 30px/1 ui-monospace,Menlo,monospace;color:#2ee066}header i{margin-left:auto;font-style:normal;opacity:.6}button{font:inherit;color:inherit;background:#ffffff14;border:0;border-radius:12px;padding:10px 22px;cursor:pointer}button:hover{background:#ffffff26}button:focus-visible{outline:2px solid #2ee066}section{padding:22px 0;overflow:auto}h2{margin:0 0 12px;font-size:30px;line-height:1.3}p{font-size:22px;line-height:1.75;white-space:pre-wrap;margin:0;color:#dfe9e1}img{width:100%;border-radius:12px;display:block;background:#000;aspect-ratio:16/9;object-fit:cover}small{display:block;margin:0 0 8px;color:#8fa79a;font-size:14px}.next{margin-top:20px}footer{grid-column:1/3;display:flex;gap:12px;align-items:center;border-top:1px solid #ffffff1c}footer .go{background:#2ee066;color:#01281c;font-weight:700;margin-left:auto;padding:12px 40px}</style><header><b>${esc(ctx.name)}</b><time>00:00</time><button id="rs">重新计时</button><i id="pg"></i></header><section><h2 id="h"></h2><p id="n"></p></section><section><small>现在</small><img id="a" alt=""><div class="next"><small id="nl">下一拍</small><img id="b" alt=""></div></section><footer><button id="pv">← 上一拍</button><button id="nx" class="go">下一拍 →</button></footer>`);
      pw.document.close();
      const q = i => pw.document.getElementById(i);
      q('pv').onclick = () => ctx.deck.prev();
      q('nx').onclick = () => ctx.deck.next();
      q('rs').onclick = () => t0 = performance.now();
      q('a').onerror = () => q('a').style.visibility = 'hidden';
      q('b').onerror = () => q('b').style.visibility = 'hidden';
      pw.addEventListener('keydown', e => {
        if (['ArrowRight', ' ', 'PageDown', 'Enter'].includes(e.key)) { e.preventDefault(); ctx.deck.next(); }
        if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); ctx.deck.prev(); }
      });
      const sync = i => {
        if (!pw || pw.closed) return;
        const b = ctx.beats[i], n = ctx.beats[i + 1];
        q('h').textContent = b.t || '';
        q('n').textContent = b.n || '';
        q('pg').textContent = `${i + 1} / ${ctx.beats.length}`;
        const put = (im, k) => {
          im.style.visibility = k < ctx.beats.length && (ctx.thumbs || ctx.beats[k].img) ? 'visible' : 'hidden';
          if (k < ctx.beats.length) im.src = ctx.beats[k].img || thumbBase + k + '.webp';
        };
        put(q('a'), i); put(q('b'), i + 1);
        q('nl').textContent = n ? '下一拍 · ' + (n.t || '') : '最后一拍';
      };
      const tickTimer = setInterval(() => {
        if (!pw || pw.closed) return clearInterval(tickTimer);
        pw.document.querySelector('time').textContent = mmss((performance.now() - t0) / 1000);
      }, 500);
      setTimeout(() => tickTimer, 0);
      syncSpeaker = sync;
      sync(ctx.deck.index);
    };

    /* 改内容：表单由 content.js 自动生成，字段名就是表单标签 */
    let panel;
    const editor = () => {
      if (panel) { panel.remove(); panel = null; document.body.classList.remove('st-editing'); return; }
      if (!data) return toast('这份稿子没有 content.js，不能改字');
      panel = $('aside', 'st-edit'); panel.setAttribute('aria-label', '改内容');
      document.body.classList.add('st-editing');
      const form = $('form'), draft = structuredClone(data);
      const field = (host, key, obj, k) => {
        const v = obj[k];
        if (typeof v === 'string' || typeof v === 'number') {
          const l = $('label', '', `<span>${esc(key)}</span>`), long = String(v).length > 22 || String(v).includes('\n');
          const i = $(long ? 'textarea' : 'input');
          if (long) i.rows = Math.min(6, Math.ceil(String(v).length / 20) + (String(v).match(/\n/g) || []).length);
          if (typeof v === 'number') { i.type = 'number'; i.step = 'any'; }
          i.value = v;
          i.oninput = () => { obj[k] = typeof v === 'number' ? +i.value || 0 : i.value; save.disabled = false; };
          l.append(i); host.append(l); return;
        }
        if (v && typeof v === 'object') {
          const fs = $('fieldset'), lg = $('legend', '', esc(key)); fs.append(lg); host.append(fs);
          if (Array.isArray(v)) {
            const paint = () => {
              fs.replaceChildren(lg);
              v.forEach((_, n) => {
                const row = $('div', 'row'); field(row, String(n + 1), v, n);
                if (ctx.grow.includes(key) && v.length > 1) { const x = $('button', 'x', '×'); x.type = 'button'; x.setAttribute('aria-label', '删掉这一条'); x.onclick = () => { v.splice(n, 1); save.disabled = false; paint(); }; row.append(x); }
                fs.append(row);
              });
              if (ctx.grow.includes(key)) { const a = $('button', 'add', '＋ 加一条'); a.type = 'button'; a.onclick = () => { v.push(structuredClone(v.at(-1))); save.disabled = false; paint(); }; fs.append(a); }
            };
            paint();
          } else for (const n in v) field(fs, n, v, n);
        }
      };
      for (const k in draft) if (k !== '版') field(form, k, draft, k);
      const foot = $('footer'), save = $('button', 'pri', '放到画面上'), undo = $('button', '', '恢复原稿'), down = $('button', '', '下载单文件');
      save.type = 'submit'; save.disabled = true; undo.type = down.type = 'button';
      foot.append(save, down, undo);
      form.onsubmit = e => {
        e.preventDefault();
        try { localStorage.setItem(store(ctx.id), JSON.stringify(draft)); } catch { return toast('本机浏览器不允许保存，改用「下载单文件」'); }
        window.__CONTENT__ = undefined;
        location.reload();
      };
      undo.onclick = () => { localStorage.removeItem(store(ctx.id)); location.reload(); };
      down.onclick = async () => {
        down.disabled = true; down.textContent = '正在打包…';
        try { await pack(draft); down.textContent = '已下载'; }
        catch (err) { console.error(err); down.textContent = '打包没成功，再点一次'; }
        setTimeout(() => { down.disabled = false; down.textContent = '下载单文件'; }, 2400);
      };
      const head = $('header', '', `<b>${esc(ctx.name)}</b>`), close = $('button', '', '×');
      close.type = 'button'; close.setAttribute('aria-label', '收起'); close.onclick = editor;
      head.append(close);
      form.append(foot); panel.append(head, form); document.body.append(panel);
    };

    /* 导出单文件：样式、脚本、图片全部嵌进一个 HTML（需经 http(s) 打开） */
    const MIME = { m4a: 'audio/mp4', mp3: 'audio/mpeg', mp4: 'video/mp4', webm: 'video/webm', svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', woff2: 'font/woff2' };
    const b64 = async url => {
      const r = await fetch(url); if (!r.ok) throw Error(url);
      const bl = await r.blob(), t = MIME[new URL(url, location.href).pathname.split('.').pop().toLowerCase()];
      return new Promise(ok => { const f = new FileReader(); f.onload = () => ok(t ? f.result.replace(/^data:[^;,]*/, 'data:' + t) : f.result); f.readAsDataURL(bl); });
    };
    const replaceAsync = async (s, re, fn) => { const jobs = []; s.replace(re, (...a) => { jobs.push(fn(...a)); return ''; }); const out = await Promise.all(jobs); return s.replace(re, () => out.shift()); };
    const cssIn = async href => {
      let css = await (await fetch(href)).text(); const here = new URL(href, location.href);
      for (const m of [...css.matchAll(/@import\s+(?:url\()?["']?([^"')]+)["']?\)?;/g)]) css = css.replace(m[0], await cssIn(new URL(m[1], here).href));
      css = await replaceAsync(css, /url\(\s*["']?(?!data:|#)([^"')]+)["']?\s*\)/g, async (whole, u) => `url(${await b64(new URL(u, here).href)})`);
      return css;
    };
    async function pack(content) {
      if (location.protocol === 'file:') throw Error('请用本地服务器打开后再导出，或运行 scripts/pack.py');
      const doc = new DOMParser().parseFromString(await (await fetch(location.pathname)).text(), 'text/html');
      for (const l of [...doc.querySelectorAll('link[rel=stylesheet]')]) { const s = doc.createElement('style'); s.textContent = await cssIn(new URL(l.getAttribute('href'), location.href).href); l.replaceWith(s); }
      for (const im of [...doc.querySelectorAll('img[src]')]) if (!im.getAttribute('src').startsWith('data:')) im.setAttribute('src', await b64(new URL(im.getAttribute('src'), location.href).href));
      for (const s of [...doc.querySelectorAll('script[src]')]) { const n = doc.createElement('script'); n.textContent = (await (await fetch(new URL(s.getAttribute('src'), location.href).href)).text()).replace(/<\/script/gi, '<\\/script'); s.replaceWith(n); }
      const first = doc.createElement('script');
      first.textContent = `window.__CONTENT__=${JSON.stringify(content).replace(/</g, '\\u003c')};window.__FILES__={};`;
      doc.body.prepend(first);
      const url = URL.createObjectURL(new Blob(['<!doctype html>\n' + doc.documentElement.outerHTML], { type: 'text/html' }));
      const a = $('a'); a.href = url; a.download = `${ctx.name || 'deck'}.html`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    Stage.pack = pack;

    let tt;
    const toast = s => {
      document.querySelector('.st-toast')?.remove();
      const t = $('div', 'st-toast', esc(s)); t.setAttribute('role', 'status');
      document.body.append(t);
      clearTimeout(tt); tt = setTimeout(() => t.remove(), 3200);
    };
    Stage.toast = toast;

    const run = k => ({
      ...Object.fromEntries(ctx.extra.map(t => [t[0], () => btn[t[0]].setAttribute('aria-pressed', !!t[4]())])),
      grid: overview, speaker, edit: editor
    }[k] || (() => setMode(k)))();

    const KEY = Object.fromEntries(LIST.filter(Boolean).map(t => [t[1].toLowerCase(), t[0]]));
    addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.target?.closest?.('input,textarea,select,[contenteditable]')) return;
      const k = e.key.toLowerCase();
      if (k === 'escape') { if (over) overview(); else if (mode) setMode(mode); else if (panel) editor(); return; }
      if (mode === 'black' && k !== 'b') { setMode('black'); return; }
      if (mode === 'chalk') { if (k === 'c') return wipe(); if ('123'.includes(k)) { chalkColor = +k - 1; pal(); return; } }
      if (KEY[k]) { e.preventDefault(); run(KEY[k]); }
    });

    return { turn(i) { wipe(); if (mode === 'zoom') setMode('zoom'); if (mode === 'spot') light(); pal(); if (pw && !pw.closed) syncSpeaker?.(i); } };
  }

  /* ---------- Stage.open ---------- */
  Stage.open = opt => {
    const { id, name, beats, onBeat, tone = 'dark', files = [], grow = [], thumbs = true, extra = [], content, edit = false } = opt;
    document.body.dataset.tone = tone;
    document.body.classList.add('st-on');
    if (content) { Stage.content(id, content); Stage.fill(); }
    const marks = () => [...document.querySelectorAll('[data-b]')];
    let tools, deck;
    const apply = (i, d, b) => {
      marks().forEach(e => {
        const on = inBeat(e.dataset.b, i);
        if (on !== e.classList.contains('on')) { e.classList.toggle('on', on); e.classList.toggle('off', !on && d !== 0); }
      });
      document.body.dataset.tone = b.tone || tone;
      onBeat?.(i, d, b);
      tools?.turn(i);
    };
    tools = kitTools({ id, name, beats, files, grow, thumbs, extra, edit, get deck() { return deck; } });
    deck = Deck({ beats, onBeat: apply });
    Stage.deck = deck;
    const start = parseInt(location.hash.slice(1), 10);
    deck.go(Number.isFinite(start) ? start : 0);
    addEventListener('hashchange', () => { const n = parseInt(location.hash.slice(1), 10); if (Number.isFinite(n)) deck.go(n); });
    /* 左右两侧是翻页区。下面正好有按钮，或者画面里有能抓的东西（body 的 data-hand 不为 0），就先让给它 */
    const zones = document.querySelectorAll('.kit-zone');
    addEventListener('pointermove', e => {
      const x = e.clientX / innerWidth;
      const give = (x < .125 || x > .875) && (+document.body.dataset.hand > 0 || document.elementsFromPoint(e.clientX, e.clientY).some(n => !n.closest('.kit-zone') && n.closest('button,a,input,label,summary,[data-grab]')));
      zones.forEach(z => z.style.pointerEvents = give ? 'none' : '');
    }, { passive: true });
    return deck;
  };
})();