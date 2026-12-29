// The backgrounds of the icon, drawn with the real figures of the game (js/render/figures.js), and the cube on its own.
// python3 sfondi.py FOLDER, then node sfondi.cjs FOLDER : one PNG for each entry of FOLDER/lista.json, and cubo.png (transparent), 1024 x 1024
const http=require('http'),fs=require('fs'),path=require('path'),{chromium}=require('playwright'),root=path.resolve(__dirname,'../../..'),dir=process.argv[2],size=+process.argv[3]||1024,part=(process.argv[4]||'0/1').split('/').map(Number);
const type={'.js':'text/javascript','.json':'application/json'};
(async()=>{const srv=http.createServer((q,r)=>fs.readFile(path.join(root,decodeURIComponent(q.url)),(e,d)=>{r.writeHead(e?404:200,{'content-type':type[path.extname(q.url)]||'application/octet-stream'});r.end(d)}));await new Promise(k=>srv.listen(0,'127.0.0.1',k));
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),p=await b.newPage({viewport:{width:1024,height:1024}}),base=`http://127.0.0.1:${srv.address().port}/`;p.on('pageerror',x=>console.log('ERR',x.message));
 if(!part[0]){await p.setContent('<style>*{margin:0}</style>'+fs.readFileSync(dir+'/cubo.svg'));await p.screenshot({path:dir+'/cubo.png',omitBackground:true})}
 await p.goto(base+'songs.json');
 await p.evaluate(async(base)=>{const m=document.createElement('script');m.type='importmap';m.textContent=JSON.stringify({imports:{three:base+'vendor/three/three.module.min.js'}});document.head.append(m);
  const T=await import(base+'vendor/three/three.module.min.js'),F=await import(base+'js/render/figures.js'),L=await import(base+'js/render/flat.js');
  const gl=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});gl.outputColorSpace=T.LinearSRGBColorSpace;T.ColorManagement.enabled=false;
  const cam=new T.Camera(),mesh=new T.Mesh(new T.PlaneGeometry(2,2)),sc=new T.Scene();mesh.frustumCulled=false;sc.add(mesh);const mats={};
  window.names=Object.keys(F.FIGURES);
  window.draw=(o,size,ss=2)=>{const v=(x)=>({value:x}),c=(h)=>new T.Vector3(...L.rgb(h));
   const U={P:v(o.pal.slice(0,4).map(c)),uFB:v(Math.floor(o.b??3)),ufb:v((o.b??3)%1),uStepB:v(o.b??3),uSeed:v(o.seed??11),uGo:v(o.go??0),uLit:v(o.lit??.6),uAmp:v(o.amp??1),uC:v(new T.Vector2(...(o.at||[0,0]))),uZ:v(o.zoom??.9),uR:v((o.rot||0)*Math.PI/180),uDim:v(o.dim??0),uLT:v(o.lt??1),uAC:v(o.ac??1),uBK:v(o.bk??.94),uHard:v(o.hard??0)};
   const mat=mats[o.fig]||=new T.ShaderMaterial({depthTest:false,uniforms:{},vertexShader:'varying vec2 v; void main(){ v=position.xy; gl_Position=vec4(position.xy,0.,1.); }',fragmentShader:'uniform vec3 P[4]; uniform float uFB,ufb,uStepB,uSeed,uGo,uLit,uAmp,uZ,uR,uDim,uLT,uAC,uBK,uHard; const float uLv=.6,uBeat=.3,uKick=.5,uMid=.5; const vec2 uHor=vec2(.5,.5); uniform vec2 uC; varying vec2 v;\n'+L.GLSL+F.TOOLS+F.figureCode([o.fig])+'\nvoid main(){ vec2 p=rot(uR)*(v-uC)*uZ,k=pattern(0.,p); float x=clamp(k.x*uAmp,0.,1.); x=mix(x,smoothstep(.42,.58,x),uHard); vec3 c=mix(P[0],P[1],x); c=mix(c,P[3],AC*uAC); c=mix(c,P[2],LT*uLT); c*=1.-BK*uBK; c=mix(c,P[0],uDim*smoothstep(1.1,.2,length(v))); gl_FragColor=vec4(c,1.); }'});
   for(const k in U)(mat.uniforms[k]||={}).value=U[k].value;mat.uniformsNeedUpdate=true;mesh.material=mat;gl.setPixelRatio(1);gl.setSize(size*ss,size*ss,false);gl.render(sc,cam);
   const d=document.createElement('canvas');d.width=d.height=size;const x=d.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(gl.domElement,0,0,size,size);return d}},base);
 const list=JSON.parse(fs.readFileSync(dir+'/lista.json')).filter((o,i)=>i%part[1]===part[0]);
 for(const o of list){const png=await p.evaluate(([o,s])=>draw(o,s).toDataURL(),[o,size]);fs.writeFileSync(`${dir}/${o.id}.png`,Buffer.from(png.split(',')[1],'base64'))}
 console.log(list.length);await b.close();srv.close()})();
