"use strict";
/* MIB · 실사 젬 3D — 원석 사진의 윤곽을 부풀려 입체를 빚고, 2D 실사 젬과 같은 겉면(결·색·연마)을 모든 방향에서 입힌다.
   사진은 앞면뿐이라 옆면은 같은 사진을 옆·위 방향으로 다시 비춰 이어 붙인다(세 방향 투영). three.js r147 전역(THREE)을 쓴다. */
const G3P_CUTZ=(u,cut)=>{/* 별·하트 컷: 테이블 + 경사면 */const d=Math.max(0,1-u);return Math.min(1,.1+d*1.8)};
const G3P_DEPTH={opal:.44,amber:.42,lapis:.46,quartz:.40,rose:.46,jade:.44,amethyst:.60,agate:.44,obsidian:.46};/* 반두께 = 짧은 변 × 값 */
const G3P_FACET={opal:16,quartz:9,obsidian:16,rose:20,amethyst:0};
const G3P_CLEAR={opal:.5,amber:.8,quartz:.8,rose:.35,jade:.2,amethyst:.45,agate:.15,lapis:0,obsidian:.25};

async function g3Canvas(svgOrUrl,w,h,isSvg){const url=isSvg?URL.createObjectURL(new Blob([svgOrUrl.replace("<svg ",`<svg width="${w}" height="${h}" `)],{type:"image/svg+xml"})):svgOrUrl;
 try{const im=new Image();await new Promise((res,rej)=>{im.onload=res;im.onerror=()=>rej(new Error("g3_img"));im.src=url});if(im.decode)await im.decode().catch(()=>{});
  const c=document.createElement("canvas");c.width=w;c.height=h;const x=c.getContext("2d",{willReadFrequently:true});
  for(let i=0;i<5;i++){x.clearRect(0,0,w,h);x.drawImage(im,0,0,w,h);if(x.getImageData(w>>1,h>>1,1,1).data[3]>120)return c;await new Promise(r=>setTimeout(r,120))}throw new Error("g3_blank")}finally{if(isSvg)URL.revokeObjectURL(url)}}
/* 투명한 바깥을 가장자리 색으로 메워, 옆으로 돌렸을 때 빈 자리가 비치지 않게 */
function g3Bleed(c){const o=document.createElement("canvas");o.width=c.width;o.height=c.height;const x=o.getContext("2d");const w=c.width,h=c.height;for(let k=1.7;k>=1;k-=.05)x.drawImage(c,w*(1-k)/2,h*(1-k)/2,w*k,h*k);x.drawImage(c,0,0);return o}

