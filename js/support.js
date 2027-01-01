"use strict";
/* MIB CBT · 테스터 지원 — 오류 자동 보고, 화면이 깨졌을 때의 안전망, 새 버전 알림, 인앱 브라우저 안내, 도움말 */

const APP_VER=(()=>{try{const s=(document.currentScript&&document.currentScript.src)||[...document.scripts].map(x=>x.src).find(x=>/\/js\/[\w-]+\.js\?v=/.test(x));return (s&&(s.match(/v=(\w+)/)||[])[1])||"dev"}catch(e){return "dev"}})();
const curScreen={v:"boot"};

/* ── error reporting: the same error is sent once per session, at most 20 per session ── */
const errReporter={sent:new Set(),n:0,uid:null,
 sig(msg,stack){const top=String(stack||"").split("\n").find(l=>/\.js/.test(l))||"";return (String(msg).slice(0,120)+"|"+top.replace(/\?v=\w+/,"").replace(/:\d+:\d+\)?$/,"").trim().slice(-80)).slice(0,200)},
 report(err,ctx){try{
  const msg=String((err&&err.message)||err||"알 수 없는 오류").slice(0,600);
  if(/ResizeObserver loop|Script error\.?$|AbortError|The user aborted|Load failed$/i.test(msg))return;
  const stack=String((err&&err.stack)||"").slice(0,3000);const sig=(ctx&&ctx.sig)||this.sig(msg,stack);
  if(this.sent.has(sig)||this.n>=20)return;this.sent.add(sig);this.n++;
  const row={sig,message:(ctx&&ctx.prefix?ctx.prefix+" · ":"")+msg,stack,screen:String(curScreen.v).slice(0,60),ua:navigator.userAgent.slice(0,200),ver:APP_VER};
  if(this.uid)sb.from("app_errors").insert(row).then(()=>{},()=>{});
  else fetch(MIB_CONFIG.fn,{method:"POST",headers:{"Content-Type":"application/json",apikey:MIB_CONFIG.key},body:JSON.stringify({action:"client_error",...row})}).catch(()=>{});
 }catch(e){}}
};
const reportError=(e,ctx)=>errReporter.report(e,ctx);
/* 사진 링크(서명 URL)는 시간이 지나면 만료된다. 오래 열어 둔 화면에서 만료된 사진은 그 자리에서 새 링크로 바꾸고, 오류로 보내지 않는다 */
const RESIGN={done:new Map(),busy:new Map()};
function signedInfo(u){try{const m=String(u).match(/\/storage\/v1\/object\/sign\/([^/]+)\/([^?]+)\?token=([^&]+)/);if(!m)return null;const p=JSON.parse(atob(m[3].split(".")[1].replace(/-/g,"+").replace(/_/g,"/")));return {bucket:m[1],path:decodeURIComponent(m[2]),exp:(p.exp||0)*1000}}catch(e){return null}}
async function resignImg(el,info){const key=info.bucket+"/"+info.path;const c=RESIGN.done.get(key);if(c&&c.exp>Date.now()+60e3){if(el.src!==c.url)el.src=c.url;return}
 let pr=RESIGN.busy.get(key);if(!pr){pr=(async()=>{const r=await sb.storage.from(info.bucket).createSignedUrl(info.path,21600);if(r.error||!r.data)throw r.error||new Error("sign");const v={url:r.data.signedUrl,exp:Date.now()+21600e3};RESIGN.done.set(key,v);return v})().finally(()=>RESIGN.busy.delete(key));RESIGN.busy.set(key,pr)}
 try{const v=await pr;if(el.isConnected)el.src=v.url;window.dispatchEvent(new CustomEvent("mib:resigned",{detail:{bucket:info.bucket,path:info.path,url:v.url}}))}catch(e){}}
