"use strict";
/* MIB · 실사 젬 — 원석 사진(img/gems) 위에 개인 속성(색조·결·질·빛·상·연마·받침)을 얹어 한 장의 그림으로 굽는다.
   · 같은 젬은 한 번만 굽고 이 기기(Cache Storage)에 둔다. 굽기 전·실패 시에는 벡터 젬(gemSVG)이 그대로 보인다.
   · 켜는 범위는 settings.gem_style = {"mode":"admin"|"all"|"off"} (운영 콘솔 › 설정). */
const GP_VER="5";
/* ar 세로/가로 · w 그릴 너비 · rot 세울 때 회전 · ax,ay 세웠을 때 바닥에 닿는 점 · tint 개인 색을 섞는 정도 · solo 사진 자체가 군집 */
const GP_STONES={
 "오팔":{f:"opal",ar:.769,w:150,rot:124,ax:.80,ay:.12,tint:.36,fire:1},
 "호박":{f:"amber",ar:.588,w:150,rot:104,ax:.97,ay:.58,tint:.14,fire:.35},
 "청금석":{f:"lapis",ar:.461,w:160,rot:99,ax:.97,ay:.55,tint:.14,fire:.2},
 "수정":{f:"quartz",ar:1.213,w:86,rot:0,ax:.5,ay:1,tint:.2,fire:.7},
 "장미석":{f:"rose",ar:.606,w:150,rot:101,ax:.96,ay:.55,tint:.16,fire:.35},
 "비취":{f:"jade",ar:.512,w:156,rot:101,ax:.97,ay:.55,tint:.16,fire:.25},
 "자수정":{f:"amethyst",ar:.568,w:160,rot:0,ax:.5,ay:.97,tint:.2,fire:.5,solo:1},
 "마노":{f:"agate",ar:.47,w:158,rot:101,ax:.97,ay:.55,tint:.1,fire:.25},
 "흑요석":{f:"obsidian",ar:.604,w:150,rot:106,ax:.95,ay:.62,tint:.12,fire:.3}};
const GP={known:false,mode:"off",role:"",on(){return this.mode==="all"||(this.mode==="admin"&&this.role==="admin")}};
try{const v=localStorage.getItem("mib_gemphoto");GP.known=v!=null;if(v==="1")GP.mode="all"}catch(e){}
function gpSet(mode,role){const was=GP.on(),knew=GP.known;GP.known=true;GP.mode=["all","admin"].includes(mode)?mode:"off";GP.role=role||"";try{localStorage.setItem("mib_gemphoto",GP.on()?"1":"0")}catch(e){}if(GP.on()!==was||!knew)window.dispatchEvent(new Event("mib:gemstyle"))}

const gpData=new Map();
function gpAsset(n){if(!gpData.has(n))gpData.set(n,fetch("img/gems/"+n+".webp?v="+GP_VER).then(r=>{if(!r.ok)throw new Error("gem_asset");return r.blob()}).then(b=>new Promise((res,rej)=>{const f=new FileReader();f.onload=()=>res(f.result);f.onerror=rej;f.readAsDataURL(b)})).catch(e=>{gpData.delete(n);throw e}));return gpData.get(n)}

/* 젬 → 그리기에 필요한 값. 색 규칙은 gemSVG와 같다 */
function gpSpec(g,seed){g=g||{};const name=GP_STONES[g.stone]?g.stone:"오팔";const T=gemTraits(g,seed);let st=STONES[name];const v=variantOf(name,T);if(v.base)st={...st,base:v.base,light:v.light,deep:v.deep,tint:v.tint};
 const fp=g.fp||{hue:0,sat:0,ws:1,hs:1,tilt:0,side:2,mod:[.5]};const c={};["base","light","deep"].forEach(k=>c[k]=hueShift(hueShift(st[k],fp.hue||0,fp.sat||0),T.hueX,0));
 const mk=g.marks||{};const others=STONE_NAMES.filter(n=>n!==g.stone);
 const AW=awakenings(g,seed,clamp(Math.round(g.polish||g.stage||3),1,7)).map(a=>a.k),cut=AW.includes("star")?"star":AW.includes("heart")?"heart":"",A0=GP_STONES[name];
 return {A:cut?{...A0,ar:1,w:98,rot:0,ax:.5,ay:1,solo:0,cut}:A0,gs:AW.includes("glowsym")?2:AW.includes("goldsym")?1:0,c,fp,form:FORMS.includes(g.form)?g.form:"덩이",tex:g.texture,light:g.light,grain:clamp(Math.round(g.grain||0),0,7),sym:SYMBOLS.includes(g.symbol)?glyph(g.symbol):"",
  stage:clamp(Math.round(g.polish||g.stage||3),1,7),setting:clamp(mk.setting||0,0,5),aura:clamp(mk.aura||0,0,5),sats:[...Array(clamp(mk.sat||0,0,5))].map((_,i)=>GP_STONES[others[(i*3)%others.length]]),seed:Math.floor(rng("photo|"+seed+"|"+(fp.mod||[]).join())()*1e6)+7}}