/* 윤곽 + 밝기 → 닫힌 입체 (단위: 그림 좌표, 가운데가 원점, y는 위) */
function g3Body(THREE,A,c,seed){const w=c.width,h=c.height,D=c.getContext("2d").getImageData(0,0,w,h).data,W=A.w,H=W*A.ar;const al=(x,y)=>x<0||y<0||x>=w||y>=h?0:D[((y|0)*w+(x|0))*4+3];
 const lum=(u,v)=>{let s=0,n=0;const px=u*w,py=v*h,r=w*.012;for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const x=(px+a*r)|0,y=(py+b*r)|0;if(al(x,y)>120){const i=(y*w+x)*4;s+=(D[i]*.3+D[i+1]*.59+D[i+2]*.11)/255;n++}}return n?s/n:.5};
 const NT=A.f==="amethyst"?256:160,NP=A.f==="amethyst"?110:56,cx=w/2,cy=h/2,rad=[];for(let i=0;i<NT;i++){const t=i/NT*Math.PI*2,dx=Math.cos(t),dy=Math.sin(t);let r=Math.hypot(w,h)/2;while(r>4&&al(cx+dx*r,cy+dy*r)<130)r-=1;rad.push(r)}
 /* 가장자리의 잔굴곡은 테두리 근처에만 — 안쪽까지 골이 지지 않게 */
 const SM=Math.round(NT/9),soft=rad.map((_,i)=>{let a=0,n=0;for(let k=-SM;k<=SM;k++){const w=SM+1-Math.abs(k);a+=rad[(i+k+NT)%NT]*w;n+=w}return a/n});
 const R=rng("g3|"+A.f+"|"+(seed%7)),nF=G3P_FACET[A.f]==null?0:G3P_FACET[A.f],pl=[];for(let i=0;i<nF;i++){const a=(i+R()*.8)/nF*Math.PI*2*2.4,e=.25+R()*1.0;const n=[Math.cos(a)*Math.cos(e),Math.sin(a)*Math.cos(e),Math.sin(e)*(i%2?1:-1)];pl.push([...n,.83+R()*.09])}
 if(A.cut)pl.length=0;const T=Math.min(W,H)*(A.cut?.27:G3P_DEPTH[A.f]||.44),bump=A.f==="amethyst"?.75:A.f==="rose"?.22:.05,col=A.f==="quartz"?.45:.8;const P=[],I=[];
 const add=(ph,t)=>{const i=((t%NT)+NT)%NT,th=i/NT*Math.PI*2,sp=Math.sin(ph),cp=Math.cos(ph),e=clamp((sp-.72)/.28,0,1),ed=e*e*(3-2*e),rr=A.cut?rad[i]:soft[i]*(1-ed)+rad[i]*ed;
  let ux=Math.cos(th)*Math.pow(sp,.92),uy=-Math.sin(th)*Math.pow(sp,.92),z=Math.sign(cp)*Math.pow(Math.abs(cp),col);
  if(A.cut)z=Math.abs(cp)<.02?0:Math.sign(cp)*G3P_CUTZ(Math.pow(sp,.92));
  /* 세공된 돌은 평면으로 깎는다(방사 방향으로만 줄어들어 접히지 않는다) */
  let f=1;for(const [a,b,c2,d] of pl){const q=a*ux+b*uy+c2*z;if(q>d)f=Math.min(f,d/q)}ux*=f;uy*=f;z*=f;
  const x=ux*rr*.985/w*W,y=uy*rr*.985/h*H;z+=(lum(.5+x/W,.5-y/H)-.5)*bump*Math.sqrt(Math.abs(cp))*Math.sign(z||1);P.push(x,y,z*T)};
 add(0,0);for(let j=1;j<NP;j++)for(let i=0;i<NT;i++)add(j/NP*Math.PI,i);add(Math.PI,0);
 const V=(j,i)=>1+(j-1)*NT+(i%NT),last=P.length/3-1;for(let i=0;i<NT;i++){I.push(0,V(1,i+1),V(1,i));I.push(last,V(NP-1,i),V(NP-1,i+1))}
 for(let j=1;j<NP-1;j++)for(let i=0;i<NT;i++)I.push(V(j,i),V(j,i+1),V(j+1,i),V(j,i+1),V(j+1,i+1),V(j+1,i));
 const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(P,3));g.setIndex(I);g.computeVertexNormals();return {geo:g,T,W,H}}

