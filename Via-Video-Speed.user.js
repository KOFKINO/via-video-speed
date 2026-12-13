// ==UserScript==
// @name         Via 视频长按倍速
// @namespace    local.via.video.hold
// @version      1.0.0
// @description  播放时长按加速，松手恢复原速。点松手后出现的按钮设置倍速。
// @match        *://*/*
// @run-at       document-start
// @grant        GM_getValue
// @grant        GM_setValue
// ==/UserScript==

(function () {
  'use strict';
  const DEFAULT_SPEED = 3;  // 全局默认倍速，可改为 2、2.5、4 等。已保存的设置优先。
  const HOLD_MS = 320;      // 长按触发时间，单位毫秒
  const KEY = 'via.video.hold.speed.v1';
  const installed = Symbol.for(KEY);
  const valid = n => Number.isFinite(n) && n >= 1 && n <= 16;

  function install(w) {
    const d = w.document;
    if (d[installed]) return;
    d[installed] = true;
    let temp, current, ui, shadow, hideTimer, recent;
    const listen = (name, fn, passive = true) =>
      w.addEventListener(name, fn, {capture:true, passive});
    const shared = typeof GM_getValue === 'function' && typeof GM_setValue === 'function';
    function speed() {
      if (valid(temp)) return temp;
      let n;
      try { n = Number(shared ? GM_getValue(KEY,0) : w.localStorage.getItem(KEY)); } catch (_) {}
      return valid(n) ? n : valid(DEFAULT_SPEED) ? DEFAULT_SPEED : 3;
    }
    function persist(n) {
      temp = undefined;
      try {
        if (shared) GM_setValue(KEY,n);
        else w.localStorage.setItem(KEY,String(n));
        if (speed()===n) return shared ? '全局已保存 ' : '本站已保存 ';
      } catch (_) {}
      temp=n;
      return '仅本页生效 ';
    }

    // 每次触摸只查找手指下方的播放器，兼容动态加载、弹幕层和开放的 Shadow DOM。
    function pick(e, x, y) {
      const path = e.composedPath();
      if (path.includes(ui)) return null;
      const controls = 'input,textarea,select,[contenteditable="true"],[role=slider],[role=switch],[role=menuitem]';
      const stack = d.elementsFromPoint(x,y);
      const roots = new Set([d]);
      const videos = new Set();
      for (const el of path.concat(stack)) {
        if (el.localName === 'video') videos.add(el);
        if (el.shadowRoot) roots.add(el.shadowRoot);
        if (el.nodeType === 11) roots.add(el);
      }
      for (const root of roots) {
        if (root.elementsFromPoint) for (const el of root.elementsFromPoint(x,y)) {
          if (el.localName === 'video') videos.add(el);
          if (el.shadowRoot) roots.add(el.shadowRoot);
        }
        for (const v of root.querySelectorAll('video')) videos.add(v);
      }
      for (const v of videos) {
        if (v.paused || v.ended || !v.isConnected) continue;
        const r = v.getBoundingClientRect();
        if (x < r.left || x >= r.right || y < r.top || y >= r.bottom) continue;
        const style = w.getComputedStyle(v);
        if (style.visibility !== 'visible' || style.opacity === '0') continue;
        // 小控件留给播放器。允许覆盖整个视频的播放按钮接收长按。
        for (const el of path) {
          if (el === v) break;
          if (!el.matches || !el.matches(controls+',button,a[href],[role=button]')) continue;
          const b = el.getBoundingClientRect();
          if (el.matches(controls) ||
              b.width < r.width * .7 || b.height < r.height * .7) return null;
        }
        return v;
      }
      return null;
    }

    function close() {
      w.clearTimeout(hideTimer);
      if (ui) ui.remove();
      ui = shadow = null;
    }
    function add(parent, tag, label, action) {
      const el = d.createElement(tag);
      if (label) el.textContent = label;
      if (action) {
        el.type = 'button';
        el.onclick = ev => { ev.stopPropagation(); action(); };
      }
      parent.appendChild(el);
      return el;
    }
    function box(v, panel, interactive) {
      close();
      ui = d.createElement('div');
      ui.setAttribute('data-via-video-speed','');
      const r = v.getBoundingClientRect();
      const vv = w.visualViewport;
      const left = vv ? vv.offsetLeft : 0, top = vv ? vv.offsetTop : 0;
      const width = vv ? vv.width : w.innerWidth, height = vv ? vv.height : w.innerHeight;
      const x = panel ? left+width/2 : Math.min(left+width-78,Math.max(left+78,(r.left+r.right)/2));
      const y = panel ? top+height/2 : Math.max(top+6,Math.min(top+height-52,r.top+14));
      ui.style.cssText = 'all:initial!important;position:fixed!important;inset:auto!important;'+
        'margin:0!important;padding:0!important;border:0!important;background:transparent!important;'+
        'z-index:2147483647!important;color-scheme:dark!important;display:block!important;'+
        'width:max-content!important;height:auto!important;max-width:'+(width-14)+'px!important;'+
        'max-height:'+(height-12)+'px!important;overflow:auto!important;left:'+x+'px!important;top:'+y+
        'px!important;transform:translate(-50%,'+(panel?'-50%':'0')+')!important;pointer-events:'+
        (interactive?'auto':'none')+'!important;';
      shadow = ui.attachShadow({mode:'open'});
      add(shadow,'style',`
        *{box-sizing:border-box;font:500 15px/1.45 system-ui,sans-serif;color:#fff}
        section{background:rgba(18,23,33,.95);border-radius:21px;text-align:center;overflow:hidden}
        section.panel{width:min(304px,88vw);padding:16px;border:1px solid #536171;border-radius:16px}
        button,input{min-height:42px;border:0;border-radius:10px;background:#323c4b;padding:8px 12px;touch-action:manipulation}
        button:active{background:#466577}
        section:not(.panel)>button{background:transparent;padding:8px 18px}
        strong{display:block;padding:9px 17px;font-weight:700;color:#85f5d3}
        header{font-size:18px;font-weight:700}
        p{font-size:13px;color:#cbd5e1;margin:8px 0}
        div{display:flex;gap:6px;margin:10px 0}
        div>button{flex:1;padding:6px 2px}
        input{width:100%;font-size:18px;text-align:center;border:1px solid #758599}
        .save{color:#10261f;background:#85f5d3;font-weight:700}
      `);
      const section = add(shadow,'section');
      if (panel) section.className = 'panel';
      for (const name of ['click','touchstart','touchend','pointerdown','pointerup','keydown'])
        ui.addEventListener(name,e=>e.stopPropagation());
      const fs = d.fullscreenElement || d.webkitFullscreenElement;
      const pop = typeof ui.showPopover === 'function';
      if (pop) ui.setAttribute('popover','manual');
      (fs && fs.localName !== 'video' ? fs : d.documentElement).appendChild(ui);
      if (pop) try { ui.showPopover(); } catch (_) { ui.removeAttribute('popover'); }
      return section;
    }
    function badge(v, message, duration) {
      const b = box(v,false,false);
      add(b,'strong',message);
      if (duration) hideTimer = w.setTimeout(close,duration);
    }
    function settings(v) {
      const b = box(v,true,true);
      add(b,'header','长按倍速');
      add(b,'p','选择常用倍速或输入数字，保存后下次长按生效。');
      const row = add(b,'div');
      const field = add(b,'input');
      field.type = 'text';
      field.inputMode = 'decimal';
      field.value = String(speed());
      field.setAttribute('aria-label','长按倍速');
      for (const n of [1.5,2,2.5,3,4]) add(row,'button',n+'×',()=>{field.value=n;});
      const note = add(b,'p',(shared?'所有网站共用':'本站单独保存')+' · 范围 1～16 倍');
      const actions = add(b,'div');
      add(actions,'button','取消',close);
      add(actions,'button','用默认值',()=>{
        const n = valid(DEFAULT_SPEED) ? DEFAULT_SPEED : 3;
        badge(v,persist(n)+n+'×',1400);
      });
      function save() {
        const s = field.value.trim().replace(/[,，]/g,'.');
        const n = Number(s);
        if (!/^\d+(\.\d+)?$/.test(s) || !valid(n)) {
          note.textContent = '请输入 1～16 的数字，例如 2.75';
          return;
        }
        badge(v,persist(n)+n+'×',1500);
      }
      add(actions,'button','保存',save).className='save';
      field.onkeydown = e => {
        if (e.key==='Enter') save();
        if (e.key==='Escape') close();
      };
    }
    function offer(v, failed) {
      const b = box(v,false,true);
      add(b,'button',(failed?'倍速受限 · ':'')+'设置长按 '+speed()+'×',()=>settings(v));
      hideTimer = w.setTimeout(close,4000);
    }

    // 保存每次长按前的真实播放速度，所有退出路径共用恢复逻辑。
    function finish(show=false, failed=false) {
      const g = current;
      current = null;
      if (!g) return;
      w.removeEventListener('touchmove',move,true);
      w.clearTimeout(g.timer);
      if (!g.active) return;
      w.clearInterval(g.watch);
      g.v.removeEventListener('ratechange',g.guard);
      for (const name of ['pause','ended','emptied','error']) g.v.removeEventListener(name,cancel);
      try { g.v.playbackRate = g.before; } catch (_) {}
      close();
      if (show && g.v.isConnected) offer(g.v,failed);
    }
    function cancel() { finish(); }
    function start(g) {
      const v = g.v;
      if (current!==g || !v.isConnected || v.paused || v.ended || d.hidden) return cancel();
      g.rate = speed();
      g.active = true;
      let retries=0;
      // 有些播放器也会在长按时改速。限制重试次数以免与页面循环争抢。
      g.guard = () => {
        if (current!==g || Math.abs(v.playbackRate-g.rate)<0.00001) return;
        if (++retries>4) return finish(true,true);
        try { v.playbackRate=g.rate; } catch (_) { finish(true,true); }
      };
      v.addEventListener('ratechange',g.guard);
      for (const name of ['pause','ended','emptied','error']) v.addEventListener(name,cancel);
      g.watch = w.setInterval(()=>{if (!v.isConnected || v.paused || d.hidden) cancel();},450);
      try { v.playbackRate = g.rate; } catch (_) { return finish(true,true); }
      badge(v,'▶▶  '+g.rate+'×');
    }
    listen('touchstart',e=>{
      recent = null;
      cancel();
      if (e.touches.length!==1 || e.composedPath().includes(ui)) return;
      close();
      const t=e.touches[0], x=t.clientX, y=t.clientY;
      const v=pick(e,x,y);
      if (!v) return;
      const g=current={v,x,y,id:t.identifier,before:v.playbackRate,active:false};
      listen('touchmove',move,false);
      g.timer=w.setTimeout(()=>start(g),HOLD_MS);
    });
    function move(e) {
      const g=current;
      if (!g) return;
      const t=e.touches[0];
      if (e.touches.length!==1 || t.identifier!==g.id) return cancel();
      if (!g.active && Math.hypot(t.clientX-g.x,t.clientY-g.y)>14) return cancel();
      if (g.active && e.cancelable) e.preventDefault();
    }
    listen('touchend',e=>{
      const g=current;
      if (!g) return;
      if (g.active) {
        if (e.cancelable) e.preventDefault();
        const t=e.changedTouches[0];
        recent={x:t.clientX,y:t.clientY,until:Date.now()+500};
      }
      finish(true);
    },false);
    listen('click',e=>{
      if (!recent || Date.now()>recent.until || e.composedPath().includes(ui)) return;
      if (Math.hypot(e.clientX-recent.x,e.clientY-recent.y)<40) {
        e.preventDefault(); e.stopImmediatePropagation(); recent=null;
      }
    },false);
    for (const name of ['contextmenu','selectstart']) listen(name,e=>{
      if (!current || e.composedPath().includes(ui)) return;
      if (name==='contextmenu' && Math.hypot(e.clientX-current.x,e.clientY-current.y)>65) return;
      e.preventDefault(); e.stopImmediatePropagation();
    },false);
    listen('touchcancel',cancel);
    listen('blur',e=>{if (e.target===w) cancel();});
    for (const name of ['pagehide','visibilitychange','fullscreenchange','webkitfullscreenchange'])
      listen(name,()=>{cancel();close();});

    // 同源内嵌播放器可直接安装。跨源页面依赖浏览器在子页面单独注入。
    function frame(el) {
      if (!el || !/^(iframe|frame)$/.test(el.localName)) return;
      try { if (el.contentDocument) install(el.contentWindow); } catch (_) {}
    }
    d.addEventListener('load',e=>frame(e.target),true);
    for (const el of d.querySelectorAll('iframe,frame')) frame(el);
  }
  install(window);
})();
