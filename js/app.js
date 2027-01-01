/* Savage Props: walking, looking, browsing */
'use strict';
{
  const cv = $('#c'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches, G = window.G = (() => { try { return new Gallery(cv); } catch (e) { $('#gol').textContent = 'This browser can’t show 3D'; throw e; } })();
  const TIMES = [['Day', 740], ['Evening', 1100], ['Night', 0], ['Morning', 440]]; let ti = 0;
  const title = n => { const s = n.replace(/_xr_lights$/, ' with lights').replace(/_hi-poly/, '').replace(/^glow_(.*)_a$/, 'lights for $1').replace(/_/g, ' ').replace(/\bxr\b /, '').replace(/ behe$/, ' behemoth').replace(/ pred$/, ' predator'); return s[0].toUpperCase() + s.slice(1); };
  const P = { x: 7290, y: 0, z: -4400, vy: 0, yaw: 19, pitch: -.02, ground: true }, keys = {}, move = { x: 0, y: 0 }, EYE = 58, STEP = 26, RAD = 17, EDGE = 11600; let mode = 'start', fly = false, locked = false, hadLock = false, noLock = false, touch = matchMedia('(pointer:coarse)').matches && !matchMedia('(any-pointer:fine)').matches, target = null, sens = store.get('sens', 1), q = store.get('q', 'auto'), last = 0, slow = [], noteT = 0, bob = 0;
  const show = (e, v) => { $(e).hidden = !v; }, note = (t, s = 3) => { $('#note').textContent = t; show('#note', 1); noteT = s; };
  const setTouch = v => { touch = v; document.body.classList.toggle('touching', v); document.querySelectorAll('.touch').forEach(e => e.hidden = !v); document.querySelectorAll('.desk').forEach(e => e.hidden = v); show('#dot', 1); };
  const size = () => { const pr = Math.min(devicePixelRatio || 1, G.low ? .85 : 1.6); G.size(innerWidth, innerHeight, pr); vcam.aspect = innerWidth / innerHeight; if (innerWidth > 900) vcam.setViewOffset(innerWidth, innerHeight, -Math.min(190, innerWidth * .12), 0, innerWidth, innerHeight); else vcam.clearViewOffset(); vcam.updateProjectionMatrix(); };
  const setLow = v => { if (G.low === v) return; G.low = v; size(); };
  const setQ = v => { q = v; store.set('q', v); document.querySelectorAll('#q button').forEach(b => b.setAttribute('aria-pressed', b.dataset.q === v)); slow = []; if (v !== 'auto') setLow(v === 'low'); };
  const setTime = i => { ti = (i + TIMES.length) % TIMES.length; G.time(TIMES[ti][1]); for (const b of ['#b-time', '#vt']) $(b).textContent = 'Time: ' + TIMES[ti][0]; };
  const lock = () => { if (touch || noLock) return; if (!cv.requestPointerLock) return lockFail(); try { const r = cv.requestPointerLock(); if (r && r.catch) r.catch(lockFail); } catch (e) { lockFail(); } };
  const lockFail = () => { if (hadLock || noLock) return; noLock = true; note('Hold the mouse button and drag to look round', 6); }; document.addEventListener('pointerlockerror', lockFail);
  const unlock = () => { if (document.pointerLockElement) document.exitPointerLock(); };

  /* ---------- look closer ---------- */
  const vs = new THREE.Scene(), vcam = new THREE.PerspectiveCamera(36, 1, 1, 30000), V = { i: 0, yaw: .5, pitch: .14, zoom: 1, spin: true, list: [], from: 'walk' }; let vg = null;
  const inCat = c => G.props.map((p, i) => i).filter(i => G.props[i].c === c);
  function view(i, from) {
    if (from) V.from = from; const p = G.props[i]; V.i = i; V.list = inCat(p.c); V.zoom = 1; V.yaw = .5; V.pitch = .14; V.spin = !calm; mode = 'view'; unlock(); show('#view', 1); show('#browse', 0); show('#hud', 0); show('#set', 0);
    const b = p.b, R = x => Math.round(x * G.W.unit), d = [['Type', p.c], ['Editor name', p.n], ['Size', `${R(b[5])} tall, ${R(b[3] - b[0])} × ${R(b[4] - b[1])} wide`], ['Triangles', p.t.toLocaleString('en-GB')]]; if (p.s[1] > p.s[0]) d.push(['Resizes', `×${+p.s[0].toFixed(2)} to ×${+p.s[1].toFixed(2)}`]);
    $('#card h2').textContent = title(p.n); const dl = $('#card dl'); dl.textContent = ''; for (const [k, v] of d) { const a = document.createElement('dt'), e = document.createElement('dd'); a.textContent = k; e.textContent = v; dl.append(a, e); } $('#v-go').hidden = !G.first[i]; build(); $('#vx').focus({ preventScroll: true });
  }
  function build() { const i = V.i, p = G.props[i]; G.want(p.k + '_0', -2); G.want(p.k + '_1', -3); G.wantTex(i, -3); let l = 0; while (l < 2 && !G.packs[p.k + '_' + l]) l++; if (vg) vs.remove(vg); vg = G.group(i, l); for (const m of vg.children) m.matrixAutoUpdate = true; vg.updateMatrixWorld(true); vs.add(vg); }
  G.onload = n => { if (mode === 'view') build(); };
  function drawView(dt) {
    if (V.spin) V.yaw += dt * .45; const b = G.props[V.i].b, c = [(b[0] + b[3]) / 2, (b[2] + b[5]) / 2, -(b[1] + b[4]) / 2], r = Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2, t = Math.tan(vcam.fov * Math.PI / 360), D = r / Math.min(t, t * vcam.aspect) * 1.12 * V.zoom + r * .2, cp = Math.cos(V.pitch), off = innerWidth > 620 ? .0 : .2 * r; vcam.near = Math.max(.5, D / 200); vcam.far = D * 8; vcam.updateProjectionMatrix();
    vcam.position.set(c[0] + Math.sin(V.yaw) * cp * D, c[1] - off + Math.sin(V.pitch) * D, c[2] + Math.cos(V.yaw) * cp * D); vcam.lookAt(c[0], c[1] - off, c[2]); vcam.updateMatrixWorld(); vcam.matrixWorldInverse.copy(vcam.matrixWorld).invert(); const U = G.U, f = U.uFogR.value.clone(), w = U.uWet.value.w; U.uFogR.value.set(1e8, 1e9); U.uWet.value.w = 0; U.uEye.value.copy(vcam.position); const k = 1 - G.night; G.R.setClearColor(new THREE.Color(.045 + .11 * k, .05 + .125 * k, .065 + .145 * k)); G.R.render(vs, vcam); U.uFogR.value.copy(f); U.uWet.value.w = w;
  }
  const closeView = () => { show('#view', 0); if (V.from === 'browse') browse(); else { walk(); lock(); } }, step = d => { const L = V.list; view(L[(L.indexOf(V.i) + d + L.length) % L.length]); };

  /* ---------- browse ---------- */
  let cat = '';
  function browse() { mode = 'browse'; unlock(); show('#hud', 0); show('#view', 0); show('#browse', 1); list(); if (!touch) $('#find').focus(); }
  function cats() {
    const N = {}; G.props.forEach(p => { if (p.c) N[p.c] = (N[p.c] || 0) + 1; }); const names = Object.keys(N).sort(), nav = $('#cats'); const mk = (n, c) => { const b = document.createElement('button'), s = document.createElement('small'); b.dataset.c = n; b.textContent = n || 'All'; s.textContent = c; b.append(s); b.onclick = () => { cat = n; $('#find').value = ''; list(); }; nav.append(b); }; mk('', Object.values(N).reduce((a, b) => a + b)); names.forEach(n => mk(n, N[n]));
  }
  function list() {
    const s = $('#find').value.trim().toLowerCase(), g = $('#grid'); g.textContent = ''; document.querySelectorAll('#cats button').forEach(b => b.setAttribute('aria-pressed', !s && b.dataset.c === cat)); let n = 0;
    G.props.map((p, i) => [p, i]).filter(([p]) => p.c && (s ? (p.n.replace(/_/g, ' ') + ' ' + p.c + ' ' + title(p.n)).toLowerCase().includes(s) : !cat || p.c === cat)).sort((a, b) => a[0].c.localeCompare(b[0].c) || a[0].n.localeCompare(b[0].n)).forEach(([p, i]) => { n++; const b = document.createElement('button'), t = document.createElement('i'); t.style.backgroundPosition = `${i % 16 / 15 * 100}% ${(i >> 4) / 14 * 100}%`; b.append(t, title(p.n)); b.onclick = () => view(i, 'browse'); g.append(b); }); if (!n) { const p = document.createElement('p'); p.textContent = 'No props match that. Try a shorter word, such as “tree” or “stone”.'; g.append(p); } g.scrollTop = 0;
  }

  /* ---------- walking ---------- */
  function walk() { mode = 'walk'; show('#start', 0); show('#browse', 0); show('#view', 0); show('#hud', 1); cv.focus({ preventScroll: true }); G.light(); }
  function free(x, z) { const y = G.floor(x, z, 1e5), p = { x, z }; const hi = y - G.ht(x, z); return hi < 40 && !G.push(p, y + STEP + RAD, RAD) && !G.push(p, y + 60, RAD) ? y : null; }
  /* share of the prop you can actually see from a spot, 0 to 1 */
  function clear(o, x, y, z) {
    const A = new THREE.Vector3(x, y, z), F = new THREE.Vector3().subVectors(o.c, A).normalize(), S = new THREE.Vector3(-F.z, 0, F.x).normalize(), near = G.objs.filter(q => { if (q === o || q.pin || q.e < 6) return false; const t = (q.c.x - x) * F.x + (q.c.y - y) * F.y + (q.c.z - z) * F.z; return t > -q.e && t < A.distanceTo(o.c) + o.e && Math.hypot(q.c.x - x - F.x * t, q.c.z - z - F.z * t) < q.e + o.e; }); let n = 0, c = 0;
    for (const [u, v] of [[0, 0], [.5, 0], [-.5, 0], [0, .45], [0, -.35], [.3, .3], [-.3, .3]]) { const B = o.c.clone().addScaledVector(S, u * o.e); B.y += v * o.e; const L = B.distanceTo(A) - o.e * .35, D = B.sub(A).normalize(); n++; ray.set(A, D); ray.far = L; let hit = false; for (const q of near) { const m = new THREE.Vector3().subVectors(q.c, A), t = m.dot(D); if (t < -q.e || t > L + q.e || m.lengthSq() - t * t > q.e * q.e) continue; for (const { g, t: tx } of G.parts(q.p, 2)) { if (G.W.tex[tx][1] & 1) continue; hits.length = 0; pick.geometry = g; pick.matrixWorld.copy(q.m); pick.raycast(ray, hits); if (hits.length) { hit = true; break; } } if (hit) break; } if (!hit) c++; }
    return c / n;
  }
  function visit(i) {
    const o = G.first[i]; if (!o) return; const T = Math.tan(G.cam.fov * Math.PI / 360), base = Math.max(85, o.e / Math.sin(Math.atan(T * Math.min(1, innerWidth / innerHeight))) * .92); let best = null, top = -1e9; for (const k of [1, .82, 1.25, .66, 1.55]) for (let a = 0; a < 360; a += 20) { const r = a * Math.PI / 180, x = o.c.x + Math.sin(r) * base * k, z = o.c.z + Math.cos(r) * base * k, y = free(x, z); if (y == null || Math.abs(y - G.ht(o.x, o.z)) > 260) continue; const v = clear(o, x, y + EYE, z) - Math.abs(k - 1) * .7 - (k < 1 ? .15 : 0) + (y > G.ht(x, z) + 20 ? -.3 : 0) + Math.cos(r) * .12; if (v > top) { top = v; best = [x, y, z]; } } if (!best) best = [o.c.x, G.ht(o.c.x, o.c.z + base), o.c.z + base];
    [P.x, P.y, P.z] = best; P.vy = 0; const dx = o.c.x - P.x, dz = o.c.z - P.z; P.yaw = Math.atan2(-dx, -dz) * 180 / Math.PI; P.pitch = Math.max(-.6, Math.min(.5, Math.atan2(o.c.y - P.y - EYE, Math.hypot(dx, dz)) * .8)); fly = false; $('#b-fly').setAttribute('aria-pressed', false); walk(); lock();
  }
  function stepWalk(dt) {
    let fx = move.x + (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), fz = move.y + (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0); if (keys.ArrowLeft) P.yaw += 110 * dt; if (keys.ArrowRight) P.yaw -= 110 * dt; const l = Math.hypot(fx, fz); if (l > 1) { fx /= l; fz /= l; }
    const run = keys.ShiftLeft || keys.ShiftRight, v = fly ? (run ? 1500 : 650) : run ? 620 : 330, r = P.yaw * Math.PI / 180, s = Math.sin(r), c = Math.cos(r);
    if (fly) { const cp = Math.cos(P.pitch), sp = Math.sin(P.pitch), up = (keys.Space || keys.jump ? 1 : 0) - (keys.KeyC ? 1 : 0); P.x += (-s * cp * fz + c * fx) * v * dt; P.z += (-c * cp * fz - s * fx) * v * dt; P.y += (sp * fz + up) * v * dt; P.x = Math.max(300, Math.min(EDGE, P.x)); P.z = Math.max(-EDGE, Math.min(-300, P.z)); P.y = Math.max(G.ht(P.x, P.z) - EYE + 20, Math.min(3200, P.y)); return; }
    const wade = P.y < 20 && G.ht(P.x, P.z) < 30 ? .72 : 1, n = Math.max(1, Math.ceil(v * dt / 12)), dx = (-s * fz + c * fx) * v * wade * dt / n, dz = (-c * fz - s * fx) * v * wade * dt / n;
    for (let i = 0; i < n; i++) { const px = P.x, pz = P.z; P.x += dx; P.z += dz; for (let k = 0; k < 2; k++) { G.push(P, P.y + STEP + RAD, RAD); G.push(P, P.y + 58, RAD); } const g = G.ht(P.x, P.z); if (g > P.y + STEP && g - G.ht(px, pz) > Math.hypot(P.x - px, P.z - pz) * 1.1) { P.x = px; P.z = pz; } }
    const f = G.floor(P.x, P.z, P.y + STEP + 1); if (P.ground && (keys.Space || keys.jump)) { P.vy = 330; P.ground = false; } if (P.ground && f > P.y - 30) P.y += (f - P.y) * Math.min(1, dt * 18); else { P.ground = false; P.vy -= 900 * dt; P.y += P.vy * dt; if (P.y <= f) { P.y = f; P.vy = 0; P.ground = true; } } if (P.ground && l > .1 && !calm) bob += dt * (run ? 13 : 9);
  }
  const ray = new THREE.Raycaster(), hits = [], pick = new THREE.Mesh(undefined, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); const ro = new THREE.Vector3(), rd = new THREE.Vector3();
  function aim(sx = 0, sy = 0) {
    const C = G.cam, D = new THREE.Vector3(sx, sy, .5).unproject(C).sub(C.position).normalize(); let best = null, bt = fly ? 2600 : 1500; const wall = (() => { for (let t = 40; t < bt; t += 40) { const p = C.position.clone().addScaledVector(D, t); if (p.y < G.ht(p.x, p.z) - 6) return t + 60; } return bt; })(); bt = Math.min(bt, wall);
const C0 = []; for (const o of G.objs) { if (!o.P.c || o.l < 0 || C.position.distanceTo(o.c) - o.e > bt) continue; ro.copy(C.position).applyMatrix4(o.inv); rd.copy(D).transformDirection(o.inv); const b = o.P.b, lo = [b[0], b[2], -b[4]], hi = [b[3], b[5], -b[1]], O = [ro.x, ro.y, ro.z], R = [rd.x, rd.y, rd.z]; let t0 = 0, t1 = 1e9; for (let k = 0; k < 3; k++) { const a = (lo[k] - O[k]) / R[k], c = (hi[k] - O[k]) / R[k]; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c)); } if (t0 <= t1 && t0 * o.s < bt) C0.push([t0 * o.s, o]); }
    C0.sort((a, b) => a[0] - b[0]); let soft = null; for (const [t, o] of C0) { if (t > bt) break; if (t > 0 && t < 420 && !soft && o.e < 90) soft = o; ray.set(C.position, D); ray.far = bt; hits.length = 0; for (const { g, t: tx } of G.parts(o.p, 2)) { if (G.W.tex[tx][1] & 1 && o.P.l[2].length > 1) continue; pick.geometry = g; pick.matrixWorld.copy(o.m); pick.raycast(ray, hits); } for (const h of hits) if (h.distance < bt) { bt = h.distance; best = o; } } if (!best) best = soft; return best;
  }
  let aimT = 0; function label() { const o = aim(); if (o === target) return; target = o; show('#tag', o); if (o) { $('#tag b').textContent = title(o.P.n); $('#tag span').textContent = touch ? 'Tap to look closer' : 'Press E to look closer'; } }
  function camera(t) {
    const C = G.cam; C.rotation.order = 'YXZ';
    if (mode === 'start') { const a = t * .00005 + 2.2; C.position.set(6900 + Math.sin(a) * 2300, 520, -4700 + Math.cos(a) * 2100); C.lookAt(6900, 60, -4700); return; }
    C.position.set(P.x, P.y + EYE + (P.ground && !fly ? Math.sin(bob) * 1.3 : 0), P.z); C.rotation.set(P.pitch, P.yaw * Math.PI / 180, 0); const wet = C.position.y < 50 && G.ht(P.x, P.z) < 30, w = G.U.uWet.value; w.w = wet ? 1 : 0; w.x = .03 + .03 * (1 - G.night); w.y = .1 + .22 * (1 - G.night); w.z = .16 + .22 * (1 - G.night);
  }
  function loop(t) {
    requestAnimationFrame(loop); const raw = (t - last) / 1000; last = t; const dt = Math.min(.05, raw || 0); if (!G.W || mode === 'browse' || document.hidden) return; G.frame(dt); if (noteT > 0 && (noteT -= dt) <= 0) show('#note', 0);
    if (mode === 'view') { drawView(dt); return; } if (mode === 'walk') { stepWalk(dt); if (q === 'auto' && !G.low && raw < .5) { slow.push(raw); if (slow.length > 90) { if (slow.reduce((a, b) => a + b) / slow.length > .036) { setLow(true); note('Running in faster mode for this computer'); } slow = []; } } } camera(t); G.render(); if (mode === 'walk' && t > aimT) { aimT = t + 90; label(); }
  }

  /* ---------- input ---------- */
  const look = (dx, dy, k = 1) => { P.yaw -= dx * .13 * sens * k; P.pitch = Math.max(-1.5, Math.min(1.5, P.pitch - dy * .0023 * sens * k)); };
  addEventListener('keydown', e => {
    if (e.target.id === 'find') { if (e.code === 'Escape') walk(); return; } if (e.ctrlKey || e.metaKey || e.altKey) return; const c = e.code;
    if (mode === 'view') { if (c === 'Escape' || c === 'KeyE') { e.preventDefault(); closeView(); } else if (c === 'ArrowRight') step(1); else if (c === 'ArrowLeft') step(-1); else if (c === 'KeyT') setTime(ti + 1); return; } if (mode === 'browse') { if (c === 'Escape' || c === 'KeyB') walk(); return; } if (mode !== 'walk') return;
    if (/^(Space|Arrow|Tab)/.test(c) && e.target.tagName !== 'INPUT') e.preventDefault(); if (e.repeat) return; keys[c] = 1; if (c === 'KeyE' && target) { keys.KeyE = 0; view(target.p, 'walk'); } else if (c === 'KeyB' || c === 'Tab') browse(); else if (c === 'KeyF') $('#b-fly').click(); else if (c === 'KeyT') setTime(ti + 1);
  });
  addEventListener('keyup', e => { keys[e.code] = 0; }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });
  document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === cv; if (locked) { hadLock = true; noLock = false; } if (!locked) for (const k in keys) keys[k] = 0; if (mode === 'walk' && !locked && !touch) note('Click the view to look round again', 4); });
  document.addEventListener('mousemove', e => { if (locked && mode === 'walk') look(e.movementX, e.movementY); });
  const pts = new Map(); let pinch = 0;
  cv.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !touch) setTouch(true); show('#set', 0); pts.set(e.pointerId, { x: e.clientX, y: e.clientY, d: 0, t: performance.now() }); if (locked) { if (target && mode === 'walk') view(target.p, 'walk'); return; } try { cv.setPointerCapture(e.pointerId); } catch (x) { } });
  cv.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p || locked) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; if (mode === 'view' && pts.size === 2) { const a = [...pts.values()], o = a.find(k => k !== p), n = Math.hypot(e.clientX - o.x, e.clientY - o.y); if (pinch) V.zoom = Math.max(.25, Math.min(2.2, V.zoom * pinch / n)); pinch = n; } p.x = e.clientX; p.y = e.clientY; p.d += Math.abs(dx) + Math.abs(dy); if (mode === 'view') { if (pts.size < 2) { V.yaw -= dx * .009; V.pitch = Math.max(-1.3, Math.min(1.45, V.pitch + dy * .007)); if (p.d > 4) V.spin = false; } } else if (mode === 'walk') look(-dx, -dy, touch ? -1.9 : 1.4); });
  const up = e => { const p = pts.get(e.pointerId); pts.delete(e.pointerId); pinch = 0; if (!p || mode !== 'walk' || locked || p.d > 9 || performance.now() - p.t > 450) return; if (touch || noLock) { const o = aim(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); if (o) view(o.p, 'walk'); } else lock(); }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', e => { pts.delete(e.pointerId); pinch = 0; });
  addEventListener('wheel', e => { if (mode === 'view') V.zoom = Math.max(.25, Math.min(2.2, V.zoom * Math.exp(e.deltaY * .001))); }, { passive: true });
  const st = $('#stick'), nub = $('#stick i'), sm = e => { const r = st.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1, l = Math.max(1, Math.hypot(x, y)); move.x = x / l; move.y = -y / l; nub.style.transform = `translate(${move.x * 40}px,${-move.y * 40}px)`; keys.ShiftLeft = l > 1.25 ? 1 : 0; };
  st.addEventListener('pointerdown', e => { st.setPointerCapture(e.pointerId); sm(e); }); st.addEventListener('pointermove', e => { if (st.hasPointerCapture(e.pointerId)) sm(e); }); for (const k of ['pointerup', 'pointercancel']) st.addEventListener(k, () => { move.x = move.y = 0; keys.ShiftLeft = 0; nub.style.transform = ''; });
  $('#jump').addEventListener('pointerdown', () => keys.jump = 1); for (const k of ['pointerup', 'pointercancel', 'pointerleave']) $('#jump').addEventListener(k, () => keys.jump = 0);
  $('#go').onclick = () => { walk(); lock(); note(touch ? 'Tap a prop to look closer' : 'Look at a prop and press E', 5); }; $('#b-browse').onclick = browse; $('#b-close').onclick = () => { walk(); lock(); }; $('#b-time').onclick = $('#vt').onclick = () => setTime(ti + 1); $('#b-fly').onclick = () => { fly = !fly; P.vy = 0; P.ground = false; $('#b-fly').setAttribute('aria-pressed', fly); note(fly ? touch ? 'Flying. Jump goes up' : 'Flying. Space goes up, C goes down' : 'Walking', 3); cv.focus({ preventScroll: true }); }; $('#b-set').onclick = () => show('#set', $('#set').hidden); $('#find').oninput = list; $('#sens').value = sens; $('#sens').oninput = e => { sens = +e.target.value; store.set('sens', sens); }; $('#full').onclick = () => { const d = document; (d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen ? d.documentElement.requestFullscreen() : Promise.reject()).catch(() => note('Full screen isn’t available here')); };
  document.querySelectorAll('#q button').forEach(b => b.onclick = () => setQ(b.dataset.q)); $('#vx').onclick = closeView; $('#v-prev').onclick = () => step(-1); $('#v-next').onclick = () => step(1); $('#v-go').onclick = () => visit(V.i);
  addEventListener('resize', size); setTouch(touch); setQ(q); if (q === 'low') G.low = true; size(); requestAnimationFrame(loop);
  G.load(f => { $('#bar').style.width = f * 100 + '%'; $('#gol').textContent = `Loading ${Math.round(f * 100)}%`; }).then(() => { cats(); P.y = G.floor(P.x, P.z, 1e5); setTime(0); $('#go').disabled = false; $('#bar').style.width = 0; $('#gol').textContent = 'Play'; $('#go').focus({ preventScroll: true }); }).catch(e => { console.error(e); $('#gol').textContent = 'Loading failed. Refresh to try again'; });
  window.__sp = { clear, P, V, view, browse, walk, visit, setTime, aim, TIMES, get mode() { return mode; }, get target() { return target; }, keys, get fly() { return fly; } };
}