const G3P_VS=`varying vec3 vL;varying vec3 vN;varying vec3 vWN;varying vec3 vV;void main(){vL=position;vN=normal;vWN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`;
/* 스팟 조명 세기(0~1) — 돌·금속 셰이더가 함께 본다 */
const G3_SPOT={value:0};
const G3P_FS=`precision highp float;uniform float spot;uniform sampler2D map;uniform vec2 sz;uniform float gloss,clear,dim;uniform vec3 rim,deep;varying vec3 vL;varying vec3 vN;varying vec3 vWN;varying vec3 vV;
vec3 T(vec2 p){return texture2D(map,clamp(p/sz+.5,.02,.98)).rgb;}
vec3 tri(vec3 p,vec3 n){vec3 w=pow(abs(n),vec3(3.));w/=w.x+w.y+w.z;return T(p.xy)*w.z+T(vec2(p.z*.9+p.x*.25,p.y))*w.x+T(vec2(p.x,p.z*.9+p.y*.25))*w.y;}
void main(){vec3 n=normalize(vN),N=normalize(vWN),V=normalize(vV);vec3 c=tri(vL,n);
 float e=sz.x*.006;vec3 L=vec3(.3,.59,.11);vec2 q=abs(n.z)>.5?vL.xy:vec2(vL.z*.9+vL.x*.25,vL.y);vec2 gr=vec2(dot(T(q+vec2(e,0.)),L)-dot(T(q-vec2(e,0.)),L),dot(T(q+vec2(0.,e)),L)-dot(T(q-vec2(0.,e)),L));vec3 X=normalize(cross(vec3(0.,1.,0.),N)+1e-4),Y=cross(N,X);vec3 g=normalize(N-(X*gr.x+Y*gr.y)*.55);
 vec3 ins=tri(vL*.72-V*sz.y*.10,n);c=mix(c,max(c*.55+ins*.55,ins*.9),clear*.38);
 float d=max(0.,dot(N,normalize(vec3(-.45,.75,.65)))),b=max(0.,dot(N,normalize(vec3(.6,.1,-.8))));
 c*=.66+.42*d+.14*b;float f=pow(1.-max(0.,dot(N,V)),3.);
 c=mix(c,c*c*1.15+deep*.10,.35*(1.-d)*(1.-clear));c+=rim*f*(.22+.30*clear);
 vec3 r=reflect(-V,g);float box=smoothstep(.80,.97,dot(r,normalize(vec3(-.55,.62,.56))));float win=smoothstep(.93,.99,dot(r,normalize(vec3(.72,.38,.58))));float sky=smoothstep(.2,1.,r.y)*.10;
 c+=vec3(1.,.985,.95)*gloss*(box*.21+win*.22+sky*.8);float top=max(0.,dot(N,normalize(vec3(.08,.86,.5))));c*=1.+spot*(-.20+.58*top);float mx=max(c.r,max(c.g,c.b));if(mx>.72)c*=(.72+.24*(1.-exp(-(mx-.72)*2.2)))/mx;c+=vec3(1.,.95,.84)*spot*gloss*smoothstep(.86,.985,dot(r,normalize(vec3(.06,.9,.43))))*.5;c+=rim*spot*clear*pow(top,2.)*.10;gl_FragColor=vec4(c*dim,1.);}`;
const G3P_MF=`precision highp float;uniform float spot;uniform vec3 a,b,c,e;varying vec3 vL;varying vec3 vN;varying vec3 vWN;varying vec3 vV;void main(){vec3 N=normalize(vWN),V=normalize(vV);if(dot(N,V)<0.)N=-N;vec3 r=reflect(-V,N);float s=.5+.5*sin(r.x*5.2+r.y*2.2+1.1);float h=smoothstep(-.9,.9,r.y);float t=s*.55+h*.55;vec3 m=t<.35?mix(e,c,t/.35):t<.7?mix(c,b,(t-.35)/.35):mix(b,a,min(1.,(t-.7)/.35));m+=a*pow(max(0.,dot(r,normalize(vec3(-.5,.65,.55)))),24.)*.6;float in_=smoothstep(.15,.9,vN.y*-sign(dot(normalize(vWN),V)))*.0+(N.y>.25?smoothstep(58.,16.,length(vL.xz))*.62:0.);m*=1.-in_;m*=1.+spot*(-.12+.42*max(0.,N.y)+.2*max(0.,r.y));gl_FragColor=vec4(m,1.);}`;

