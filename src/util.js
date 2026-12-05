import * as THREE from 'three';

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- Texturas procedurales (canvas) ---------- */
function canvas(w = 256, h = 256) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function noise(ctx, w, h, amt, alpha = 1) {
  const id = ctx.getImageData(0, 0, w, h), d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * amt;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  ctx.putImageData(id, 0, 0);
}
function stains(ctx, w, h, n, col) {
  for (let i = 0; i < n; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = 8 + Math.random() * 40;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}
export function makeTex(kind) {
  const [c, x] = canvas(256, 256);
  if (kind === 'wood') {
    x.fillStyle = '#3b2616'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 8; i++) {
      x.fillStyle = `rgb(${50 + Math.random() * 25},${30 + Math.random() * 15},${16 + Math.random() * 10})`;
      x.fillRect(0, i * 32 + 1, 256, 30);
      x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(0, i * 32, 256, 2);
      const off = Math.random() * 256; x.fillRect(off, i * 32, 2, 32);
    }
    stains(x, 256, 256, 6, 'rgba(0,0,0,.45)');
  } else if (kind === 'paper') {
    x.fillStyle = '#3a2a2a'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#43302c' : '#33241f'; x.fillRect(i * 16, 0, 8, 256); }
    for (let i = 0; i < 40; i++) { x.fillStyle = 'rgba(120,90,70,.25)'; x.beginPath(); x.arc(8 + (i % 8) * 32, 20 + Math.floor(i / 8) * 50, 4, 0, 6.3); x.fill(); }
    stains(x, 256, 256, 10, 'rgba(10,6,4,.55)');
    stains(x, 256, 256, 2, 'rgba(70,0,0,.35)');
  } else if (kind === 'plaster') {
    x.fillStyle = '#4b4a43'; x.fillRect(0, 0, 256, 256);
    stains(x, 256, 256, 14, 'rgba(15,12,8,.5)');
    stains(x, 256, 256, 3, 'rgba(60,0,0,.3)');
  } else if (kind === 'stone') {
    x.fillStyle = '#2b2b2b'; x.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 8; r++) for (let q = 0; q < 4; q++) {
      const g = 30 + Math.random() * 25; x.fillStyle = `rgb(${g},${g},${g - 3})`;
      x.fillRect(q * 64 + (r % 2) * 32 + 2, r * 32 + 2, 60, 28);
    }
    stains(x, 256, 256, 10, 'rgba(0,0,0,.5)');
  } else if (kind === 'grass') {
    x.fillStyle = '#16200f'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1500; i++) { x.fillStyle = `rgba(${20 + Math.random() * 30},${40 + Math.random() * 40},15,.6)`; x.fillRect(Math.random() * 256, Math.random() * 256, 1, 4 + Math.random() * 4); }
  } else if (kind === 'stairs') {
    x.fillStyle = '#2d1c10'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 6; i++) { x.fillStyle = '#4a3320'; x.fillRect(0, i * 43, 256, 34); x.fillStyle = '#120a05'; x.fillRect(0, i * 43 + 34, 256, 9); }
  } else if (kind === 'fabric') {
    x.fillStyle = '#4a1d1d'; x.fillRect(0, 0, 256, 256);
    stains(x, 256, 256, 8, 'rgba(0,0,0,.4)');
  } else if (kind === 'metal') {
    x.fillStyle = '#32373a'; x.fillRect(0, 0, 256, 256); stains(x, 256, 256, 8, 'rgba(70,30,0,.4)');
  } else { x.fillStyle = '#444'; x.fillRect(0, 0, 256, 256); }
  noise(x, 256, 256, 22);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** Caja con UV en metros (tile = metros por repetición de textura) */
export function boxGeo(w, h, d, tile = 2) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
    const i = f * 4 + v;
    uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile);
  }
  return g;
}