window.addEventListener("error",e=>{const t=e&&e.target;if(t&&t!==window&&t.tagName==="IMG"&&t.src){const info=signedInfo(t.src);if(info){if(info.exp<=Date.now()+30e3||!t.dataset.resigned){t.dataset.resigned="1";resignImg(t,info);return}reportError(new Error("사진을 불러오지 못함: "+info.bucket+"/"+info.path),{sig:"res|"+info.bucket+"/"+info.path});return}}},true);
window.addEventListener("error",e=>{if(e&&e.target&&e.target!==window&&(e.target.src||e.target.href)){if(e.target.tagName==="IMG"&&signedInfo(e.target.src))return;const u=String(e.target.src||e.target.href);reportError(new Error("리소스를 불러오지 못함: "+u.split("?")[0]),{sig:"res|"+u.split("?")[0]});return}reportError(e.error||e.message)},true);
window.addEventListener("unhandledrejection",e=>{const r=e.reason;if(r&&r.code&&/^(network|unauthorized|daily_limit|rate_limited|yt_|invalid_|code_used|nickname_taken|email_taken|weak_password|consent_required|full|PGRST116)/.test(String(r.code)))return;reportError(r||"Promise 거부")});
(window.__mibEarlyErr||[]).forEach(e=>reportError(e));window.__mibEarlyErr=null;

/* ── when a screen crashes: a calm fallback instead of a white page ── */
class ErrorBoundary extends React.Component{
 constructor(p){super(p);this.state={err:null}}
 static getDerivedStateFromError(err){return {err}}
 componentDidCatch(err,info){reportError(err,{prefix:"화면 오류"});try{track("crash",{screen:curScreen.v})}catch(e){}}
 render(){if(!this.state.err)return this.props.children;
  return html`<div className="crash wrap"><div className="stack" style=${{alignItems:"center",textAlign:"center",gap:"14px"}}>
   <div className="crash-gem" dangerouslySetInnerHTML=${{__html:gemSVG({stone:"수정",form:"덩이",texture:"맑음",light:"번짐",facets:7,hardness:2},"crash","cr")}}></div>
   <h1 className="h2">잠깐 젬이 흔들렸어요</h1>
   <p className="muted">화면을 그리다 문제가 생겼어요. 운영자에게 자동으로 알렸고, 지금까지 남긴 기록은 안전합니다.</p>
   <button className="btn block" onClick=${()=>location.reload()}>새로고침</button>
   <button className="btn ghost block" onClick=${()=>this.setState({err:null})}>이전 화면으로 돌아가기</button>
  </div></div>`}
}

/* ── a new version was published: offer a refresh (GitHub Pages caches for a while) ── */
function useNewVersion(){
 const [nv,setNv]=useState(false);
 useEffect(()=>{if(APP_VER==="dev"||location.protocol==="file:")return;let alive=true;
  const check=async()=>{if(document.visibilityState!=="visible")return;try{const r=await fetch(location.pathname+"?_="+Date.now(),{cache:"no-store"});const t=await r.text();const m=t.match(/js\/app\.js\?v=(\w+)/);if(alive&&m&&m[1]!==APP_VER)setNv(true)}catch(e){}};
  const t=setInterval(check,5*60000);document.addEventListener("visibilitychange",check);setTimeout(check,20000);
  return()=>{alive=false;clearInterval(t);document.removeEventListener("visibilitychange",check)}},[]);
 return nv;
}
function NewVersionBar(){return html`<button className="topbar-note" onClick=${()=>location.reload()}><b>새 버전이 나왔어요</b> · 탭해서 새로고침</button>`}