async function buildPhotoGem3D(THREE,g,seed){const P=gfxPlan(g,seed),s=P.s,A=s.A,lay=gpLayout(s),W=A.w,H=W*A.ar;
 const [stone0,gold,...sat]=await Promise.all([gpAsset(A.f),s.grain?gpAsset("gold"):"",...s.sats.map(a=>gpAsset(a.f+"-s"))]);
 const stone=await gpStone(A,stone0),inner2=gpInner(P,512);const tw=A.ar>1?Math.round(1024/A.ar):1024,th=Math.round(tw*A.ar);const raw=await g3Canvas(stone,300,Math.round(300*A.ar));const body=g3Body(THREE,A,raw,s.seed);
 const tex=async(up,main)=>{const c=g3Bleed(await g3Canvas(gpCompose(s,{stone,inner:inner2,gold,sat:{},small:false},"t"+(up?1:0)+(main?1:0)+Date.now()%1e6,{up,main}),tw,th,true));const t=new THREE.CanvasTexture(c);t.anisotropy=8;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;return t};
 const needUp=lay.stones.some(q=>q.up),needAt=lay.stones.some(q=>!q.up);const same=s.stage>=3;const mq=lay.stones.find(q=>q.main),tAt=needAt||same?await tex(0):null,tUp=needUp?(same?tAt:await tex(1)):null,tMain=inner2?await tex(mq.up,1):mq.up?tUp:tAt;
 const col=h=>{const c=new THREE.Color(h);return new THREE.Vector3(c.r,c.g,c.b)};
 const V3=THREE.Vector3,grp=new THREE.Group(),K=1.24/50;/* 그림 안 좌표 → 무대 단위 */
 const inner=new THREE.Group();inner.scale.setScalar(K);inner.position.set(0,(107.5-201)/50+187*K,0);grp.add(inner);/* inner: x-100, -y */
 const R=rng("g3pos|"+s.seed),n=lay.stones.length;
 const met0=s.setting>0;lay.stones.forEach((q,i)=>{const mat=new THREE.ShaderMaterial({vertexShader:G3P_VS,fragmentShader:G3P_FS,uniforms:{spot:G3_SPOT,map:{value:q.main?tMain:q.up?tUp:tAt},sz:{value:new THREE.Vector2(W,H)},gloss:{value:[0,.04,.3,.7,.9,1,1.08,1.15][s.stage]},clear:{value:(G3P_CLEAR[A.f]||0)*(s.stage<2?.2:s.tex==="유백"?.5:1)},dim:{value:1-q.dim*.6},rim:{value:col(s.c.light)},deep:{value:col(s.c.deep)}}});
  const m=new THREE.Mesh(body.geo,mat);const M=new THREE.Matrix4(),mk=f=>{const t=new THREE.Matrix4();f(t);M.multiply(t)};
  /* 뒤집힌 돌은 거울상 대신 반 바퀴 돌려 놓는다 — 군집의 돌마다 다른 면이 보인다 */
  const twist=q.main?0:(R()-.5)*.9,zo=q.main?(n>1?13:0):[-12,-9,-20,4][i%4];
  mk(t=>t.makeTranslation(q.x-100,-q.y-(met0?(A.cut?1:5):0),zo));mk(t=>t.makeRotationY((q.f<0?Math.PI:0)+twist));
  if(q.up){mk(t=>t.makeScale(q.z*lay.sc,q.z*lay.sc,q.z*lay.sc));mk(t=>t.makeRotationZ(-(A.rot+q.r)*Math.PI/180));mk(t=>t.makeScale(lay.hs,lay.ws,1));mk(t=>t.makeTranslation(W*(.5-A.ax),H*(A.ay-.5),0))}
  else{mk(t=>t.makeRotationZ((q.f<0?1:-1)*q.r*Math.PI/180));mk(t=>t.makeScale(q.z*lay.ws,q.z*lay.hs,q.z));mk(t=>t.makeTranslation(0,H/2,0))}
  m.matrixAutoUpdate=false;m.matrix.copy(M);inner.add(m);if(q.main)grp.userData.front=zo+body.T*q.z*(q.up?lay.sc:1)});
 const met=[null,["#f4f6f8","#b9c0c8","#7c858f","#4f575f"],["#fdeebb","#d9ae4f","#9a6f20","#5f4210"],["#fbfcfc","#cfd8dc","#92a1a9","#5b6970"],["#fdeebb","#d9ae4f","#9a6f20","#5f4210"],["#fff3c4","#e0b548","#a37420","#5f4210"]][s.setting];
 if(met){const pts=[[0,-186],[30,-186],[40,-184.5],[49,-179],[55,-171],[58,-163],[57.6,-162.2],[56.4,-162.6],[53.5,-166],[47,-169.5],[34,-171.4],[0,-172]].map(([x,y])=>new THREE.Vector2(x,y));
  const mm=new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(60),96),new THREE.ShaderMaterial({vertexShader:G3P_VS,fragmentShader:G3P_MF,side:THREE.DoubleSide,uniforms:{spot:G3_SPOT,a:{value:col(met[0])},b:{value:col(met[1])},c:{value:col(met[2])},e:{value:col(met[3])}}}));inner.add(mm);
  if(s.setting>=4)for(let i=0;i<14;i++){const a=i/14*Math.PI*2,b=new THREE.Mesh(new THREE.SphereGeometry(2.1,16,12),new THREE.MeshPhysicalMaterial({color:Object.values(STONES)[(i*2+1)%9].base,roughness:.08,clearcoat:1}));b.position.set(Math.cos(a)*54.4,-173,Math.sin(a)*54.4);inner.add(b)}}
 /* 바닥 그늘 */
 const sh=document.createElement("canvas");sh.width=sh.height=128;{const x=sh.getContext("2d"),gr=x.createRadialGradient(64,64,10,64,64,64);gr.addColorStop(0,"rgba(0,0,0,.55)");gr.addColorStop(1,"rgba(0,0,0,0)");x.fillStyle=gr;x.fillRect(0,0,128,128)}
 const shade=new THREE.Mesh(new THREE.PlaneGeometry(150,150),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(sh),transparent:true,depthWrite:false}));shade.rotation.x=-Math.PI/2;shade.position.y=met?-186.5:-lay.floor-10;shade.renderOrder=-1;inner.add(shade);
 /* 상징: 앞면에 새겨져 돌과 함께 돈다 */
 if(s.sym&&s.stage>1){const SY=(a,w,o,x="")=>`<g stroke="${a}" stroke-width="${w}" stroke-opacity="${o}" ${x}>${s.sym}</g>`;const c=await g3Canvas(`<svg viewBox="-3 -3 36 36" xmlns="http://www.w3.org/2000/svg" fill="none" stroke-linecap="round" stroke-linejoin="round"><defs><linearGradient id="a" gradientUnits="userSpaceOnUse" x1="2" y1="2" x2="28" y2="28"><stop stop-color="#B98427"/><stop offset=".2" stop-color="#FFF6D2"/><stop offset=".5" stop-color="#8A5A14"/><stop offset=".75" stop-color="#FFF6D2"/><stop offset="1" stop-color="#B98427"/></linearGradient></defs>${s.gs?(s.gs===2?SY("#FFC34A",7,.16)+SY("#FFD77A",5,.25)+SY("#FFE9A8",3.4,.4):"")+SY("#3c2402",2.6,.5,'transform="translate(.45 .75)"')+SY("url(#a)",2,1)+SY("#FFF8DC",.5,.95,'transform="translate(-.25 -.4)"'):SY("#fff",2.1,.34,'transform="translate(.45 .6)"')+SY("#1c0f02",2.3,.5,'transform="translate(-.25 -.35)"')+SY("url(#a)",1.35,.95)}</svg>`,256,256,true).catch(()=>null)||null;
  if(c){const z=36*lay.sy[2]*lay.sc,p=new THREE.Mesh(new THREE.PlaneGeometry(z,z),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false}));p.position.set(lay.sy[0]-100,-lay.sy[1],grp.userData.front+.6);p.renderOrder=3;inner.add(p)}}
 /* 인연석: 작은 실물 돌이 둘레를 돈다 */
 const orbit=new THREE.Group();await Promise.all(s.sats.map(async(a,i)=>{const c=await g3Canvas(sat[i],160,Math.round(160*a.ar)).catch(()=>null);if(!c)return;const t=new THREE.CanvasTexture(c);const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true}));const w=a.ar>1?.2:.3;sp.scale.set(w,w*a.ar,1);const an=i/s.sats.length*Math.PI*2;sp.position.set(Math.cos(an)*1.78,.12+Math.sin(i*2.1)*.22,Math.sin(an)*1.78);orbit.add(sp)}));
 /* 발현 가운데 물건으로 설 수 있는 것은 진짜 입체로: 은고리·쌍둥이 달·왕관 */
 const metal=m=>new THREE.ShaderMaterial({vertexShader:G3P_VS,fragmentShader:G3P_MF,side:THREE.DoubleSide,uniforms:{spot:G3_SPOT,a:{value:col(m[0])},b:{value:col(m[1])},c:{value:col(m[2])},e:{value:col(m[3])}}});
 if(P.aw.has("silver")){const r=new THREE.Group();[[74,1.7],[70.4,.7],[78,.6]].forEach(([q,w])=>{const m=new THREE.Mesh(new THREE.TorusGeometry(q,w,14,140),metal(GFX_SILVER));m.scale.z=.45;r.add(m)});r.rotation.x=Math.PI/2-.16;r.rotation.y=.14;r.position.y=-lay.floor+30;inner.add(r)}
 if(P.aw.has("moons"))for(let i=0;i<2;i++){const c=document.createElement("canvas");c.width=c.height=128;c.getContext("2d").scale(128/40,128/40);gfxMoon(c.getContext("2d"),20,20,7.4,i,s.seed+i);const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false}));sp.scale.setScalar(.62+i*.16);const a=.6+i*Math.PI;sp.position.set(Math.cos(a)*1.66,.35-i*.3,Math.sin(a)*1.66);orbit.add(sp)}
 if(P.aw.has("crown")){const k=new THREE.Group(),gm=metal(GFX_GOLD),N=5,pos=[],idx=[],SEG=100;for(let i=0;i<=SEG;i++){const a=i/SEG*Math.PI*2,t=Math.pow(Math.abs(Math.cos(a*N/2)),1.8),h=6+t*10,o=1+t*.16;pos.push(Math.cos(a)*13,0,Math.sin(a)*13,Math.cos(a)*13*o,h,Math.sin(a)*13*o);if(i<SEG){const q=i*2;idx.push(q,q+1,q+2,q+1,q+3,q+2)}}const ge=new THREE.BufferGeometry();ge.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));ge.setIndex(idx);ge.computeVertexNormals();k.add(new THREE.Mesh(ge,gm));[0,2.6].forEach((y,i)=>{const m=new THREE.Mesh(new THREE.TorusGeometry(13.2,i?.6:1.2,12,80),gm);m.rotation.x=Math.PI/2;m.position.y=y;k.add(m)});
  const bead=(c,r,x,y,z)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(r,18,14),new THREE.MeshPhysicalMaterial({color:c,roughness:.12,clearcoat:1,emissive:c,emissiveIntensity:.25}));m.position.set(x,y,z);k.add(m)};for(let i=0;i<N;i++){const a=i/N*Math.PI*2,b=a+Math.PI/N;bead(0xf4ede0,1.7,Math.cos(a)*15.2,17,Math.sin(a)*15.2);bead(i%2?0x2f7fd0:0xd42b5c,1.6,Math.cos(a)*13.6,5.4,Math.sin(a)*13.6);bead(0xf4ede0,.9,Math.cos(b)*13.5,4.6,Math.sin(b)*13.5)}
  /* 가장 높은 꼭짓점 바로 위에 살짝 기울여 얹는다 */let best=[0,-1e9,0];const v=new THREE.Vector3();inner.children.forEach(m=>{if(!(m.material&&m.material.uniforms&&m.material.uniforms.gloss))return;const p=m.geometry.attributes.position;for(let i=0;i<p.count;i+=3){v.fromBufferAttribute(p,i).applyMatrix4(m.matrix);if(v.y>best[1])best=[v.x,v.y,v.z]}});k.position.set(best[0],best[1]-5,best[2]);k.rotation.z=-.1;inner.add(k)}
 /* 돌 표면의 반짝임: 도드라진 자리 몇 곳에서 번갈아 빛난다 */
 const fl=document.createElement("canvas");fl.width=fl.height=128;gfxFlare(fl.getContext("2d"),64,64,50,"#FFE2A8",1);const ft=new THREE.CanvasTexture(fl),glints=[],Q=rng("glint|"+s.seed),ms=inner.children.filter(m=>m.material&&m.material.uniforms&&m.material.uniforms.gloss);
 for(let i=0;i<[0,0,0,4,6,9,12,16][s.stage];i++){const m=ms[i%ms.length],p=m.geometry.attributes.position,v=new THREE.Vector3().fromBufferAttribute(p,Math.floor(Q()*p.count)).multiplyScalar(1.03).applyMatrix4(m.matrix);const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:ft,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));sp.position.copy(v);sp.userData={p:Q()*6.28,s:7+Q()*9,w:.5+Q()*.9};sp.scale.setScalar(sp.userData.s);inner.add(sp);glints.push(sp)}
 return {grp,orbit,plan:P,glints,ft}}