/** Textura de texto/pintura para cuadros, notas, graffitis */
export function paintTex(kind, text = '') {
  const [c, x] = canvas(256, 256);
  if (kind === 'portrait') {
    x.fillStyle = '#1b1510'; x.fillRect(0, 0, 256, 256);
    x.fillStyle = '#2b2118'; x.fillRect(12, 12, 232, 232);
    const people = [[70, 150, 24], [128, 130, 30], [188, 150, 22]];
    for (const [px, py, r] of people) {
      x.fillStyle = '#0c0907'; x.fillRect(px - r * 0.9, py + r, r * 1.8, 80);
      x.fillStyle = '#6f6254'; x.beginPath(); x.arc(px, py, r, 0, 6.3); x.fill();
      x.strokeStyle = '#7a0000'; x.lineWidth = 4;
      x.beginPath(); x.moveTo(px - r * .6, py - r * .5); x.lineTo(px + r * .6, py + r * .3); x.moveTo(px + r * .6, py - r * .5); x.lineTo(px - r * .6, py + r * .3); x.stroke();
    }
    x.fillStyle = '#e0c9a8'; x.font = '16px serif'; x.textAlign = 'center'; x.fillText('Familia Ashgrove — 1987', 128, 232);
  } else if (kind === 'blood') {
    x.clearRect(0, 0, 256, 256);
    x.fillStyle = 'rgba(120,5,5,.85)'; x.font = 'bold 44px "Courier New", monospace'; x.textAlign = 'center';
    const lines = text.split('\n'); lines.forEach((l, i) => x.fillText(l, 128, 90 + i * 52));
    for (let i = 0; i < 20; i++) { x.fillRect(30 + Math.random() * 196, 100 + Math.random() * 20, 3, 20 + Math.random() * 80); }
  } else if (kind === 'uv') {
    x.clearRect(0, 0, 256, 256); x.fillStyle = 'rgba(170,90,255,1)'; x.font = 'bold 40px monospace'; x.textAlign = 'center';
    text.split('\n').forEach((l, i) => x.fillText(l, 128, 100 + i * 50));
  } else if (kind === 'clock') {
    x.fillStyle = '#d8ccb0'; x.beginPath(); x.arc(128, 128, 120, 0, 6.3); x.fill();
    x.strokeStyle = '#111'; x.lineWidth = 6; x.stroke();
    x.fillStyle = '#111'; x.font = 'bold 26px serif'; x.textAlign = 'center';
    ['XII', 'III', 'VI', 'IX'].forEach((n, i) => { const a = i * Math.PI / 2 - Math.PI / 2; x.fillText(n, 128 + Math.cos(a) * 92, 138 + Math.sin(a) * 92); });
    x.lineWidth = 8; x.beginPath(); x.moveTo(128, 128); x.lineTo(128 + 50 * Math.sin(Math.PI * 2 * (4.25 / 12)), 128 - 50 * Math.cos(Math.PI * 2 * (4.25 / 12))); x.stroke();
    x.lineWidth = 5; x.beginPath(); x.moveTo(128, 128); x.lineTo(128 + 80 * Math.sin(Math.PI * 2 * (15 / 60)), 128 - 80 * Math.cos(Math.PI * 2 * (15 / 60))); x.stroke();
  } else if (kind === 'label') {
    x.clearRect(0, 0, 256, 64);
  } else if (kind === 'scratch') { // zarpazos
    x.clearRect(0, 0, 256, 256);
    for (let s = 0; s < 2; s++) {
      const ox = 50 + s * 90 + Math.random() * 20, oy = 30 + Math.random() * 30;
      for (let i = 0; i < 4; i++) {
        x.strokeStyle = 'rgba(20,6,4,.9)'; x.lineWidth = 7 - i * .6; x.lineCap = 'round';
        x.beginPath(); x.moveTo(ox + i * 16, oy); x.bezierCurveTo(ox + i * 16 + 10, oy + 60, ox + i * 18 + 4, oy + 120, ox + i * 20 + 14, oy + 170); x.stroke();
        x.strokeStyle = 'rgba(110,10,10,.55)'; x.lineWidth = 2; x.stroke();
      }
    }
  } else if (kind === 'trail') { // rastro de sangre en el suelo
    x.clearRect(0, 0, 256, 256);
    for (let i = 0; i < 26; i++) { const px = 128 + (Math.random() - .5) * 60, py = i * 10, r = 6 + Math.random() * 16; x.fillStyle = `rgba(${70 + Math.random() * 40},0,0,${.55 + Math.random() * .3})`; x.beginPath(); x.ellipse(px, py, r, r * .6, Math.random() * 3, 0, 6.3); x.fill(); }
    for (let i = 0; i < 4; i++) { x.fillStyle = 'rgba(60,0,0,.7)'; x.beginPath(); x.ellipse(70 + i * 40, 40 + Math.random() * 180, 9, 13, 0, 0, 6.3); x.fill(); } // huellas
  } else if (kind === 'web') { // telaraña en abanico desde el borde superior
    x.clearRect(0, 0, 256, 256); x.strokeStyle = 'rgba(225,225,215,.6)'; x.lineWidth = 1.3;
    for (let a = 0; a <= 10; a++) { const ang = a / 10 * Math.PI; x.beginPath(); x.moveTo(128, 0); x.lineTo(128 + Math.cos(ang) * 200, Math.sin(ang) * 250); x.stroke(); }
    for (let r = 16; r < 240; r += 16 + Math.random() * 10) { x.beginPath(); for (let a = 0; a <= 10; a++) { const ang = a / 10 * Math.PI, rr = r * (0.9 + Math.random() * .15); const px = 128 + Math.cos(ang) * rr * .8, py = Math.sin(ang) * rr; a ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); }
  } else if (kind === 'flame') {
    const g = x.createRadialGradient(128, 160, 4, 128, 140, 110); g.addColorStop(0, 'rgba(255,250,220,1)'); g.addColorStop(.25, 'rgba(255,190,80,.9)'); g.addColorStop(.6, 'rgba(200,70,10,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.beginPath(); x.ellipse(128, 140, 60, 116, 0, 0, 6.3); x.fill();
  } else if (kind === 'beam') { // cono de luz de la linterna
    // arriba = punta del cono (junto a la cámara): empieza invisible para no dibujar una franja, se intensifica y se desvanece al final
    const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.3, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function nameSprite(text, color = '#fff') {
  const [c, x] = canvas(256, 64);
  x.font = 'bold 30px sans-serif'; x.textAlign = 'center'; x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(0, 8, 256, 48);
  x.fillStyle = color; x.fillText(text.slice(0, 14), 128, 44);
  const t = new THREE.CanvasTexture(c);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set(1.2, 0.3, 1); s.renderOrder = 10; return s;
}