/* 돌의 꼭대기 높이(200×215 좌표) — 왕관 같은 앞쪽 장식을 맞출 때 쓴다 */
const GP_CUTTOP=92;
function gpTop(g,seed){const s=GP_STONES[g&&g.stone]||GP_STONES["오팔"],n=s.rot===0,f=(g||{}).form,u=seed!=null&&gpSpec(g,seed).A.cut?GP_CUTTOP:s.solo?72:f==="군집"?(n?98:84):f==="결정"?104:n?92:72;const fl=((g||{}).marks||{}).setting?158:170;return 201+(fl-u*[1,.86,.9,.94,.97,1,1.02,1.04][clamp(Math.round((g||{}).polish||3),1,7)]-187)*1.24}

/* 돌들의 자리 — 평면 그림(gpCompose)과 3D(gem3dphoto.js)가 같이 쓴다. up=세운 돌, f=좌우 뒤집기, r=기울기, main=앞의 큰 돌 */
function gpLayout(s){const {A,fp,stage,form}=s,W=A.w,H=W*A.ar,ws=fp.ws||1,hs=fp.hs||1,tilt=fp.tilt||0,flip=(fp.mod||[.5])[0]<.3?-1:1,native=A.rot===0;
 const sc=[0,.86,.9,.94,.97,1,1.02,1.04][stage],floor=s.setting?158:170,opal=A.f==="opal";
 /* 세운 돌의 가운데가 접시 한가운데에 오도록 옮길 거리 */
 const lean=r=>{const t=(A.rot+r)*Math.PI/180;return (.5-A.ax)*W*hs*Math.cos(t)-(.5-A.ay)*H*ws*Math.sin(t)};
 const U=(x,y,z,f,r,dim)=>({up:1,x,y,z,f,r,dim:dim||0}),L=(x,y,z,f,r)=>({up:0,x,y,z,f,r,dim:0});let stones,sy,top;
 if(A.cut){stones=[L(100,floor+(A.cut==="star"?21:17),1.06*sc,1,tilt*.4)];sy=[100,floor+19-54*sc,.74];top=floor-GP_CUTTOP*sc}
 else if(A.solo){stones=[L(100,floor+11,.84*sc,flip,tilt*.25)];sy=[100,floor-26,.72];top=floor-72*sc}
 else if(form==="군집"){const n=clamp(fp.side||2,2,4);
  const S=(native?[[66,floor+7,.64,-1,-11],[135,floor+7,.60,1,11],[78,floor+2,.86,1,-5],[124,floor+3,.80,-1,6]]:[[72,floor+8,.60,-1,14],[124,floor+8,.56,1,15],[99,floor+2,.70,1,-4],[137,floor+9,.42,1,30]]).slice(0,n);
  stones=[...S].sort((a,b)=>a[1]-b[1]).map(([x,y,z,f,r],i)=>U(x,y,z,f*flip,f*flip>0||!native?r:-r,i?.08:.16));stones.push(native?U(101,floor+11,.92,flip,tilt*.3):L(101,floor+10,.74*sc,flip,tilt*.3+flip*(opal?9:4)));
  sy=native?[101,floor-46,.72]:[101,floor-24,.68];top=floor-90*sc}
 else if(form==="결정"){stones=[U(100+(native?0:flip*((opal?8:4)-.86*sc*lean(tilt*.5))),floor+(native?11:19),native?1.02:.86,flip,tilt*(native?.3:.5))];sy=[100,floor-50,.78];top=floor-104*sc}
 else{stones=[native?U(100,floor+11,.9,flip,tilt*.4):L(100,floor+10,.86*sc,flip,tilt*.4)];sy=[100,floor-(native?44:30),.76];top=floor-(native?92:78)*sc}
 stones[stones.length-1].main=1;return {stones,sc,floor,sy,top,flip,ws,hs}}