/* 젬 둘레에 떠도는 빛 먼지 — 돌 뒤로 가면 가려진다 */
function g3Dust(THREE,P){const n=[0,0,12,26,44,70,100,140][P.s.stage]+(P.aw.has("dust")?60:0)+(P.aw.has("firefly")?20:0),R=rng("dust|"+P.s.seed),pos=[],col=[],sz=[],ph=[];for(let i=0;i<n;i++){const a=R()*6.283,r=1.05+R()*1.0,c=new THREE.Color(i%3?"#FFCF77":P.glow);pos.push(Math.cos(a)*r,-1.3+R()*2.9,Math.sin(a)*r);col.push(c.r,c.g,c.b);sz.push(.02+R()*R()*.085);ph.push(R()*6.28)}
 const g=new THREE.BufferGeometry();[["position",pos,3],["color",col,3],["size",sz,1],["ph",ph,1]].forEach(([k,v,z])=>g.setAttribute(k,new THREE.Float32BufferAttribute(v,z)));
 return new THREE.Points(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{t:{value:0},h:{value:600}},vertexShader:`attribute float size;attribute vec3 color;attribute float ph;uniform float t,h;varying vec3 c;varying float a;void main(){vec3 p=position;float y=p.y+1.3+t*.045*(1.+sin(ph));p.y=mod(y,2.9)-1.3;p.x+=.05*sin(t*.5+ph);c=color;a=(.45+.55*sin(t*(1.+.5*sin(ph))+ph*3.))*smoothstep(-1.3,-.9,p.y)*smoothstep(1.6,1.1,p.y);vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=size*h*projectionMatrix[1][1]/-v.z;}`,fragmentShader:`precision highp float;varying vec3 c;varying float a;void main(){float d=length(gl_PointCoord-.5)*2.;float g=exp(-d*d*5.)-.0067;gl_FragColor=vec4(mix(c,vec3(1.),exp(-d*d*40.)),max(0.,a*g));}`}))}


