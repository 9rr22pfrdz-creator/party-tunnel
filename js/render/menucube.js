// Party Tunnel — the cube to cut in the menus: the game's own note, standing in the tunnel at the place of a page element (.slot).
//
//   const menu = createMenuCube(scene);
//   menu.shade(a)                                   // 0..1: darkens the tunnel behind the pages
//   menu.draw(L, { x, y, size, color, dir, a, beat, now, dt })   // L: layout; px on the player's screen; dir 'R' | 'D'; a: opacity
//   menu.split(dx, dy)                              // cut in two along the swipe (y up), like in the game
//   menu.hide()

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CAM_DIST } from './layout.js';

const VERT = /* glsl */`
varying vec3 vLocal, vN, vV; varying vec2 vUv;
void main() {
  vLocal = position; vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal); vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const HEAD = /* glsl */`
uniform vec4 uClip; uniform float uAlpha, uGlow; varying vec3 vLocal, vN, vV; varying vec2 vUv;
bool gone() { return uClip.w > 0.5 && dot(vLocal.xy, uClip.xy) < 0.0; }`;
const CUBE = HEAD + /* glsl */`
uniform vec3 uCol;
void main() {
  if (gone()) discard;
  vec3 a = abs(vLocal) * 2.0;
  float mx = max(a.x, max(a.y, a.z)), mid = a.x + a.y + a.z - mx - min(a.x, min(a.y, a.z));
  float edge = smoothstep(0.72, 0.97, mid), inner = smoothstep(0.05, 0.98, mid);
  vec3 n = normalize(vN); float fres = pow(1.0 - clamp(dot(n, normalize(vV)), 0.0, 1.0), 2.0);
  vec3 c = uCol * (0.2 + 0.42 * inner * inner + fres * 0.45 + edge * (0.95 + uGlow)) + mix(uCol, vec3(1.0), 0.3) * pow(clamp(n.y * 0.5 + 0.5, 0.0, 1.0), 5.0) * 0.16;
  if (!gl_FrontFacing) c = mix(uCol, vec3(1.0), 0.2) * 1.3;
  c *= min(1.0, 1.18 / max(1e-4, max(c.r, max(c.g, c.b))));
  gl_FragColor = vec4(c, uAlpha);
  #include <colorspace_fragment>
}`;
const QUAD = HEAD + /* glsl */`
uniform sampler2D uMap;
void main() {
  if (gone()) discard;
  gl_FragColor = texture2D(uMap, vUv) * vec4(1.0, 1.0, 1.0, uAlpha);
  #include <colorspace_fragment>
}`;
const boxGeo = new RoundedBoxGeometry(1, 1, 1, 4, 0.17), quadGeo = new THREE.PlaneGeometry(1, 1);
const DIM_VERT = 'void main() { gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }', DIM = 'uniform float uAlpha; void main() { gl_FragColor = vec4(0.004, 0.001, 0.012, uAlpha); }';

function arrow() {                                            // drawn pointing right, turned with its quad
  const S = 256, c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = c.height = S; g.translate(S / 2, S / 2); g.lineCap = g.lineJoin = 'round';
  for (const [w, col] of [[0.21, '#05010d99'], [0.145, '#fff']]) { g.lineWidth = S * w; g.strokeStyle = col; g.beginPath(); g.moveTo(-S * 0.29, -S * 0.3); g.lineTo(-S * 0.13, 0); g.lineTo(-S * 0.29, S * 0.3); g.stroke(); }
  const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 4; return x;
}

export function createMenuCube(scene) {
  const root = new THREE.Group(), tex = arrow(), LIFE = 0.45, Q = new THREE.Quaternion();
  const shade = new THREE.Mesh(quadGeo, new THREE.ShaderMaterial({ vertexShader: DIM_VERT, fragmentShader: DIM, transparent: true, depthTest: false, depthWrite: false, uniforms: { uAlpha: { value: 0 } } }));
  shade.frustumCulled = false; shade.visible = false; shade.renderOrder = 10; scene.add(shade, root);
  const make = () => {
    const mesh = (geo, frag, u, order, solid) => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, transparent: true, depthWrite: solid, side: solid ? THREE.DoubleSide : THREE.FrontSide, uniforms: { uClip: { value: new THREE.Vector4() }, uAlpha: { value: 1 }, uGlow: { value: 0.3 }, ...u } })); m.frustumCulled = false; m.renderOrder = order; return m; };
    const body = mesh(boxGeo, CUBE, { uCol: { value: new THREE.Color() } }, 20, true), art = mesh(quadGeo, QUAD, { uMap: { value: tex } }, 21, false);
    art.position.z = 0.505; body.add(art); root.add(body); return { body, art };
  };
  const one = make(), halves = [make(), make()], col = new THREE.Color();
  halves.forEach((h) => { h.body.visible = false; });
  let life = 0, turn = 0;
  const alpha = (c, a) => { c.body.material.uniforms.uAlpha.value = c.art.material.uniforms.uAlpha.value = a; c.body.visible = a > 0.01; };
  return {
    shade(a) { shade.material.uniforms.uAlpha.value = a; shade.visible = a > 0.01; },
    hide() { life = 0; this.shade(0); for (const c of [one, ...halves]) c.body.visible = false; },
    draw(L, { x, y, size, color, dir, a, beat, now, dt }) {
      turn = dir === 'D' ? -Math.PI / 2 : 0; one.art.rotation.z = turn;
      root.position.set(0, L.eyeY, 0); root.scale.setScalar(CAM_DIST / L.f);
      alpha(one, a);
      if (a > 0.01) {
        one.body.position.set(x - L.cx, L.cy - y, 0); one.body.scale.setScalar(size * (1 + 0.07 * beat));
        one.body.rotation.set(0.12 * Math.sin(now * 0.9) - 0.04, 0.2 * Math.sin(now * 0.7), 0);
        col.set(color); one.body.material.uniforms.uCol.value.lerp(col, Math.min(1, dt * 14)); one.body.material.uniforms.uGlow.value = 0.3 + 0.9 * beat;
      }
      if (life <= 0) return;
      life -= dt;
      for (const h of halves) {
        h.v.y -= h.g * dt; h.v.multiplyScalar(Math.exp(-0.8 * dt)); h.body.position.addScaledVector(h.v, dt);
        h.body.quaternion.premultiply(Q.setFromAxisAngle(h.axis, h.spin * dt)); h.body.scale.setScalar(Math.max(0.01, h.size * Math.pow(Math.max(0, life / LIFE), 0.65))); alpha(h, life > 0 ? 1 : 0);
      }
    },
    /** The clean cut of the game: (dx, dy) the swipe, y up. */
    split(dx, dy) {
      const size = one.body.scale.x, k = size * 2; life = LIFE;
      halves.forEach((h, i) => {
        const s = i ? 1 : -1, nx = -dy * s, ny = dx * s, v = 3 + 0.8 * Math.random();
        h.body.position.copy(one.body.position); h.body.quaternion.copy(one.body.quaternion); h.size = size; h.art.rotation.z = turn;
        for (const m of [h.body, h.art]) m.material.uniforms.uClip.value.set(nx, ny, 0, 1);
        h.body.material.uniforms.uCol.value.copy(one.body.material.uniforms.uCol.value); h.body.material.uniforms.uGlow.value = 1;
        h.v = new THREE.Vector3((nx * v + dx * 1.8) * k, (ny * v + dy * 1.8) * k, 0.6 * k); h.axis = new THREE.Vector3(dx, dy, 0); h.spin = s * (5 + 3 * Math.random()); h.g = 7.5 * k;
      });
    },
  };
}
