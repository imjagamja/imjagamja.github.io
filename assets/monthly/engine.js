/* 월별 그림 엔진. pose()와 particle()은 시간·상태만 받는 순수 함수라 Reanimated 워클릿으로 그대로 옮길 수 있다.
   쓰는 값은 translate, rotate, skewX, scale, opacity뿐이다. */
const Garden = (() => {
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const out3 = x => 1 - (1 - clamp(x)) ** 3;
  // 살짝 지나쳤다가 돌아오는 등장 곡선
  const spring = x => x <= 0 ? 0 : 1 - Math.exp(-5.2 * x) * Math.cos(5.4 * x);
  const rnd = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
  /* 이번 달 실천한 날 n, 그 달의 날짜 수 days → 그림 상태
     f 풍성함, c 색(0 밑그림, 1 채색), z 한 달 완성 하늘.
     첫 미션과 마지막 하루에서만 크게 뛰고, 그 사이는 하루씩 고르게 차오른다. */
  const progress = (n, days) => n <= 0 ? { f: 0, c: 0, z: 0 } : n >= days ? { f: 1, c: 1, z: 1 }
    : { f: .32 + .5 * (n - 1) / Math.max(1, days - 2), c: 1, z: 0 };

  function pose(n, t, f, m, c = 1, z = 0) {
    // t: 달에 들어온 뒤 흐른 초, m: 움직임 세기 0~1
    let tx = 0, ty = 0, rot = n.turn || 0, skew = 0, sc = n.over || 1, op = 1, fx = 1, fy = 1;
    if (n.grow) sc *= lerp(n.grow[2], n.grow[3], ease((f - n.grow[0]) / (n.grow[1] - n.grow[0])));
    if (n.grow2 && f > n.grow2[0]) sc *= lerp(1, n.grow2[2], ease((f - n.grow2[0]) / (n.grow2[1] - n.grow2[0])));
    if (n.show) op *= lerp(n.show[2], n.show[3], ease((f - n.show[0]) / (n.show[1] - n.show[0])));
    if (n.bloom) { const k = ease((f - n.bloom[0]) / n.bloom[1]); sc *= lerp(.2, 1, k); op *= clamp(k * 3); }
    if (n.fade) op *= n.fade * ease(z) * clamp(t * 1.5 - .4);
    if (n.fly) { const [x, y] = along(n.fly.path, t / n.fly.per, 1600, 568), [x2] = along(n.fly.path, t / n.fly.per + .01, 1600, 568); tx += x - n.anchor[0] * 1600; ty += y - n.anchor[1] * 568; fx = clamp((x2 - x) / 6, -1, 1) || 1; if (Math.abs(fx) < .25) fx = fx < 0 ? -.25 : .25; }
    if (n.enter) {
      const e = n.enter, x = (t - e.at) / e.dur, k = 1 - spring(x);
      tx += (e.dx || 0) * k; ty += (e.dy || 0) * k; rot += (e.rot || 0) * k; op *= out3(x * 2.2);
    }
    if (n.pop) { const x = (t - n.pop) / .9; if (!n.parent) { sc *= clamp(spring(x), 0, 1.2); op *= clamp(x * 4); } else if (x > 0) sc *= 1 + .07 * Math.exp(-4 * x) * Math.sin(9 * x); }
    if (n.sway) {
      const s = n.sway, a = 2 * Math.PI * t / s.per + s.ph;
      const gust = 1 + 1.6 * Math.exp(-((t - 1.5) ** 2) / 1.6);        // 들어온 직후 바람이 한 번 분다
      const w = (Math.sin(a) + .35 * Math.sin(a * 2.3 + 1)) * m * gust;
      rot += (s.rot || 0) * w; skew += (s.skew || 0) * w; sc *= 1 + (s.bob || 0) * Math.sin(a * 1.4) * m;
    }
    if (n.drift) tx += n.drift[0] * Math.sin(2 * Math.PI * t / n.drift[1]) * m;
    if (n.pulse) op *= 1 + n.pulse * Math.sin(t * (n.pulseW || .9)) * m;
    if (n.flap) fy = .55 + .45 * Math.abs(Math.sin(t * n.flap));
    return { tx, ty, rot, skew, sc, op, fx, fy };
  }

  function particle(q, i, t, f, W, H, ink = 1, z = 0) {
    const weather = q.kind === 'snow' || q.kind === 'rain', count = lerp(q.n[0], q.n[1], f) * (weather ? .3 + .7 * ink : ink) * (q.kind === 'rain' ? 1 - z : 1);
    const on = clamp(count - i), r = k => rnd(i * 7.3 + k + q.n[1]);
    if (!on) return null;
    const dur = lerp(q.dur[0], q.dur[1], r(1)), raw = t / dur + r(2), cyc = Math.floor(raw), u = raw - cyc;
    const c = k => rnd(i * 7.3 + k + cyc * 3.1 + q.n[1]), size = lerp(q.size[0], q.size[1], r(5));
    const x0 = c(3) * (W + Math.abs(q.drift)) - Math.max(0, q.drift), fade = clamp(u * 6) * clamp((1 - u) * 5) * clamp(t * 1.4 - r(6) * .8);
    let x = x0 + q.drift * u, y = lerp(-.08, 1.06, u) * H, rot = 0, flip = 1, op = fade * on;
    if (q.kind === 'petal') {
      const sp = q.spin * 2 * Math.PI * (r(7) > .5 ? 1 : -1);
      x += Math.sin(u * 9 + r(8) * 6) * 34; y += Math.sin(u * 14 + r(8) * 6) * 9;
      rot = r(4) * 360 + sp * u * 57; flip = .35 + .65 * Math.abs(Math.cos(u * 8 * q.spin + r(9) * 3));
    } else if (q.kind === 'snow') { x += Math.sin(u * 8 + r(8) * 6) * 22; op *= .95; }
    else if (q.kind === 'rain') { rot = 5; op *= .75; }
    else if (q.kind === 'mote') { y = lerp(.95, .25, u) * H; x += Math.sin(u * 7 + r(8) * 6) * 30; op *= .45 + .55 * Math.sin(u * 16 + r(9) * 6) ** 2; }
    else if (q.kind === 'fluff') { y = lerp(.72, .05, u) * H * (.6 + .5 * r(4)) + 40; x += Math.sin(u * 6) * 20; rot = 14 * Math.sin(u * 9 + r(8) * 6); }
    return { x, y, rot, flip, op, size };
  }

  function along(path, k, W, H) { // 닫힌 캣멀롬 곡선
    const n = path.length, s = ((k % 1) + 1) % 1 * n, i = Math.floor(s), u = s - i, P = j => path[(i + j + n) % n];
    const g = a => .5 * (2 * P(0)[a] + (P(1)[a] - P(-1)[a]) * u + (2 * P(-1)[a] - 5 * P(0)[a] + 4 * P(1)[a] - P(2)[a]) * u * u + (3 * P(0)[a] - P(-1)[a] - 3 * P(1)[a] + P(2)[a]) * u ** 3);
    return [g(0) * W, g(1) * H];
  }

  // 묶음 게시본에서는 이미지가 window.ART에 들어 있다
  const url = (base, src) => (self.ART && self.ART[src]) || base + src;

  class Stage {
    constructor(el, pack, base, opt = {}) {
      Object.assign(this, { el, pack, base, t0: 0, now: 0, from: null, to: progress(1, 30), te: -99, calm: false, still: false, hidden: new Set() }, opt);
      this.W = pack.size[0]; this.H = pack.size[1];
      el.classList.add('garden');
    }
    img(src, box, cls = '') { const i = new Image(); i.decoding = 'async'; i.alt = ''; i.draggable = false; i.src = url(this.base, src); i.className = cls; if (box) this.place(i, box); return i; }
    place(e, [x, y, w, h]) { const W = this.W, H = this.H; e.style.cssText += `left:${x / W * 100}%;top:${y / H * 100}%;width:${w / W * 100}%;height:${h / H * 100}%;`; }
    // 상태를 바꾼다. cheer: 'first' | 'full' | '' (천천히 바뀌는 순간)
    set(n, days, cheer = '') {
      const now = this.now; this.from = this.at(now); this.to = progress(n, days); this.te = now; this.dur = cheer === 'full' ? 4.5 : cheer ? 2.6 : .9; // 완성은 해가 지듯 천천히
    }
    jump(n, days) { this.to = this.from = progress(n, days); this.te = -99; }
    at(t) { const a = this.from || this.to, b = this.to, x = clamp((t - this.te) / (this.dur || 1)); return { f: lerp(a.f, b.f, out3(x)), c: lerp(a.c, b.c, x), z: lerp(a.z, b.z, x) }; }
    load(id) {
      this.id = id; const s = this.scene = this.pack.scenes[id];
      const old = this.world, w = this.world = document.createElement('div'); w.className = 'world';
      this.nodes = []; const by = {};
      for (const n of [...s.nodes.filter(n => !n.parent), ...s.nodes.filter(n => n.parent)]) {
        const e = document.createElement('div'); e.className = 'node'; e.dataset.id = n.id;
        const a = n.anchor || [.5, .5]; e.style.transformOrigin = `${a[0] * 100}% ${a[1] * 100}%`;
        const i = this.img(n.src, n.box); if (n.flip) i.style.transform = 'scaleX(-1)'; const o = n.fly && [(n.box[0] + n.box[2] / 2) / this.W, (n.box[1] + n.box[3] / 2) / this.H]; if (o) e.style.transformOrigin = `${o[0] * 100}% ${o[1] * 100}%`;
        e.append(i); if (n.pale) { const q = this.img(n.pale, n.box, 'pale'); e._pale = q; e._full = i; if (n.flip) q.style.transform = 'scaleX(-1)'; e.append(q); } (n.parent ? by[n.parent] : w).append(e); by[n.id] = e; this.nodes.push([n, e]);
      }
      const air = document.createElement('div'); air.className = 'node'; air.dataset.id = 'air';
      this.bits = [];
      for (const q of s.particles) for (let i = 0; i < q.n[1]; i++) { const it = q.items[i % q.items.length], e = this.img(it.src); air.append(e); this.bits.push([q, i, it, e]); }
      this.crit = s.critters.map(c => {
        const e = document.createElement('div'); e.className = 'critter ' + c.kind;
        e.innerHTML = c.kind === 'butterfly' ? `<img src="${url(this.base, `shared/wing-${c.tint}.webp`)}" alt=""><img src="${url(this.base, `shared/wing-${c.tint}.webp`)}" alt=""><img src="${url(this.base, `shared/body.webp`)}" alt="">`
          : `<img src="${url(this.base, `shared/dragonfly-wing.webp`)}" alt=""><img src="${url(this.base, `shared/dragonfly-wing.webp`)}" alt=""><img src="${url(this.base, `shared/dragonfly.webp`)}" alt="">`;
        air.append(e); return [c, e];
      });
      w.append(air); this.air = air; this.el.append(w);
      if (old) { old.classList.add('leave'); setTimeout(() => old.remove(), 500); }
      return Promise.all([...w.querySelectorAll('img')].map(i => i.decode().catch(() => 0)));
    }
    render(t) { // t: 초
      const W = this.W, H = this.H, k = this.el.clientWidth / W, { f, c, z } = this.at(t); this.now = t;
      const m = this.calm ? 1 - ease((Math.min(t, t - this.te) - 8) / 3) : 1;
      for (const [n, e] of this.nodes) {
        const p = pose(n, t, f, m, c, z), ink = n.tint === undefined ? 1 : ease((c - n.tint) / .42);
        if (e._pale) { e._pale.style.opacity = (1 - ink).toFixed(3); e._full.style.opacity = ink > 0 ? 1 : 0; } else if (n.tint !== undefined) p.op *= ink;
        const hide = this.hidden.has(n.id) || p.op < .01;
        e.style.visibility = hide ? 'hidden' : ''; if (hide && !n.parent) { for (const c of e.querySelectorAll('.node')) c.style.visibility = 'hidden'; continue; }
        e.style.opacity = p.op > .995 ? 1 : p.op.toFixed(3);
        e.style.transform = `translate(${(p.tx * k).toFixed(2)}px,${(p.ty * k).toFixed(2)}px) rotate(${p.rot.toFixed(3)}deg) skewX(${p.skew.toFixed(3)}deg) scale(${(p.sc * p.fx).toFixed(4)},${(p.sc * p.fy).toFixed(4)})`;
      }
      const airOff = this.hidden.has('air'); this.air.style.visibility = airOff ? 'hidden' : '';
      if (airOff) return;
      for (const [q, i, it, e] of this.bits) {
        const p = particle(q, i, t, f, W, H, c, z);
        if (!p || p.op * m < .01) { e.style.opacity = 0; continue; }
        const w = q.kind === 'rain' ? p.size / 7.5 : p.size, h = w * it.ar;
        if (e._w !== w * k) { e._w = w * k; e.style.width = w * k + 'px'; e.style.height = h * k + 'px'; }
        e.style.opacity = (p.op * m).toFixed(3);
        e.style.transform = `translate(${((p.x - w / 2) * k).toFixed(1)}px,${((p.y - h / 2) * k).toFixed(1)}px) rotate(${p.rot.toFixed(1)}deg) scaleY(${p.flip.toFixed(3)})`;
      }
      for (const [c, e] of this.crit) {
        const on = ease((f - c.from) / .06) * clamp((t - 1.4) * 1.5) * m;
        e.style.opacity = on.toFixed(3); if (on < .01) continue;
        const sp = t / (c.kind === 'butterfly' ? 22 : 26), [x, y] = along(c.path, sp, W, H), [x2, y2] = along(c.path, sp + .004, W, H);
        const flap = c.kind === 'butterfly' ? .25 + .75 * Math.abs(Math.sin(t * 7 + Math.sin(t * 1.3) * 2)) : .82 + .18 * Math.sin(t * 40);
        const by = Math.sin(t * 5) * (c.kind === 'butterfly' ? 7 : 2), left = x2 < x;
        e.style.setProperty('--u', k); e.style.setProperty('--flap', flap.toFixed(3));
        const ang = Math.atan2(y2 - y, Math.abs(x2 - x)) * 57.3;
        e.style.transform = `translate(${x * k}px,${(y + by) * k}px) scaleX(${left ? -1 : 1}) rotate(${c.kind === 'butterfly' ? 28 + clamp(ang, -40, 40) * .4 : clamp(ang, -24, 24)}deg)`;
      }
    }
    tick(now) { if (!this.t0) this.t0 = now; else if (now - this.last > 300) this.t0 += now - this.last; this.last = now; /* 화면 밖에서는 시계를 멈춰 바뀌는 장면을 놓치지 않게 한다 */ this.render((now - this.t0) / 1000); }
    replay() { this.t0 = 0; this.now = 0; this.from = this.to; this.te = -99; }
  }
  return { Stage, pose, particle, progress, ease, clamp, url };
})();
