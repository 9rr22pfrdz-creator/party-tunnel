// Party Tunnel — the cube to cut in the menus: the block of the game (block.js), standing at the place of a page element (.slot).
//
//   const menu = createMenuCube(scene);
//   menu.shade(a)                                   // 0..1: darkens the picture behind the pages
//   menu.draw(L, { x, y, size, color, dir, a, beat, now, dt })   // L: layout; px on the player's screen; dir 'R' | 'D'; a: opacity
//   menu.split(dx, dy)                              // cut in two along the swipe (y up), like in the game
//   menu.hide()

import * as THREE from 'three';
import { CAM_DIST } from './layout.js';
import { INK, STYLES, blockShape, hullShape } from './block.js';
import { rgb, uni, vec3 } from './flat.js';

const VERT = /* glsl */`
attribute float aPart; varying vec3 vP,vN; varying float vPart;
void main(){ vP=position; vN=normal; vPart=aPart; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
// The full colour of the block in the game, its rim lit: the cube of the menus is always ready to be cut.
const FRAG = /* glsl */`
uniform vec4 uClip; uniform vec3 uCol,uInk; uniform float uAlpha,uGlow,uHull; varying vec3 vP,vN; varying float vPart;
float rd(vec2 p,float h,float r){ vec2 q=abs(p)-(h-r); return length(max(q,0.))+min(max(q.x,q.y),0.)+h-r; }
void main(){
  if(uClip.w>.5&&dot(vP.xy,uClip.xy)<0.) discard;
  vec3 light=mix(uCol,vec3(1.),.55); float m=rd(vP.xy,.5,.15),w=fwidth(m)*.8,dg=vP.x+vP.y,dw=fwidth(dg)*.8;
  if(uHull>.5){ gl_FragColor=vec4(mix(uInk,light,.35+.65*uGlow),uAlpha); return; }
  if(vPart>.5){ gl_FragColor=vec4(vPart>1.5?vec3(1.):uInk,uAlpha); return; }
  if(!gl_FrontFacing){ gl_FragColor=vec4(light,uAlpha); return; }
  vec3 c=uCol*(vN.z<.5?.46:mix(.86,1.,smoothstep(-dw,dw,dg))); if(vN.z>=.5) c=mix(c,light,smoothstep(.425-w,.425+w,m));
  gl_FragColor=vec4(c,uAlpha);
}`;
const DIM_VERT = 'void main() { gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }', DIM = 'uniform float uAlpha; void main() { gl_FragColor = vec4(0.012, 0.004, 0.03, uAlpha); }';

export function createMenuCube(scene) {
  const root = new THREE.Group(), LIFE = 0.45, Q = new THREE.Quaternion(), geo = blockShape(STYLES.full), edge = hullShape(STYLES.full);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ vertexShader: DIM_VERT, fragmentShader: DIM, transparent: true, depthTest: false, depthWrite: false, uniforms: { uAlpha: uni(0) } }));
  shade.frustumCulled = false; shade.visible = false; shade.renderOrder = 18; scene.add(shade, root);
  const make = () => {
    const U = { uClip: uni(new THREE.Vector4()), uCol: uni(new THREE.Vector3(1, 1, 1)), uInk: uni(vec3(rgb(INK))), uAlpha: uni(1), uGlow: uni(0) };
    const mesh = (g, hull) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, side: hull ? THREE.BackSide : THREE.DoubleSide, uniforms: { ...U, uHull: uni(hull ? 1 : 0) } })); m.frustumCulled = false; m.renderOrder = 20; return m; };
    const at = new THREE.Group(), body = new THREE.Group(); body.add(mesh(edge, true), mesh(geo, false)); at.add(body); root.add(at);      // at: where it is and how it sways; body: which way its arrow points
    return { at, body, U };
  };
  const one = make(), halves = [make(), make()], col = new THREE.Vector3();
  halves.forEach((h) => { h.at.visible = false; });
  let life = 0;
  const alpha = (c, a) => { c.U.uAlpha.value = a; c.at.visible = a > 0.01; };
  return {
    shade(a) { shade.material.uniforms.uAlpha.value = a; shade.visible = a > 0.01; },
    hide() { life = 0; this.shade(0); for (const c of [one, ...halves]) c.at.visible = false; },
    draw(L, { x, y, size, color, dir, a, beat, now, dt }) {
      one.body.rotation.z = dir === 'D' ? 0 : Math.PI / 2;
      root.position.set(0, L.eyeY, 0); root.scale.setScalar(CAM_DIST / L.f);
      alpha(one, a);
      if (a > 0.01) {
        one.at.position.set(x - L.cx, L.cy - y, 0); one.at.scale.setScalar(size * (1 + 0.07 * beat));
        one.at.rotation.set(0.12 * Math.sin(now * 0.9) - 0.04, 0.2 * Math.sin(now * 0.7), 0);
        col.set(...rgb(color)); one.U.uCol.value.lerp(col, Math.min(1, dt * 14)); one.U.uGlow.value = beat;
      }
      if (life <= 0) return;
      life -= dt;
      for (const h of halves) {
        h.v.y -= h.g * dt; h.v.multiplyScalar(Math.exp(-0.8 * dt)); h.at.position.addScaledVector(h.v, dt);
        h.at.quaternion.premultiply(Q.setFromAxisAngle(h.axis, h.spin * dt)); h.at.scale.setScalar(Math.max(0.01, h.size * Math.pow(Math.max(0, life / LIFE), 0.65))); alpha(h, life > 0 ? 1 : 0);
      }
    },
    /** The clean cut of the game: (dx, dy) the swipe, y up. */
    split(dx, dy) {
      const size = one.at.scale.x, k = size * 2, a = one.body.rotation.z, c = Math.cos(-a), n = Math.sin(-a); life = LIFE;
      halves.forEach((h, i) => {
        const s = i ? 1 : -1, nx = -dy * s, ny = dx * s, v = 3 + 0.8 * Math.random();
        h.at.position.copy(one.at.position); h.at.quaternion.copy(one.at.quaternion); h.size = size; h.body.rotation.z = a;
        h.U.uClip.value.set(nx * c - ny * n, nx * n + ny * c, 0, 1); h.U.uCol.value.copy(one.U.uCol.value); h.U.uGlow.value = 1;
        h.v = new THREE.Vector3((nx * v + dx * 1.8) * k, (ny * v + dy * 1.8) * k, 0.6 * k); h.axis = new THREE.Vector3(dx, dy, 0); h.spin = s * (5 + 3 * Math.random()); h.g = 7.5 * k;
      });
    },
  };
}
