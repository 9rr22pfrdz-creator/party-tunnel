// Party Tunnel — instanced glowing segments ("beams") rendered in ONE draw
// call: chain ribbons, drop lasers and cut sparks. Each instance is a quad
// stretched between two world points, turned to face the camera around its
// own axis, with a soft neon profile across its width. Additive blending.

import * as THREE from 'three';

const VERT = /* glsl */`
attribute vec3 aA;
attribute vec3 aB;
attribute vec4 aCol;     // rgb (linear), intensity
attribute vec4 aShape;   // width at A, width at B, alpha at A, alpha at B
uniform float uFlow;     // time for the flowing pulse (ribbons)
varying vec2 vUv;
varying vec4 vCol;
varying float vAlpha;
void main() {
  vec4 a = viewMatrix * vec4(aA, 1.0);
  vec4 b = viewMatrix * vec4(aB, 1.0);
  float u = position.x;
  vec3 p = mix(a.xyz, b.xyz, u);
  vec3 dir = b.xyz - a.xyz;
  vec3 side = cross(dir, p);
  float l = length(side);
  side = l > 1e-6 ? side / l : vec3(0.0, 1.0, 0.0);
  float w = mix(aShape.x, aShape.y, u);
  p += side * position.y * w;
  vUv = vec2(u, position.y);
  vCol = aCol;
  vAlpha = mix(aShape.z, aShape.w, u);
  gl_Position = projectionMatrix * vec4(p, 1.0);
}`;

const FRAG = /* glsl */`
uniform float uCore;     // sharpness of the hot core
uniform float uGlow;     // amount of soft outer glow
uniform float uWhite;    // how much the core goes toward white
uniform float uFlowAmt;  // flowing pulse along the beam (0 = none)
uniform float uFlow;
uniform float uPeak;     // brightest channel allowed: more light, same hue
varying vec2 vUv;
varying vec4 vCol;
varying float vAlpha;
void main() {
  float v = vUv.y;
  float core = exp(-v * v * uCore);
  float glow = exp(-v * v * 2.4) * uGlow;
  float ends = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
  float flow = 1.0 + uFlowAmt * (0.5 + 0.5 * sin(vUv.x * 18.0 - uFlow * 14.0));
  vec3 c = vCol.rgb * (core + glow) + vec3(core * core) * uWhite;
  float k = vCol.a * vAlpha * ends * flow;
  c *= k;
  c *= min(1.0, uPeak / max(1e-4, max(c.r, max(c.g, c.b))));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * @param {number} max   capacity
 * @param {object} o     { core, glow, white, flow, peak, renderOrder }
 */
export function createBeams(max, o = {}) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const mk = (n) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n);
    a.setUsage(THREE.DynamicDrawUsage);
    return a;
  };
  const A = mk(3), B = mk(3), C = mk(4), S = mk(4);
  geo.setAttribute('aA', A); geo.setAttribute('aB', B);
  geo.setAttribute('aCol', C); geo.setAttribute('aShape', S);
  geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    uniforms: {
      uCore: { value: o.core ?? 14 }, uGlow: { value: o.glow ?? 0.4 },
      uWhite: { value: o.white ?? 0.5 }, uFlowAmt: { value: o.flow ?? 0 }, uFlow: { value: 0 },
      uPeak: { value: o.peak ?? 1.6 },
    },
    transparent: true, depthWrite: false, depthTest: true,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = o.renderOrder ?? 5;
  let n = 0;
  return {
    mesh, material: mat, max,
    get count() { return n; },
    begin() { n = 0; },
    /** Add a beam; returns false when full. */
    push(ax, ay, az, bx, by, bz, r, g, b, inten, wA, wB, alA = 1, alB = 1) {
      if (n >= max) return false;
      let i = n * 3;
      A.array[i] = ax; A.array[i + 1] = ay; A.array[i + 2] = az;
      B.array[i] = bx; B.array[i + 1] = by; B.array[i + 2] = bz;
      i = n * 4;
      C.array[i] = r; C.array[i + 1] = g; C.array[i + 2] = b; C.array[i + 3] = inten;
      S.array[i] = wA; S.array[i + 1] = wB; S.array[i + 2] = alA; S.array[i + 3] = alB;
      n++;
      return true;
    },
    commit() {
      geo.instanceCount = n;
      mesh.visible = n > 0;
      if (n > 0) {
        A.clearUpdateRanges(); B.clearUpdateRanges(); C.clearUpdateRanges(); S.clearUpdateRanges();
        A.addUpdateRange(0, n * 3); B.addUpdateRange(0, n * 3);
        C.addUpdateRange(0, n * 4); S.addUpdateRange(0, n * 4);
        A.needsUpdate = B.needsUpdate = C.needsUpdate = S.needsUpdate = true;
      }
    },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
