// Light for the space trips: the sky is painted with room above white, then what is bright spills around it, flashes and waves pass over it.
// The blocks are drawn afterwards, untouched: they stay sharp and the dark around them stays dark.
import { THREE, U } from './kit.js';
const HEAD = 'precision highp float;varying vec2 v;uniform sampler2D t;uniform vec2 px;';
export function createLight(gl) {
  const cam = new THREE.Camera(), sc = new THREE.Scene(), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mat = (frag, uni = {}, add = false) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: add, blending: add ? THREE.CustomBlending : THREE.NoBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { ...U, t: { value: null }, px: { value: new THREE.Vector2() }, ...uni }, vertexShader: 'varying vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: HEAD + frag });
  const down = mat('uniform float k;vec3 s(vec2 o){vec3 c=min(texture2D(t,v+o*px).rgb,vec3(12.));float l=max(c.r,max(c.g,c.b));return k>.5?c*smoothstep(.55,1.3,l)/(1.+l*.12):c;}void main(){gl_FragColor=vec4((s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)))*.2+s(vec2(0.))*.2,1.);}', { k: { value: 0 } });
  const up = mat('uniform float w;void main(){vec3 c=texture2D(t,v).rgb*4.;c+=(texture2D(t,v+vec2(px.x,0.)).rgb+texture2D(t,v-vec2(px.x,0.)).rgb+texture2D(t,v+vec2(0.,px.y)).rgb+texture2D(t,v-vec2(0.,px.y)).rgb)*2.;c+=texture2D(t,v+px).rgb+texture2D(t,v-px).rgb+texture2D(t,v+vec2(px.x,-px.y)).rgb+texture2D(t,v+vec2(-px.x,px.y)).rgb;gl_FragColor=vec4(c/16.*w,1.);}', { w: { value: 1 } }, true);
  const last = mat(/* glsl */`uniform sampler2D b;uniform vec2 uRes,uHor,uHit;uniform vec3 uA,uB,uHandL,uHandR;uniform float uTime,uBeat,uKick,uFlash,uThump,uWarp,uMode,uPop,uBrake,uBoost; uniform vec4 uCutL,uCutR; uniform vec2 uWv[4]; uniform vec4 uWall; uniform vec2 uShk; uniform float uRing;
    float wv(float fr,vec2 W){ float a=W.x,k=W.y; if(k<.01||a>1.5) return 0.; float x=(fr-.05-2.1*(1.-exp(-2.2*a)))/(.030+.10*a); return k*exp(-1.7*a)*smoothstep(0.,.05,a)*(exp(-x*x)-.45*exp(-(x+1.9)*(x+1.9))+.26*exp(-(x+3.8)*(x+3.8))); }
    float hh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    // a cut lights the sky behind it: a blade of light along the cut, a ring that runs away. C: where, which way, how long ago
    vec4 blow(vec4 C,vec3 k,float mn){ float a=C.w; if(a>.7) return vec4(0.); vec2 q=(v-C.xy)*uRes/mn,d=vec2(cos(C.z),sin(C.z)); float al=dot(q,d),pe=dot(q,vec2(-d.y,d.x)),l=length(q);
      vec2 aq=abs(vec2(al,pe)); float sqr=pow(pow(aq.x,9.)+pow(aq.y,9.),1./9.),R=.04+a*(.8+1.1*uBoost),ring=exp(-pow((sqr-R)/(.007+.045*a),2.))*exp(-a*6.5); float st=exp(-abs(pe)*(150.-70.*uBoost))*exp(-abs(al)*(7.-4.6*uBoost))*exp(-a*8.); float g=exp(-l*l/(.012+.09*a+.02*uBoost))*exp(-a*8.5);
      ring*=uRing; return vec4(mix(k,vec3(1.),.45)*st*1.5+k*(ring*.55+g*.85),ring); }
    void main(){ float mn=min(uRes.x,uRes.y); vec2 d=(v-uHor)*uRes/mn; float r=length(d); vec2 n=d/max(r,1e-4)*mn/uRes;
      // the bass: a push that starts far away and runs outwards as a rectangle, with its echo behind. It shakes the sky only: the lane keeps still
      float dn=max(0.,-d.y),sk=(1.-exp(-pow(d.x/(.13+.60*dn),4.))*smoothstep(.07,-.05,d.y))*mix(1.,.30,smoothstep(.05,.8,dn)); vec2 bx=vec2(.5*uRes.x/mn,.62),aq=abs(d)/bx; float fr=pow(pow(aq.x,10.)+pow(aq.y,10.),.1),w=0.; for(int i=0;i<4;i++) w+=wv(fr,uWv[i]); w*=sk; float wp=max(w,0.);
      // the drop: a wall of light with the shape of the gates, born far away, that fills the screen exactly on the beat. x: how big, y: how bright, z: the flash of the blow, w: the breath held before it
      float wl=0.,lit=0.; if(uWall.y>.001){ vec2 ar=abs(d)/bx; float x=pow(pow(ar.x,4.5)+pow(ar.y,4.5),.2222)/uWall.x-1.; wl=(x>0.?exp(-x*x*70.):exp(-x*x*9.))*uWall.y; lit=smoothstep(.06,-.10,x)*uWall.y; }
      vec2 bn=normalize(sign(d)*pow(aq/max(fr,1e-4),vec2(9.))+1e-6); vec4 bL=uPop>.01?blow(uCutL,uHandL,mn):vec4(0.),bR=uPop>.01?blow(uCutR,uHandR,mn):vec4(0.); vec2 o=uShk*sk-bn*mn/uRes*wl*uWall.x*.20*mix(.25,1.,sk)-bn*mn/uRes*w*.030-(v-uHor)*uThump*.034*sk-normalize(v-uCutL.xy+1e-5)*bL.a*uPop*.010-normalize(v-uCutR.xy+1e-5)*bR.a*uPop*.010;                                    // what is behind is bent and shaken
      vec2 ca=n*(r*r*.0022+uWarp*.010*r)+bn*mn/uRes*(w*.012+wl*.022)+n*r*uWall.z*.020; vec3 c=vec3(texture2D(t,v+o+ca).r,texture2D(t,v+o).g,texture2D(t,v+o-ca).b);
      vec3 bl=texture2D(b,v+o).rgb; if(uWarp>.02){ vec3 z=vec3(0.); for(int i=1;i<7;i++) z+=texture2D(b,uHor+(v-uHor)*(1.-float(i)*.055*uWarp)).rgb; bl=mix(bl,z/6.,.7*uWarp); }
      float m=exp(-pow(d.x/(.17+.28*max(0.,-d.y)),2.)*1.1)*smoothstep(.17,-.02,d.y);                                                          // where the blocks come from: no light may enter
      float bt=uBeat*mix(.16,.34,uMode); c*=1.+(bt+uFlash*.8)*(1.-m); c+=bl*(.40+bt*1.2+uFlash*1.2)*(1.-.78*m);
      c*=(1.-.86*uWall.w*(1.-lit))*(1.+lit*.7); c+=mix(uA,vec3(1.),.70)*(wl*wl*.95+wl*.40+lit*.10)*(1.-.80*m)+mix(uA,vec3(1.),.80)*uWall.z*(.34+.30*smoothstep(0.,1.1,r))*(1.-.90*m);
      c*=1.+w*.9; c+=bl*wp*.9+mix(uA,vec3(1.),.30)*(wp*wp*.30+wp*.07); c+=mix(uB,uA,smoothstep(-.4,.9,d.y))*uFlash*uFlash*.42*smoothstep(.05,1.1,r)*(1.-m);
      float el=exp(-v.x*mn/uRes.y*9.*uRes.x/mn),er=exp(-(1.-v.x)*mn/uRes.y*9.*uRes.x/mn),low=smoothstep(.75,.1,v.y); c+=(uHandL*uHit.x*el+uHandR*uHit.y*er)*low*mix(.16,.34,uMode);
      c+=(bL.rgb+bR.rgb)*uPop*(1.-.7*m);
      float l=dot(c,vec3(.3,.55,.15)); c=mix(mix(vec3(l),c,1.10),vec3(.72,.84,1.)*l*.62,uBrake*.72); c=max(c,0.); vec3 k=max(c-.58,0.); c=min(c,.58)+.42*(1.-exp(-k/.42)); c=mix(c,vec3(1.),smoothstep(1.4,5.,l)*.6);
      c*=1.-.30*smoothstep(.55,1.35,length((v-.5)*vec2(1.,1.15)*2.)); c+=(hh(v*uRes*2.+fract(uTime))-.5)*.014; gl_FragColor=vec4(c,1.); }`, { b: { value: null }, uThump: { value: 0 }, uWv: { value: [0, 1, 2, 3].map(() => new THREE.Vector2(9, 0)) }, uWall: { value: new THREE.Vector4(1, 0, 0, 0) }, uShk: { value: new THREE.Vector2() }, uRing: { value: 1 }, uPop: { value: 0 }, uBrake: { value: 0 }, uCutL: { value: new THREE.Vector4(0, 0, 0, 9) }, uCutR: { value: new THREE.Vector4(0, 0, 0, 9) } });
  const q = new THREE.Mesh(g, down); q.frustumCulled = false; sc.add(q);
  let main = null, mips = [], W = 0, H = 0;
  const pass = (m, src, to) => { q.material = m; m.uniforms.t.value = src; gl.setRenderTarget(to); gl.render(sc, cam); };
  return {
    waves: last.uniforms.uWv.value, thump: last.uniforms.uThump, wall: last.uniforms.uWall.value, shk: last.uniforms.uShk.value, ring: last.uniforms.uRing, pop: last.uniforms.uPop, brake: last.uniforms.uBrake, cutL: last.uniforms.uCutL.value, cutR: last.uniforms.uCutR.value,
    size(w, h, msaa = 4, k = 1) {
      w = Math.round(w * k); h = Math.round(h * k); if (w === W && h === H) return; W = w; H = h; main?.dispose(); mips.forEach((m) => m.dispose()); mips = [];
      const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }; main = new THREE.WebGLRenderTarget(w, h, { ...o, depthBuffer: true, samples: msaa });
      for (let i = 0; i < 6; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); mips.push(new THREE.WebGLRenderTarget(w, h, o)); }
    },
    draw(scene, camera, over) {
      const ac = gl.autoClear; gl.autoClear = true; gl.setRenderTarget(main); gl.render(scene, camera); gl.autoClear = false;
      let s = main; mips.forEach((m, i) => { down.uniforms.k.value = i ? 0 : 1; down.uniforms.px.value.set(1 / s.width, 1 / s.height); pass(down, s.texture, m); s = m; });
      for (let i = mips.length - 1; i > 0; i--) { up.uniforms.w.value = 0.74; up.uniforms.px.value.set(1 / mips[i].width, 1 / mips[i].height); pass(up, mips[i].texture, mips[i - 1]); }
      last.uniforms.b.value = mips[0].texture; pass(last, main.texture, null); gl.clearDepth(); gl.render(over, camera); gl.autoClear = ac;
    },
  };
}
