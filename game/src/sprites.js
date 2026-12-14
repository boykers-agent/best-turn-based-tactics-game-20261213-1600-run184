// Canvas sprites: five lamp-lit divers and seven abyssal silhouettes,
// drawn from primitives each frame — no image assets anywhere in the game.
const TAU = Math.PI * 2;
function ell(c, x, y, rx, ry, fill, rot = 0) {
  c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); c.fillStyle = fill; c.fill();
}
function poly(c, pts, fill) {
  c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath(); c.fillStyle = fill; c.fill();
}
function line(c, x1, y1, x2, y2, stroke, w) {
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2);
  c.strokeStyle = stroke; c.lineWidth = w; c.lineCap = 'round'; c.stroke();
}
function glow(c, x, y, r, color, a = 0.5) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.save(); c.globalAlpha = a; c.fillStyle = g;
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.restore();
}

// A diver in a brass-and-canvas suit: glass dome, twin tanks, fins, lamp,
// and a class weapon. `u.face` is +1 (right) or -1 (left).
export function drawDiver(c, u, x, y, s, t) {
  const f = u.face || 1, bob = Math.sin(t * 2.2 + u.seed * 7) * 1.6 * s;
  c.save(); c.translate(x, y + bob); c.scale(f * s, s);
  glow(c, 14, -16, 30, 'rgba(255,230,160,0.85)', 0.55);           // lamp halo
  // fins
  const kick = Math.sin(t * 5 + u.seed * 9) * 4;
  poly(c, [[-4, 12], [-13, 20 + kick * 0.4], [-2, 21]], u.color);
  poly(c, [[4, 12], [2, 22 - kick * 0.4], [12, 20]], u.color);
  // legs + torso suit
  line(c, -3, 2, -4, 13, u.suit, 6); line(c, 4, 2, 5, 13, u.suit, 6);
  ell(c, 0, -4, 9.5, 12, u.suit);
  ell(c, 2, -6, 6.5, 9, 'rgba(255,255,255,0.14)');
  // chest plate + gauge
  ell(c, 3, -5, 5, 6.5, '#d8b26a'); ell(c, 3, -5, 3.4, 4.6, '#8a6a34');
  ell(c, 3, -7, 1.6, 1.6, '#bff3ff');
  // twin air tanks behind
  line(c, -8, -14, -9, 2, '#9fb6bd', 5); line(c, -12, -12, -13, 0, '#7e979e', 5);
  ell(c, -8, -15, 2.6, 2.6, '#d8b26a');
  // arm + class weapon
  line(c, 5, -9, 13, -3, u.suit, 5.5);
  if (u.id === 'kaia') {                                          // harpoon + anchor
    line(c, 10, -8, 24, 2, '#c9d6da', 2.6); poly(c, [[24, 2], [19, 0], [21, 6]], '#e8f4f6');
    line(c, -6, -2, -16, 8, '#5b6b70', 3); poly(c, [[-16, 8], [-21, 4], [-13, 13]], '#8fa3a8');
  } else if (u.id === 'ren') {                                    // railgun
    poly(c, [[8, -8], [27, -5], [27, -1], [8, -2]], '#24343a');
    line(c, 12, -6.5, 26, -4.5, '#7ee8fa', 2); ell(c, 27, -3.5, 2, 2, '#bff3ff');
    line(c, 10, -2, 12, 3, '#24343a', 3.4);
  } else if (u.id === 'ilya') {                                   // wrench + medkit
    line(c, 12, -4, 20, -10, '#c9d6da', 3); ell(c, 21, -11, 3.4, 3.4, '#c9d6da'); ell(c, 21, -11, 1.7, 1.7, '#0a2e3a');
    poly(c, [[-15, 2], [-6, 0], [-6, 9], [-15, 10]], '#e8f2e8');
    line(c, -10.5, 2.5, -10.5, 8, '#d94f4f', 2.4); line(c, -13, 5.2, -8, 5.2, '#d94f4f', 2.4);
  } else if (u.id === 'sana') {                                   // sonar dish
    line(c, 11, -4, 17, -8, '#c9d6da', 2.6);
    c.beginPath(); c.arc(20, -10, 6, -1.1, 1.1); c.strokeStyle = '#e3a7ff'; c.lineWidth = 3; c.stroke();
    ell(c, 20, -10, 1.8, 1.8, '#f3d9ff');
    for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(20, -10, 9 + i * 4 + (t * 14 + i * 4) % 4, -0.7, 0.7);
      c.strokeStyle = `rgba(227,167,255,${0.5 - i * 0.15})`; c.lineWidth = 1.6; c.stroke(); }
  } else {                                                        // milo: twin blades
    line(c, 12, -4, 23, -9, '#e8f4f6', 2.6); poly(c, [[23, -9], [18, -9], [21, -5]], '#ffe66d');
    line(c, -5, -6, -15, -12, '#e8f4f6', 2.4);
  }
  // brass helmet dome + face + lamp
  ell(c, 1, -19, 9, 9, '#c99b4a'); ell(c, 2.5, -19, 7, 7.4, '#17323c');
  const grd = c.createRadialGradient(0, -22, 1, 2.5, -19, 8);
  grd.addColorStop(0, 'rgba(190,240,255,0.95)'); grd.addColorStop(1, 'rgba(40,110,140,0.9)');
  c.beginPath(); c.ellipse(2.5, -19, 6.6, 7, 0, 0, TAU); c.fillStyle = grd; c.fill();
  ell(c, 3.5, -18, 3.4, 3.8, '#f2c9a0');                          // face
  ell(c, 5.2, -19.2, 0.8, 1, '#223'); ell(c, 1.8, -19.2, 0.8, 1, '#223');
  c.beginPath(); c.arc(3.5, -16.6, 1.7, 0.15 * Math.PI, 0.85 * Math.PI);
  c.strokeStyle = '#9a5b3c'; c.lineWidth = 1.1; c.stroke();
  ell(c, -1, -24, 2.2, 1.4, 'rgba(255,255,255,0.75)', -0.6);      // glass shine
  ell(c, 10, -25, 3, 3, '#3a3a3a'); ell(c, 11, -25, 1.9, 1.9, '#fff3b0'); // lamp
  // coloured trim ring so classes read at a glance
  c.beginPath(); c.ellipse(0, 5, 8.6, 3.2, 0, 0, TAU); c.strokeStyle = u.color; c.lineWidth = 2.4; c.stroke();
  c.restore();
}