/* tile: 돌 한 개의 겉면만(W×H) — 3D 표면에 입힐 그림 */
function gpCompose(s,img,key,tile){
 const id="p"+key,{A,c,fp,stage,form}=s,W=A.w,H=W*A.ar,small=img.small;const R=rng("gp|"+s.seed);
 const [sat,bri,frost,crust,fire0]=[0,[.45,.84,.42,1,0],[.75,.94,.13,.9,0],[1,1,0,0,0],[1.06,1.02,0,0,.10],[1.12,1.03,0,0,.16],[1.18,1.04,0,0,.22],[1.22,1.05,0,0,.28]][stage];
 const fire=fire0*A.fire,con=A.f==="opal"?(stage===1?.9:stage===2?1.08:1.2+.05*(stage-3)):(stage===1?.85:stage===2?.95:1+.03*(stage-3));
 const k=(bri*con*(A.f==="opal"&&stage>1?1.08:1)).toFixed(3),o=(.5*(1-con)).toFixed(3),flip=(fp.mod||[.5])[0]<.3?-1:1,ws=fp.ws||1,hs=fp.hs||1,tilt=fp.tilt||0;
 const use=(n,x="")=>`<use href="#${id}${n}" ${x}/>`,box=`width="${W}" height="${H.toFixed(1)}"`;
 const stone=(t,dim,up,main)=>`<g transform="${t}"><g style="isolation:isolate"><g filter="url(#${id}g)">${use("i")}</g><g mask="url(#${id}m)"><rect ${box} fill="${c.base}" opacity="${A.tint}" style="mix-blend-mode:color"/>
  ${s.tex==="유백"||s.tex==="비단결"?`<rect ${box} filter="url(#${id}silk)" opacity="${s.tex==="비단결"?.13:.28}" style="mix-blend-mode:soft-light"/>`:""}${s.tex==="결정질"?`<rect ${box} filter="url(#${id}xt)" opacity=".13" style="mix-blend-mode:soft-light"/>`:""}
  ${fire?`<rect ${box} filter="url(#${id}f)" opacity="${fire.toFixed(2)}" style="mix-blend-mode:${small?"soft-light":"overlay"}"/>`:""}${s.grain&&stage>1?use("v",`opacity="${Math.min(1,.4+s.grain*.1).toFixed(2)}"`):""}
  ${main&&img.inner?`<image href="${img.inner[up?1:0]}" ${box} preserveAspectRatio="none"/>`:""}${frost?`<rect ${box} filter="url(#${id}r)" opacity="${frost}" style="mix-blend-mode:hard-light"/>`:""}${crust?`<g mask="url(#${id}${up?"cu":"cm"})"><rect ${box} filter="url(#${id}k)" opacity="${crust}"/></g>`:""}${dim?`<rect ${box} fill="${c.deep}" opacity="${dim}" style="mix-blend-mode:multiply"/>`:""}</g></g></g>`;
 const at=(x,y,z,f,r)=>`translate(${x} ${y}) rotate(${r.toFixed(1)}) scale(${(z*ws*f).toFixed(3)} ${(z*hs).toFixed(3)}) translate(${-W/2} ${-H.toFixed(1)})`;
 const up=(x,y,z,f,r)=>`translate(${x} ${y}) scale(${(f*z*sc).toFixed(3)} ${(z*sc).toFixed(3)}) rotate(${A.rot+r}) scale(${hs} ${ws}) translate(${(-W*A.ax).toFixed(1)} ${(-H*A.ay).toFixed(1)})`;
 const native=A.rot===0;const lay=gpLayout(s),{sc,floor,sy,top}=lay,body=lay.stones.map(q=>stone((q.up?up:at)(q.x,q.y,q.z,q.f,q.r),q.dim,q.up,q.main)).join("");
 const met=[null,["#f4f6f8","#b9c0c8","#7c858f","#4f575f"],["#fdeebb","#d9ae4f","#9a6f20","#5f4210"],["#fbfcfc","#cfd8dc","#92a1a9","#5b6970"],["#fdeebb","#d9ae4f","#9a6f20","#5f4210"],["#fff3c4","#e0b548","#a37420","#5f4210"]][s.setting];
 const BOWL="C156 176 146 183 138 185 Q100 191 62 185 C54 183 44 176 42 163",dish=d=>`<path d="${d}" fill="url(#${id}mt)"/><path d="${d}" fill="url(#${id}ms)"/>`;
 const ped=met?`<ellipse cx="100" cy="186" rx="60" ry="5" fill="#2a2418" opacity=".34" filter="url(#${id}b4)"/>${dish(`M42 163 L158 163 ${BOWL}Z`)}<ellipse cx="100" cy="163" rx="58" ry="9.5" fill="${met[1]}"/><ellipse cx="100" cy="164" rx="54.5" ry="7.9" fill="url(#${id}in)"/><ellipse cx="100" cy="163" rx="57.6" ry="9.2" fill="none" stroke="${met[0]}" stroke-width=".7"/>`:"";
 const lip=met?`${dish(`M42.6 164 A57.4 9.4 0 0 0 157.4 164 L158 163 ${BOWL}Z`)}<path d="M42.6 164 A57.4 9.4 0 0 0 157.4 164" fill="none" stroke="${met[0]}" stroke-width=".9" opacity=".9"/>${s.setting>=4?[64,82,100,118,136].map((x,i)=>{const j=Object.values(GP_STONES)[(i*2+1)%9];return `<ellipse cx="${x}" cy="${180.5-Math.abs(x-100)*.05}" rx="3" ry="2.6" fill="${Object.values(STONES)[(i*2+1)%9].base}" stroke="${met[2]}" stroke-width=".7"/><circle cx="${x-.9}" cy="${179.6-Math.abs(x-100)*.05}" r=".8" fill="#fff" opacity=".8"/>`}).join(""):""}`:"";
 const fl=met?floor+5:floor+9,rx=met?42:form==="결정"?34:58,dark=parseInt(c.base.slice(1,3),16)<90,gc=dark?c.light:c.base;
 const spill=s.light==="번짐"?`<ellipse cx="${flip>0?108:92}" cy="${met?190:fl+4}" rx="62" ry="5" fill="${gc}" opacity="${(.38+stage*.04).toFixed(2)}" filter="url(#${id}b8)"/>`:s.light==="물결"?[0,1,2].map(i=>`<ellipse cx="100" cy="${met?186:fl+1}" rx="${56+i*8}" ry="${6+i*1.5}" fill="none" stroke="${gc}" stroke-width="1.6" opacity="${.7-i*.2}" filter="url(#${id}b1)"/>`).join(""):"";
 let gl="";const ng=stage<3?0:(s.light==="반짝임"?2:1)+Math.floor((stage-3)*.8);for(let i=0;i<ng;i++){const x=100+((i+.15+R()*.7)/ng-.5)*(form==="결정"?46:92),y=top+16+R()*Math.max(10,floor-top-36),z=2.1+R()*2.2;gl+=`<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="${(z*.55).toFixed(1)}" fill="#fff" opacity=".45" filter="url(#${id}b1)"/><path d="M0 ${-z}Q.2 -.2 ${z} 0Q.2 .2 0 ${z}Q-.2 .2 ${-z} 0Q-.2 -.2 0 ${-z}Z" fill="#fff" opacity=".85"/></g>`}
 const SY=(a,w,x="")=>`<g stroke="${a}" stroke-width="${w}" ${x}>${s.sym}</g>`;const sym=s.sym&&stage>1?`<g transform="translate(${sy[0]} ${sy[1]}) scale(${(sy[2]*sc*(s.gs?1.12:1)).toFixed(3)}) translate(-15 -15)" fill="none" stroke-linecap="round" stroke-linejoin="round">${s.gs?`${s.gs===2?SY("#FFC34A",7,`opacity=".55" filter="url(#${id}b4)"`)+SY("#FFE9A8",3.6,`opacity=".9" filter="url(#${id}b1)"`):""}${SY("#3c2402",2.6,'transform="translate(.45 .75)" opacity=".55"')}${SY(`url(#${id}au)`,2)}${SY("#FFF8DC",.5,'transform="translate(-.25 -.4)" opacity=".95"')}`:/* 음각한 홈에 금을 채운 상감 */`${SY("#fff",2.1,'stroke-opacity=".38" transform="translate(.45 .6)"')}${SY("#1c0f02",2.3,'stroke-opacity=".5" transform="translate(-.25 -.35)"')}${SY(`url(#${id}au)`,1.35,'stroke-opacity=".8"')}`}</g>`:"";
 const ANG=[196,344,158,22,122],sats=s.sats.map((a,i)=>{const t=ANG[i]*Math.PI/180,w=a.ar>1?8.5:13;return `<image href="${img.sat[a.f]}" x="${(100+Math.cos(t)*88-w/2).toFixed(1)}" y="${(108+Math.sin(t)*20-w*a.ar/2).toFixed(1)}" width="${w}" height="${(w*a.ar).toFixed(1)}" preserveAspectRatio="none"/>`}).join("");
 const n=small?.5:1,L=(p,at2)=>`<feDiffuseLighting lighting-color="${p}" surfaceScale="${at2}"><feDistantLight azimuth="235" elevation="45"/></feDiffuseLighting>`,F=(k2,inner,x='x="0" y="0" width="1" height="1"')=>`<filter id="${id}${k2}" ${x} color-interpolation-filters="sRGB">${inner}</filter>`,tb=(ty,f,oc,sd)=>`<feTurbulence type="${ty}" baseFrequency="${f}" numOctaves="${oc}" seed="${sd}"/>`;
 return `<svg viewBox="${tile?`0 0 ${W} ${H.toFixed(1)}`:"0 0 200 215"}" xmlns="http://www.w3.org/2000/svg"><defs><image id="${id}i" href="${img.stone}" ${box} preserveAspectRatio="none"/>${s.grain?`<image id="${id}v" href="${img.gold}" ${box} preserveAspectRatio="none"/>`:""}
 <mask id="${id}m" style="mask-type:alpha" maskUnits="userSpaceOnUse" x="0" y="0" ${box}>${use("i")}</mask>
 ${F("g",`<feColorMatrix type="saturate" values="${sat}"/><feComponentTransfer>${["R","G","B"].map(ch=>`<feFunc${ch} type="linear" slope="${k}" intercept="${o}"/>`).join("")}</feComponentTransfer>`)}
 ${fire?F("f",tb("fractalNoise",`${.022*n} ${.045*n}`,2,s.seed%97)+`<feColorMatrix values="2.6 0 0 0 -1.05 0 2.6 0 0 -1.05 0 0 2.6 0 -1 0 0 0 0 1" result="c"/>`+tb("fractalNoise",.016*n,2,s.seed%29+3)+`<feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 5 0 0 0 -2.1"/><feComposite in="c" operator="in"/>`):""}
 ${F("silk",tb("fractalNoise",".006 .07",2,s.seed%53)+`<feColorMatrix values="1.9 0 0 0 -.3 1.9 0 0 0 -.3 1.9 0 0 0 -.3 0 0 0 0 1"/>`)}${F("xt",tb("turbulence",".07",3,s.seed%31)+L("#fff",2.4))}
 ${stage<3?F("r",tb("fractalNoise",".09",4,s.seed%41)+L("#d9d3c8",3.2))+F("k",tb("fractalNoise",".055",5,s.seed%61)+L("#b3a38e",6))+F("cw",tb("fractalNoise",".05",3,s.seed%23)+`<feDisplacementMap in="SourceGraphic" scale="34" xChannelSelector="R" yChannelSelector="G"/><feGaussianBlur stdDeviation=".8"/>`,'x="-.1" y="-.3" width="1.2" height="1.6"')+`<mask id="${id}cm" maskUnits="userSpaceOnUse" x="0" y="0" ${box}><g filter="url(#${id}cw)"><path d="M-20 ${H*(stage===1?.42:.7)}L${W*.55} ${H*(stage===1?.66:.86)}L${W+20} ${H*(stage===1?.5:.74)}V${H+30}H-20Z" fill="#fff"/></g></mask><mask id="${id}cu" maskUnits="userSpaceOnUse" x="0" y="0" ${box}><g filter="url(#${id}cw)">${native?`<path d="M-20 ${H*(stage===1?.5:.78)}L${W+20} ${H*(stage===1?.6:.82)}V${H+30}H-20Z" fill="#fff"/>`:`<path d="M${W*(stage===1?.4:.68)} -25L${W*(stage===1?.5:.74)} ${H+25}H${W+25}V-25Z" fill="#fff"/>`}</g></mask>`:""}
 ${[["b1","1.1"],["b4","4 2.6"],["b8","9 3"]].map(([a,d])=>F(a,`<feGaussianBlur stdDeviation="${d}"/>`,'x="-1" y="-2.5" width="3" height="6"')).join("")}
 ${s.sym?`<linearGradient id="${id}au" gradientUnits="userSpaceOnUse" x1="2" y1="2" x2="28" y2="28">${["#B98427","#FFF6D2","#F0CB6C","#8A5A14","#F0CB6C","#FFF6D2","#B98427"].map((q,i)=>`<stop offset="${(i/6).toFixed(2)}" stop-color="${q}"/>`).join("")}</linearGradient>`:""}<radialGradient id="${id}h"><stop offset="0" stop-color="${c.light}"/><stop offset=".45" stop-color="${gc}" stop-opacity=".55"/><stop offset="1" stop-color="${gc}" stop-opacity="0"/></radialGradient>
 ${met?`<linearGradient id="${id}mt" gradientUnits="userSpaceOnUse" x1="42" x2="158">${[[0,3],[.1,1],[.2,0],[.3,1],[.48,2],[.6,1],[.72,0],[.82,2],[1,3]].map(([p,i])=>`<stop offset="${p}" stop-color="${met[i]}"/>`).join("")}</linearGradient><linearGradient id="${id}ms" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="163" y2="188"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".3" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></linearGradient><radialGradient id="${id}in"><stop offset="0" stop-color="${met[3]}"/><stop offset=".6" stop-color="${met[2]}"/><stop offset="1" stop-color="${met[1]}"/></radialGradient>`:""}</defs>${tile?`${stone("",0,tile.up,tile.main)}</svg>`:`
 <circle cx="100" cy="104" r="96" fill="url(#${id}h)" opacity="${.16.toFixed(2)}"/><g transform="translate(100 201) scale(1.24) translate(-100 -187)">${spill}${ped}<ellipse cx="${100-flip*3}" cy="${fl}" rx="${rx+6}" ry="6" fill="#33291a" opacity=".3" filter="url(#${id}b4)"/><ellipse cx="100" cy="${fl-1}" rx="${rx*.86}" ry="2.4" fill="#1d1710" opacity=".45" filter="url(#${id}b1)"/>${body}${lip}${sym}${gl}</g>${sats}</svg>`}`}

/* 굽기: 한 번에 하나씩(휴대폰이 버벅이지 않게) */
let gpChain=Promise.resolve();const gpDone=new Map(),gpWait=new Map();let gpSeq=0;
const gpPx=size=>{const d=Math.min(window.devicePixelRatio||1,3)*size;return d<=200?200:d<=420?420:d<=700?700:960};
const gpKey=(g,seed,px)=>{const {basis,reasons,domains,value,lightName,...x}=g||{};return GP_VER+"|"+px+"|"+seed+"|"+JSON.stringify(x)};
/* 돌 사진(필요하면 별·하트로 깎아서)과 돌 속 발현 그림 */
const gpCuts=new Map();async function gpStone(A,src){if(!A.cut)return src;const k=A.f+A.cut+src.length;if(!gpCuts.has(k))gpCuts.set(k,gfxCut(src,A.cut));return gpCuts.get(k)}
function gpInner(P,px){if(!gfxHasInner(P))return null;const A=P.s.A,w=A.ar>1?Math.round(px/A.ar):px,h=Math.round(w*A.ar),up=gpLayout(P.s).stones.slice(-1)[0].up,c=gfxInner(P,w,h,up&&A.rot).toDataURL("image/webp",.92);return [c,c]}
async function gpBake(g,seed,px,flat){const P=gfxPlan(g,seed);const s=P.s,suf=px<=200?"-s":"";const sf=[...new Set(s.sats.map(a=>a.f))];
 const [stone0,gold,...rest]=await Promise.all([gpAsset(s.A.f+suf),s.grain?gpAsset("gold"+suf):"",...sf.map(f=>gpAsset(f+"-s"))]);const sat={};sf.forEach((f,i)=>sat[f]=rest[i]);
 const stone=await gpStone(s.A,stone0),inner=gpInner(P,px<=200?220:px<=420?400:640);const w=px,h=Math.round(px*1.075),svg=gpCompose(s,{stone,inner,gold,sat,small:!!suf},"b"+(++gpSeq)).replace("<svg ",`<svg width="${w}" height="${h}" `);const url=URL.createObjectURL(new Blob([svg],{type:"image/svg+xml"}));
 try{const im=new Image();await new Promise((res,rej)=>{im.onload=res;im.onerror=()=>rej(new Error("gem_svg"));im.src=url});if(im.decode)await im.decode().catch(()=>{});
  const cv=document.createElement("canvas");cv.width=w;cv.height=h;const x=cv.getContext("2d",{willReadFrequently:true});
  // some browsers paint embedded pictures only from the second draw on: check that the stone is really there
  for(let i=0;i<5;i++){x.clearRect(0,0,w,h);x.drawImage(im,0,0,w,h);if(x.getImageData(Math.round(w*.5),Math.round(h*.6),1,1).data[3]>200){if(flat){if(P.aw.has("crown"))P.peak=gfxPeak(cv);x.globalCompositeOperation="destination-over";x.drawImage(gfxCanvas(P,"ring",w),0,0);x.drawImage(gfxCanvas(P,"halo",w),0,0);x.globalCompositeOperation="source-over";x.drawImage(gfxCanvas(P,"front",w),0,0)}return await new Promise((res,rej)=>cv.toBlob(b=>b?res(b):rej(new Error("gem_blob")),"image/webp",.92))}await new Promise(r=>setTimeout(r,120))}
  throw new Error("gem_blank")}finally{URL.revokeObjectURL(url)}}
/* 보관 주소는 짧은 해시로 — 긴 열쇠를 자르면 서로 다른 그림이 같은 자리에 놓일 수 있다 */
const gpUrl=k=>"https://gem.local/"+hashStr(k).toString(36)+"-"+hashStr(k.length+"|"+[...k].reverse().join("")).toString(36);
async function gpStore(k,blob){try{const c=await caches.open("mib-gems");const u=gpUrl(k);if(blob){await c.put(u,new Response(blob));const ks=await c.keys();if(ks.length>150)await Promise.all(ks.slice(0,ks.length-120).map(r=>c.delete(r)))}else{const r=await c.match(u);return r?await r.blob():null}}catch(e){return null}}
function gemPhoto(g,seed,px,flat){const k=gpKey(g,seed,px)+(flat?"|f":"");if(gpDone.has(k))return Promise.resolve(gpDone.get(k));if(gpWait.has(k))return gpWait.get(k);
 const p=(async()=>{let b=await gpStore(k);if(!b){const job=gpChain.then(()=>gpBake(g,seed,px,flat));gpChain=job.catch(()=>{}).then(()=>new Promise(r=>setTimeout(r,16)));b=await job;gpStore(k,b)}const u=URL.createObjectURL(b);gpDone.set(k,u);return u})().finally(()=>gpWait.delete(k));gpWait.set(k,p);return p}

/* 공유 이미지용: 지금 켜진 방식으로 젬을 그려 <canvas>/<img>로 돌려준다 */
async function gemDrawable(g,seed,key,w,h){if(GP.on())try{const u=await gemPhoto(g,seed,960,1);const im=new Image();await new Promise((res,rej)=>{im.onload=res;im.onerror=rej;im.src=u});const cv=document.createElement("canvas");cv.width=w*2;cv.height=h*2;cv.getContext("2d").drawImage(im,0,0,w*2,h*2);return cv}catch(e){}
 return svgImage(gemSVG(g,seed,key),w,h)}