/* 무대: 뒤에는 2D와 같은 연출 그림(빛살·금속 고리·휘장), 둘레에는 빛 먼지, 가운데 실사 젬. tick(t,rx,ry)이 모두 움직인다 */
async function photoStage3D(THREE,scene,g,seed,cam,aspect,px){const {grp,orbit,plan,glints}=await buildPhotoGem3D(THREE,g,seed);const half=Math.tan(16*Math.PI/180),d=Math.max(2.15*1.05/half,2*1.08/(half*aspect));cam.position.set(0,0,d);cam.lookAt(0,0,0);scene.add(grp);scene.add(orbit);
 const plane=(part,z,o)=>{const k=(d-z)/d,t=new THREE.CanvasTexture(gfxCanvas(plan,part,1000,true));t.encoding=THREE.LinearEncoding;const m=new THREE.Mesh(new THREE.PlaneGeometry(4*k,4.3*k),new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{m:{value:t},o:{value:1}},vertexShader:"varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",fragmentShader:"uniform sampler2D m;uniform float o;varying vec2 u;void main(){vec4 c=texture2D(m,u);gl_FragColor=vec4(c.rgb,c.a*o);}"}));
   /* 그림 속 고리의 중심(100,98)을 축으로 돌게 */const dy=4.3*k*(.5-98/215);m.geometry.translate(0,-dy,0);m.position.set(0,dy,z);m.renderOrder=o;scene.add(m);return m};
 const halo=plane("halo",-2.4,-6),ring=plane("ring",-2.2,-5),front=plane("front",1.9,10),dust=g3Dust(THREE,plan);dust.material.uniforms.h.value=(px||600)/2;dust.renderOrder=4;scene.add(dust);
 const tick=(t,rx,ry)=>{grp.rotation.set(rx,ry,0);orbit.rotation.set(rx,ry*.6+t*.12,0);ring.rotation.z=-t*.04;halo.material.uniforms.o.value=.88+.12*Math.sin(t*.9);front.material.uniforms.o.value=.7+.3*Math.sin(t*1.3);dust.rotation.y=ry*.5+t*.05;dust.material.uniforms.t.value=t;glints.forEach(s=>{const u=s.userData,v=Math.pow(Math.max(0,Math.sin(t*u.w+u.p)),6);s.material.opacity=v;s.scale.setScalar(u.s*(.5+v*.7))})};
 return {grp,tick}}