export function drawAbyssal(c, u, x, y, s, t) {
  const f = u.face || -1, bob = Math.sin(t * 1.8 + u.seed * 11) * 1.8 * s;
  c.save(); c.translate(x, y + bob); c.scale(f * s, s);
  const k = u.kind;
  if (k === 'gnasher') {                                          // shark-thing
    const sw = Math.sin(t * 6 + u.seed * 8) * 5;
    poly(c, [[-14, 0], [-26, -9 + sw], [-24, 6 + sw]], '#31566b');
    ell(c, 0, 0, 19, 9.5, '#3d6a84'); ell(c, 3, 3.5, 15, 5.5, '#cfe3e8');
    poly(c, [[-2, -8], [4, -17], [8, -7]], '#31566b');           // dorsal
    poly(c, [[2, 6], [-4, 15], [8, 9]], '#31566b');
    poly(c, [[14, -3], [23, 1], [14, 6]], '#e8f4f6');            // jaw
    for (let i = 0; i < 4; i++) poly(c, [[15 + i * 2, 3.4], [16 + i * 2, 7], [17 + i * 2, 3.4]], '#fff');
    ell(c, 11, -3.5, 2, 2, '#0b1418'); ell(c, 11.7, -4.2, 0.7, 0.7, '#ffdf6b');
    line(c, 4, -6, 2, 4, 'rgba(10,30,40,0.5)', 1.6); line(c, 0, -7, -2, 4, 'rgba(10,30,40,0.5)', 1.6);
  } else if (k === 'lurker') {                                    // eel
    c.beginPath();
    for (let i = 0; i <= 10; i++) { const px = -22 + i * 4.4, py = Math.sin(t * 5 + i * 0.9 + u.seed * 6) * 5;
      i ? c.lineTo(px, py) : c.moveTo(px, py); }
    c.strokeStyle = '#2a5d50'; c.lineWidth = 9; c.lineCap = 'round'; c.stroke();
    c.beginPath();
    for (let i = 0; i <= 10; i++) { const px = -22 + i * 4.4, py = Math.sin(t * 5 + i * 0.9 + u.seed * 6) * 5 - 2;
      i ? c.lineTo(px, py) : c.moveTo(px, py); }
    c.strokeStyle = 'rgba(140,255,200,0.35)'; c.lineWidth = 3; c.stroke();
    const hy = Math.sin(t * 5 + 9 + u.seed * 6) * 5;
    ell(c, 23, hy, 7, 5, '#35705f');
    poly(c, [[27, hy - 2], [34, hy + 1], [27, hy + 4]], '#e8f4f6');
    ell(c, 24, hy - 2.4, 1.7, 1.7, '#ffe66d'); ell(c, 24.4, hy - 2.4, 0.8, 0.8, '#111');
    for (let i = 0; i < 5; i++) ell(c, -14 + i * 8, Math.sin(t * 5 + i * 1.8 + u.seed * 6) * 5, 1.5, 1.5, '#8cffc8');
  } else if (k === 'spitter') {                                   // puffer
    ell(c, 0, 0, 14, 13, '#7a9e3f'); ell(c, 2, 4, 10, 8, '#cfe0a8');
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + u.seed;
      line(c, Math.cos(a) * 12, Math.sin(a) * 11, Math.cos(a) * 18, Math.sin(a) * 17, '#5d7d2e', 2.2); }
    ell(c, 8, -4, 2.6, 2.6, '#fff'); ell(c, 9, -4, 1.3, 1.3, '#111');
    ell(c, 13, 3, 3.4, 2.6, '#4a6423'); ell(c, 14, 3, 1.8, 1.4, '#b8ff5e');
    glow(c, 15, 3, 10, 'rgba(150,255,80,0.8)', 0.5);
    ell(c, -5, -7, 3, 2.4, 'rgba(90,130,50,0.8)'); ell(c, -9, 3, 2.4, 2, 'rgba(90,130,50,0.8)');
  } else if (k === 'crab') {                                      // siege crab
    for (let i = 0; i < 3; i++) {
      line(c, -8 + i * 7, 8, -16 + i * 9, 17, '#8a3b2a', 4);
      line(c, 6 - i * 2, 9, 14 - i * 6, 18, '#8a3b2a', 4);
    }
    ell(c, 0, 0, 19, 12, '#b34a30'); ell(c, 0, -4, 16, 9, '#cf6242');
    for (let i = -2; i <= 2; i++) poly(c, [[i * 7 - 2.4, -11], [i * 7, -19 - (2 - Math.abs(i)) * 2], [i * 7 + 2.4, -11]], '#8a3b2a');
    ell(c, 17, -6, 9, 7, '#cf6242', -0.4);                        // great claw
    poly(c, [[22, -11], [31, -8], [22, -4]], '#e8d8c8');
    ell(c, -18, 2, 6.5, 5, '#b34a30', 0.4);
    line(c, 6, -10, 9, -16, '#8a3b2a', 2.4); line(c, 11, -9, 15, -14, '#8a3b2a', 2.4);
    ell(c, 9.5, -17, 2.2, 2.2, '#111'); ell(c, 15.5, -15, 2.2, 2.2, '#111');
    ell(c, 10.2, -17.7, 0.7, 0.7, '#ffd76b'); ell(c, 16.2, -15.7, 0.7, 0.7, '#ffd76b');
  } else if (k === 'siren') {                                     // jelly
    glow(c, 0, -6, 26, 'rgba(255,140,220,0.7)', 0.45);
    for (let i = 0; i < 6; i++) { const px = -11 + i * 4.4;
      c.beginPath(); c.moveTo(px, 2);
      c.quadraticCurveTo(px + Math.sin(t * 3 + i) * 5, 12, px + Math.sin(t * 3 + i + 1) * 6, 21);
      c.strokeStyle = 'rgba(255,160,225,0.75)'; c.lineWidth = 2.4; c.stroke(); }
    c.beginPath(); c.arc(0, 1, 15, Math.PI, 0); c.closePath();
    const g = c.createLinearGradient(0, -16, 0, 2);
    g.addColorStop(0, 'rgba(255,190,240,0.95)'); g.addColorStop(1, 'rgba(200,80,190,0.85)');
    c.fillStyle = g; c.fill();
    ell(c, -4, -8, 5, 4, 'rgba(255,255,255,0.5)');
    ell(c, 5, -5, 2.4, 3, '#3a1030'); ell(c, -3, -5, 2.4, 3, '#3a1030');
    ell(c, 5.8, -6.2, 0.8, 1, '#fff'); ell(c, -2.2, -6.2, 0.8, 1, '#fff');
    c.beginPath(); c.arc(1, -1, 2.6, 0.1 * Math.PI, 0.9 * Math.PI);
    c.strokeStyle = '#5c1848'; c.lineWidth = 1.4; c.stroke();
  } else if (k === 'mother') {                                    // broodmother
    const sw = Math.sin(t * 3.4 + u.seed * 8) * 6;
    poly(c, [[-20, 0], [-36, -13 + sw], [-33, 11 + sw]], '#2c2438');
    ell(c, 0, 0, 27, 17, '#3d3350'); ell(c, 6, 6, 19, 10, '#8d7fa8');
    poly(c, [[-6, -14], [2, -26], [10, -13]], '#2c2438');
    poly(c, [[0, 12], [-8, 23], [8, 15]], '#2c2438');
    poly(c, [[18, -7], [33, 1], [18, 10]], '#241c30');            // maw
    for (let i = 0; i < 5; i++) {
      poly(c, [[20 + i * 2.6, -4 + i * 0.8], [21.4 + i * 2.6, 2], [22.8 + i * 2.6, -4 + i * 0.8]], '#fff');
      poly(c, [[20 + i * 2.6, 7 - i * 0.6], [21.4 + i * 2.6, 2], [22.8 + i * 2.6, 7 - i * 0.6]], '#fff');
    }
    ell(c, 15, -8, 3, 3, '#ffe66d'); ell(c, 15.8, -8, 1.4, 1.4, '#111');
    // the lure: a false lamp on a stalk
    c.beginPath(); c.moveTo(8, -15); c.quadraticCurveTo(20, -30, 30, -24);
    c.strokeStyle = '#2c2438'; c.lineWidth = 3.4; c.stroke();
    glow(c, 31, -23, 24 + Math.sin(t * 4) * 4, 'rgba(255,240,170,0.95)', 0.8);
    ell(c, 31, -23, 4.6, 4.6, '#fff3b0'); ell(c, 31, -23, 2.2, 2.2, '#fff');
    for (let i = 0; i < 6; i++) ell(c, -16 + i * 6, -6 + (i % 3) * 6, 1.6, 1.6, '#7ee8fa');
  } else {                                                        // egg
    const pulse = 1 + Math.sin(t * 3 + u.seed * 9) * 0.05;
    glow(c, 0, 0, 20, 'rgba(140,255,190,0.7)', 0.4);
    ell(c, 0, 2, 11 * pulse, 14 * pulse, 'rgba(120,220,170,0.85)');
    ell(c, 0, 4, 7, 9, 'rgba(40,110,80,0.8)');
    ell(c, 1, 2, 3.6, 4.6, '#173d2c');                              // embryo shadow
    ell(c, 2.4, 0.4, 1, 1, '#ffe66d');
    ell(c, -4, -6, 2.6, 1.8, 'rgba(255,255,255,0.65)', -0.6);
    poly(c, [[-11, 14], [-5, 8], [0, 14], [6, 9], [11, 14]], '#2a5d50');
  }
  c.restore();
}

export function drawPortrait(c, u, w, h) {
  const g = c.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w * 0.72);
  g.addColorStop(0, '#14455c'); g.addColorStop(1, '#071e2c');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  const save = u.face; u.face = 1;
  if (u.side === 'diver') drawDiver(c, u, w / 2 - 4, h / 2 + 12, 1.25, 1.2);
  else drawAbyssal(c, u, w / 2, h / 2 + 4, u.kind === 'mother' ? 0.95 : 1.15, 1.2);
  u.face = save;
}