/* ── in-app browsers (KakaoTalk, Instagram, Naver …) ── */
const INAPP=(()=>{const ua=navigator.userAgent||"";if(/KAKAOTALK/i.test(ua))return "kakao";if(/Instagram|FBAN|FBAV|Line\/|NAVER\(inapp|DaumApps|everytimeApp|BAND\//i.test(ua))return "other";return null})();
function openExternal(){const url=location.href;if(INAPP==="kakao"){location.href="kakaotalk://web/openExternal?url="+encodeURIComponent(url);return}
 if(/Android/i.test(navigator.userAgent)){location.href="intent://"+url.replace(/^https?:\/\//,"")+"#Intent;scheme=https;package=com.android.chrome;end";return}
 try{navigator.clipboard.writeText(url)}catch(e){}alert("주소를 복사했어요. Safari를 열고 주소창에 붙여 넣어 주세요.")}
function InAppBar(){const [hide,setHide]=useState(()=>{try{return sessionStorage.getItem("mib_inapp_hide")==="1"}catch(e){return false}});
 if(!INAPP||hide)return null;
 return html`<div className="topbar-note warn" role="note"><span><b>${INAPP==="kakao"?"카카오톡":"앱"} 안에서 열렸어요.</b> 사진 올리기와 로그인 유지가 불안정할 수 있어요.</span><span className="row" style=${{gap:"6px",flexWrap:"nowrap"}}><button className="btn sm" onClick=${openExternal}>${/iPhone|iPad/i.test(navigator.userAgent)&&INAPP!=="kakao"?"주소 복사":"브라우저로 열기"}</button><button className="linkbtn small" onClick=${()=>{setHide(true);try{sessionStorage.setItem("mib_inapp_hide","1")}catch(e){}}} aria-label="안내 닫기">닫기</button></span></div>`}

/* ── help & FAQ ── */
const GLOSSARY=[["젬","나를 닮은 보석. 내가 고른 답과 남긴 기록으로 모양이 정해져요."],["결","AI가 읽어 준 나의 한 문장과 키워드. 내가 고쳐 쓸 수 있어요."],["연마 단계","활동한 날이 쌓이면 오르는 다섯 단계(원석→초벌→연마→광택→명품). 오를수록 젬이 커지고 맑아져요."],["발현","연마 단계가 오를 때 가끔 깨어나는 특별한 무늬·빛·장식. 일반부터 전설까지 있어요."],["표식","사람들과의 주고받음이 젬 둘레에 남는 것. 받침(함께한 날)·인연석(친구)·광채(받은 공감)·별무리(내 카드를 본 사람)."],["별자리","생일(월·일)을 넣으면 젬 뒤 하늘에 뜨는 열두 별자리. 표식의 '별무리'와는 달라요."],["연륜","태어난 해를 넣으면 젬 안에 생기는 나이테. 나이 숫자는 어디에도 보이지 않아요."],["휘장","내가 거쳐 온 곳과 속한 곳(뿌리·터전·배움·소속 등). 다섯 개까지 진열할 수 있고, 하나씩 비공개로 둘 수 있어요."],["배지 · 칭호","걸음과 만남이 쌓이면 받는 업적. 칭호는 닉네임 앞에 붙는 이름이에요."],["우리 사이","친구와 서로 합의해 붙이는 둘만의 관계 이름."],["아틀리에","한 사람의 공간. 젬·휘장·업적·선반을 공개한 범위 안에서 구경해요."],["선반","내 물건(아이템)을 올려 두는 곳. 대표 아이템은 네 개까지 고를 수 있어요."]];
const FAQ=[
 ["1기 CBT가 끝났는데 계속 쓸 수 있나요?","네. 정식 서비스 전까지 연장 운영해요. 처음 열 때 뜨는 '계속 쓰기' 동의만 해 주시면 젬·기록·친구가 그대로 이어져요. 동의하지 않으면 가입 때 약속대로 CBT 종료 후 30일 안에 기록을 지워요."],
 ["처음에는 어떻게 쓰나요?","하루 5분이면 충분해요. 1분짜리 '빠른 시작'으로 젬을 만들고, 매일 '한 걸음'이나 '오늘의 한 줄' 하나만 남겨 주세요. 홈의 7일 미션이 첫 일주일을 안내해요."],
 ["홈 화면에 앱처럼 두려면?","iPhone은 Safari 아래쪽 공유 버튼 → '홈 화면에 추가', 갤럭시는 Chrome 메뉴(⋮) → '홈 화면에 추가'를 눌러 주세요. 카카오톡 안에서는 추가가 안 되니 먼저 브라우저로 열어 주세요."],
 ["비밀번호를 잊어버렸어요","이메일 인증 없이 운영되는 테스트라 운영자가 임시 비밀번호를 만들어 드려요. 아래 '의견 보내기'나 운영 채팅방으로 닉네임을 알려 주세요."],
 ["사진이 안 올라가요","카카오톡·인스타그램 안 브라우저에서는 사진 선택이 막힐 수 있어요. 위쪽 '브라우저로 열기'를 누르거나 Safari/Chrome에서 열어 주세요. 사진은 자동으로 줄여서 올려요."],
 ["젬이 왜 이렇게 나왔나요?","'나' 탭 → '이렇게 읽은 이유'에서 근거를, '젬의 8가지 속성'에서 계산 방식을 볼 수 있어요. 다르다고 느끼면 '내 말로 다듬기'나 '새 기록 더하기'로 바꿀 수 있어요."],
 ["젬이 안 바뀌어요","젬은 활동한 날(3·7·21일), 다시 읽기, 친구·공감·방문 같은 조건이 채워질 때 바뀌어요. '나' 탭의 다음 단계 안내와 '업적 도감'에서 남은 조건을 확인해 보세요."],
 ["내 기록은 누가 보나요?","원문 기록은 나만 봅니다. 카드는 내가 '공개'를 켠 항목만, 고른 범위(친구/1기 전체)에만 보여요. 운영자는 통계와 의견만 봅니다."],
 ["AI가 몇 번까지 되나요?","해석·다듬기 등 AI 기능은 1인 하루 40회까지예요. 넘으면 다음 날 다시 열립니다."],
 ["화면이 이상하거나 멈췄어요","먼저 새로고침해 주세요. 그래도 같으면 '의견 보내기 → 오류'로 알려 주세요. 화면 캡처가 함께 가서 바로 확인할 수 있어요. 앱 오류는 자동으로도 운영자에게 전달됩니다."],
 ["그만두거나 내 데이터를 지우려면?","오른쪽 위 데이터 아이콘 → '계정과 기록 모두 지우기'로 언제든 바로 지울 수 있어요. 연장 운영에 동의하지 않았다면 CBT 종료 후 30일 안에, 동의했다면 운영을 마칠 때 미리 알린 뒤 30일 안에 지웁니다."]
];
/* 전체화면 — 브라우저 주소창을 숨긴다. 브라우저는 누른 순간에만 허락하므로, 켜 두면 다음에 열었을 때 첫 터치에서 다시 들어간다.
   아이폰 Safari는 이 기능이 없어 '홈 화면에 추가'로 안내한다. */
const FS={phone:()=>{try{return matchMedia("(pointer:coarse)").matches}catch(e){return false}},el:()=>document.fullscreenElement||document.webkitFullscreenElement||null,can:()=>{const e=document.documentElement;return !!((e.requestFullscreen&&document.fullscreenEnabled!==false)||(e.webkitRequestFullscreen&&document.webkitFullscreenEnabled))},
 app:()=>{try{return matchMedia("(display-mode: standalone)").matches||navigator.standalone===true}catch(e){return false}},
 async enter(){const e=document.documentElement;return e.requestFullscreen?e.requestFullscreen({navigationUI:"hide"}):e.webkitRequestFullscreen()},async exit(){return document.exitFullscreen?document.exitFullscreen():document.webkitExitFullscreen()},
 pref(v){try{if(v===undefined){const o=localStorage.getItem("mib_fullscreen");return o==null?FS.phone():o==="1"}localStorage.setItem("mib_fullscreen",v?"1":"0")}catch(e){return false}}};
/* 기본값: 휴대폰·태블릿은 켜짐, PC는 꺼짐. 사진 고르기·입력칸처럼 그 터치를 따로 써야 하는 곳에서는 건너뛰고 다음 터치에 들어간다 */
const fsMark=()=>document.documentElement.classList.toggle("fs",!!FS.el());["fullscreenchange","webkitfullscreenchange"].forEach(n=>document.addEventListener(n,fsMark));
if(FS.pref()&&FS.can()&&!FS.app()){const go=e=>{if(!FS.pref()){window.removeEventListener("click",go,true);return}if(FS.el())return;const t=e.target&&e.target.closest?e.target:null;if(t&&t.closest("input,textarea,select,label,a,.fs-row,[data-file]"))return;const b=t&&t.closest("button");if(b&&/사진|파일|공유|저장|내보내|연결|구글|복사/.test(b.textContent+(b.getAttribute("aria-label")||"")))return;window.removeEventListener("click",go,true);FS.enter().catch(()=>{})};window.addEventListener("click",go,true)}
function FullscreenOption({toast}){const [on,setOn]=useState(!!FS.el());useEffect(()=>{const f=()=>setOn(!!FS.el());["fullscreenchange","webkitfullscreenchange"].forEach(n=>document.addEventListener(n,f));return()=>["fullscreenchange","webkitfullscreenchange"].forEach(n=>document.removeEventListener(n,f))},[]);
 const ios=/iPhone|iPod/.test(navigator.userAgent),app=FS.app(),can=FS.can()&&!app;
 async function flip(){const v=!on;try{await (v?FS.enter():FS.exit());FS.pref(v);track("fullscreen",{on:v})}catch(e){toast("이 브라우저에서는 전체화면을 켤 수 없어요. '홈 화면에 추가'로 열면 넓게 볼 수 있어요.")}}
 return html`<div className="stack"><h2 className="h3">화면</h2>${can?html`<button type="button" className="fs-row" role="switch" aria-checked=${on} onClick=${flip}><span className="grow"><b>전체화면 보기</b><br/><span className="small muted">주소창을 숨기고 화면 가득 봅니다. 켜 두면 열 때마다 첫 터치에 전체화면이 돼요.</span></span><i className="fs-sw" aria-hidden="true"></i></button>`:html`<div className="fs-row"><span className="grow"><b>전체화면 보기</b><br/><span className="small muted">${app?"지금 앱처럼 열려 있어 이미 화면 가득 보고 있어요.":ios?"아이폰은 Safari 공유 버튼 → '홈 화면에 추가'로 만든 아이콘을 누르면 주소창 없이 열려요. 처음 한 번은 다시 로그인해 주세요.":"이 브라우저는 전체화면을 지원하지 않아요. 메뉴에서 '홈 화면에 추가'를 이용해 주세요."}</span></span></div>`}</div>`}
/* 제작사 정보 — 로그인 화면·설정·도움말 아래에 같은 내용으로 보인다 */
const Credit=()=>html`<footer className="credit" aria-label="제작사 정보"><span className="eyebrow">CREDIT</span><span>제작/공급: <b>NEXUS Creative Labs</b></span><span>기획/개발: <b>최영태</b></span><small>Copyright 2027. NEXUS INC. All rights reserved.</small></footer>`;
function HelpSheet({onClose,onFeedback,supportUrl}){
 const [open,setOpen]=useState(null);
 useEffect(()=>{track("open_help")},[]);
 return html`<${Sheet} title="도움말" onClose=${onClose}>
  <div className="panel stack small"><b>막히면 이렇게 알려 주세요</b><span className="muted">어느 화면에서든 오른쪽 아래 <b>의견</b> 버튼 → '오류'를 고르면 지금 화면 캡처와 함께 운영자에게 바로 전달돼요.</span>
   <div className="row"><button className="btn sm grow" onClick=${onFeedback}>의견 보내기</button>${supportUrl&&html`<a className="btn ghost sm grow" href=${supportUrl} target="_blank" rel="noopener">운영 채팅방</a>`}</div></div>
  <details className="panel gloss"><summary><b>용어 한눈에</b><span className="small muted"> · 젬, 발현, 표식, 휘장…</span></summary><dl>${GLOSSARY.map(([t,d])=>html`<div key=${t}><dt>${t}</dt><dd>${d}</dd></div>`)}</dl></details>
  <div className="faq">${FAQ.map(([q,a],i)=>html`<div key=${i} className="faq-item"><button className="faq-q" aria-expanded=${open===i} onClick=${()=>setOpen(open===i?null:i)}><span>${q}</span><span className="chev">${open===i?"−":"+"}</span></button>${open===i&&html`<p className="faq-a">${a}</p>`}</div>`)}</div>
  <p className="small faint center">버전 ${APP_VER} · ${MIB_CONFIG.cohort}</p>
  <${Credit}/>
 <//>`;
}

/* ── screenshot for feedback (html2canvas, loaded only when needed) ── */
let h2cP=null;
function loadH2C(){if(window.html2canvas)return Promise.resolve(window.html2canvas);if(!h2cP)h2cP=new Promise((res,rej)=>{const s=document.createElement("script");s.src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js";s.onload=()=>res(window.html2canvas);s.onerror=()=>{h2cP=null;rej(new Error("h2c"))};document.head.appendChild(s)});return h2cP}
async function captureScreen(){
 const h2c=await loadH2C();const root=document.getElementById("root");
 const bg=getComputedStyle(document.body).backgroundColor||"#F4F1E9";
 const c=await h2c(root,{backgroundColor:bg,scale:Math.min(1.5,window.devicePixelRatio||1),x:window.scrollX,y:window.scrollY,width:window.innerWidth,height:window.innerHeight,windowWidth:window.innerWidth,windowHeight:window.innerHeight,logging:false,useCORS:true,ignoreElements:el=>el.classList&&(el.classList.contains("fab")||el.classList.contains("toast"))});
 const max=900;const s=Math.min(1,max/Math.max(c.width,c.height));const o=document.createElement("canvas");o.width=Math.round(c.width*s);o.height=Math.round(c.height*s);o.getContext("2d").drawImage(c,0,0,o.width,o.height);
 return o.toDataURL("image/jpeg",.78);
}

/* ── desktop layout ── */
const DESK_Q="(min-width:1024px)";
function useDesktop(){const [d,setD]=useState(()=>{try{return matchMedia(DESK_Q).matches}catch(e){return false}});
 useEffect(()=>{let m;try{m=matchMedia(DESK_Q)}catch(e){return}const f=()=>setD(m.matches);m.addEventListener?m.addEventListener("change",f):m.addListener(f);return()=>{m.removeEventListener?m.removeEventListener("change",f):m.removeListener(f)}},[]);return d}
const DESK_NAV=[["me","나","me"],["step","한 걸음","step"],["feed","소식","feed"],["friends","친구","people"]];
function DeskSide({tab,setTab,openSheet,profile,day,pending,unread,onFeedback,onAdmin,setSheet,updNew,newTabs,page}){
 const go=k=>{setTab(k);setSheet(null);window.scrollTo(0,0)};
 const more=[["achieve","별","업적 도감"],["identity","왕관","나의 휘장"],["shelf","선반","나의 선반"],["publish","문","공개할 모습"]].filter(([k])=>typeof uiOpen!=="function"||uiOpen(k)).concat([["help","눈","도움말"],["updates","새싹","업데이트 소식"]]);
 return html`<aside className="side" aria-label="메뉴">
  <button className="side-me" onClick=${()=>setSheet("avatar")}><${Avatar} p=${profile} size=${40}/><span className="grow"><b>${profile.nickname}</b><br/><span className="small faint">${MIB_CONFIG.cohort} · Day ${Math.min(day,99)}</span></span></button>
  <nav className="side-nav" aria-label="메인">${DESK_NAV.map(([k,t,ic])=>html`<button key=${k} className="side-item" aria-current=${tab===k&&!page?"page":undefined} onClick=${()=>go(k)}><${Ico} n=${ic}/><span className="grow">${t}</span>${newTabs&&newTabs[k]?html`<span className="upd-new">NEW</span>`:k==="friends"&&pending?html`<i className="side-dot" aria-label="새 친구 요청"></i>`:null}</button>`)}</nav>
  <div className="side-sep"></div>
  ${more.map(([k,gl,t])=>html`<button key=${k} className="side-item sub" aria-current=${page&&(page===k||(k==="achieve"&&page==="badgebox")||(k==="identity"&&page==="identityproof")||(k==="shelf"&&page==="shelfscan"))?"page":undefined} onClick=${()=>{openSheet(k);window.scrollTo(0,0)}}><${Glyph} name=${gl} size=${18}/><span className="grow">${t}</span>${k==="updates"&&updNew?html`<span className="upd-new">NEW</span>`:null}</button>`)}
  <div className="side-foot">
   <button className="btn quiet sm block" onClick=${onFeedback}><${Ico} n="chat"/>의견 보내기</button>
   ${onAdmin&&html`<button className="linkbtn small" onClick=${onAdmin}>운영 콘솔</button>`}
  </div>
 </aside>`;
}
function DeskRail({tab,st,stats,openSheet,setTab,top,mid,page}){
 const g=livingGem(st);const stage=stageOf(st,stats);const ns=nextStage(st,stats);
 const near=BADGES.filter(b=>!isEarned(st,stats,b)&&!b.secret).map(b=>({b,p:badgeProg(b,stats)})).sort((x,y)=>y.p.pct-x.p.pct).slice(0,2);
 const [quiet,setQuiet]=useState(()=>tab==="me"&&!page&&window.scrollY<120);
 useEffect(()=>{if(tab!=="me"||page){setQuiet(false);return}const f=()=>setQuiet(window.scrollY<120);f();window.addEventListener("scroll",f,{passive:true});return()=>window.removeEventListener("scroll",f)},[tab,page]);
 return html`<aside className=${"rail"+(quiet?" rail-quiet":"")} aria-label="요약">
  ${tab==="me"?html`${top}${mid}`:html`
   <button className="rail-gem" onClick=${()=>{setTab("me");window.scrollTo(0,0)}} aria-label="내 카드로">
    <${GemView} g=${g} seed=${st.createdAt} size=${120}/>
    <span className="stack" style=${{gap:"2px",alignItems:"flex-start",textAlign:"left"}}><b className="serif" style=${{color:"var(--accent)",fontSize:"17px"}}>${gemName(g)}</b><span className="chip gold">연마 ${stage}단계 · ${STAGES[stage]}</span>${ns&&html`<span className="small muted">다음 ${ns.name} · ${ns.need}</span>`}</span>
   </button>
   ${mid}
  `}
  ${near.length>0&&html`<div className="stack" style=${{gap:"6px"}}><div className="row between"><b>곧 받을 업적</b><button className="linkbtn small" onClick=${()=>openSheet("achieve")}>도감</button></div>${near.map(({b,p})=>html`<button key=${b.id} className="ach-row" onClick=${()=>openSheet("achieve")}><span className="ach-medal"><${Medal} b=${b} earned=${false} size=${36}/></span><span className="grow ach-body"><span className="row between"><b className="ach-name">${b.name}</b><span className="small faint">${p.cur}/${p.tgt}</span></span><${ProgressBar} pct=${p.pct} color=${RARITY[b.rar].color}/></span></button>`)}</div>`}
 </aside>`;
}
function BrandPanel(){
 return html`<aside className="brand" aria-hidden="true">
  <div className="brand-in">
   <div className="eyebrow">MYITEMBOOK · ${MIB_CONFIG.cohort}</div>
   <h1 className="brand-h">나다운 결을<br/>발견하다.</h1>
   <div className="float brand-gem"><${GemView} g=${{stone:"자수정",lightName:"새벽빛",light:"반짝임",form:"군집",texture:"결정질",hardness:3,grain:2,facets:10,symbol:"별",marks:{setting:2,sat:2,aura:2,stars:2}}} seed="brand" size=${260}/></div>
   <ul className="brand-list"><li>내가 남긴 기록과 아끼는 물건을 AI가 읽어 <b>나만의 젬</b>으로</li><li>쓰는 만큼 젬이 <b>변신</b>하고 배지·칭호가 쌓여요</li><li>휴대폰과 PC에서 <b>같은 계정</b>으로 이어서 쓸 수 있어요</li></ul>
  </div>
 </aside>`;
}
