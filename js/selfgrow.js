"use strict";
/* MIB · 스스로 자라는 젬 (시험판) — 'grow-lab' 초대로 가입한 계정에만 보인다.
   한 번 연결하면 서버(mib-grow)가 매일 새벽 달라진 것만 읽고 '조각'을 만든다. 사용자는 맞는지만 고른다. */
const SG_KIND={rhythm:"생활의 리듬",taste:"관심과 취향",lasting:"꾸준히 이어 온 것",change:"새로 생긴 것"};
const SG_SRC={calendar:"캘린더",youtube:"유튜브"};
const SG_ERR={g_secret_missing:"구글 연결 열쇠가 아직 서버에 없어요. 운영자가 GOOGLE_CLIENT_SECRET을 넣으면 쓸 수 있어요.",g_secret_wrong:"서버에 넣은 구글 열쇠가 맞지 않아요. GOOGLE_CLIENT_SECRET 값을 확인해 주세요.",g_denied:"구글에서 허락하지 않았어요. 캘린더나 유튜브 중 하나는 허락해 주세요.",g_again:"예전 허락이 남아 있어 정리했어요. 한 번만 더 눌러 주세요.",g_load:"구글 창을 열지 못했어요. 팝업이 막혀 있는지 확인하거나 사파리·크롬에서 열어 주세요.",g_expired:"구글 허락이 끝났어요. 다시 연결해 주세요.",g_api:"구글에서 읽어오지 못했어요. 잠시 뒤 다시 시도해 주세요.",ai_failed:"기록은 읽었지만 조각을 만들지 못했어요. 잠시 뒤 다시 시도해 주세요.",ai_not_configured:"AI가 아직 준비되지 않았어요.",grow_limit:"오늘은 여섯 번을 모두 읽었어요. 내일 새벽에 스스로 다시 읽어요.",network:"인터넷 연결을 확인해 주세요."};
const sgErr=c=>SG_ERR[c]||"잠시 뒤 다시 시도해 주세요.";
const sgCall=(a,b)=>api.call(a,b||{},{url:MIB_CONFIG.fnGrow});
let sgLinked=false;
async function sgBeforeWipe(){if(sgLinked)await sgCall("disconnect",{wipe:true})}
function sgPromptBlock(st){/* ok: 본인이 확인 */const G=(st&&st.grown)||[];if(!G.length)return "";return `[스스로 자란 조각 — 연결한 기록에서 찾은 관찰 ${Math.min(G.length,30)}개]\n`+G.slice(-30).map(x=>`- (${SG_KIND[x.kind]||""}) ${x.title}: ${x.body}${x.ok?" [본인 확인]":""}`).join("\n")+`\n→ [본인 확인]이 붙은 것은 강한 근거로, 나머지는 참고로만 쓴다. evidence에는 [조각]으로 표시한다.`}
function sgCode(cid,scope){return new Promise((res,rej)=>{try{google.accounts.oauth2.initCodeClient({client_id:cid,scope,ux_mode:"popup",callback:r=>r&&r.code?res(r.code):rej({code:"g_denied"}),error_callback:e=>rej({code:e&&e.type==="popup_failed_to_open"?"g_load":"g_denied"})}).requestCode()}catch(e){rej({code:"g_load"})}})}
const sgWhen=t=>{const d=new Date(t);return `${d.getMonth()+1}.${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`};
function sgRunText(r){const c=r.read_counts||{};const n=(c.cal_new||0)+(c.sub_new||0)+(c.like_new||0);if(r.result==="grown")return `새 기록 ${n}건에서 조각 ${r.pieces}개`;if(r.result==="quiet")return n?`새 기록 ${n}건 · 조각은 없었어요`:"달라진 것이 없었어요";if(r.result==="partial")return "일부만 읽었어요";return r.result==="g_expired"?"구글 허락이 끝나 읽지 못했어요":"읽지 못했어요"}

function SelfGrow({uid,st,update,toast,quietRead}){
 const [on,setOn]=useState(false);const [d,setD]=useState(null);const [cid,setCid]=useState("");const [busy,setBusy]=useState("");const [err,setErr]=useState("");const [agree,setAgree]=useState(false);const [want,setWant]=useState({cal:true,yt:true});const [cut,setCut]=useState(false);
 /* 찾은 조각은 바로 젬에 쓰고, '아니에요'와 '숨기기'만 뺀다. 서버가 기준이라 다른 기기에서 고른 것도 맞춘다 */
 const sync=ps=>update(s=>{const nx=ps.filter(p=>p.state==="keep"||p.state==="new").map(p=>({id:p.id,kind:p.kind,title:p.title,body:p.body,ok:p.state==="keep",at:Date.parse(p.created_at)})).reverse();if(JSON.stringify(nx)!==JSON.stringify(s.grown||[]))s.grown=nx});
 const take=j=>{sgLinked=!!j.link;setD(j);sync(j.pieces)};
 useEffect(()=>{let live=true;sgLinked=false;setOn(false);setD(null);if(!uid)return;(async()=>{try{const {data,error}=await api.sb.rpc("grow_allowed_me");if(!live||error||data!==true)return;setOn(true);const [c,j]=await Promise.all([api.googleClientId(),sgCall("status")]);if(!live)return;setCid(c);take(j);if(c)loadGIS().catch(()=>{})}catch(e){if(live)setErr(sgErr(e&&e.code))}})();return()=>{live=false}},[uid]);
 if(!on)return null;
 const after=(j,first)=>{take(j);const r=j.run||{};if(r.result==="grown")toast(`새 조각 ${r.pieces}개를 찾았어요.`);else if(r.result==="quiet"||r.result==="partial")toast(first?"연결했어요. 아직 조각으로 만들 만한 것은 없었어요.":"지난번 이후 새로 알게 된 것은 없어요.");else setErr(sgErr(r.result));track("sg_run",{r:r.result,n:r.pieces||0})};
 async function connect(){if(busy||!agree||(!want.cal&&!want.yt))return;setBusy("connect");setErr("");
  try{const scope=[want.cal&&G_SCOPE.cal,want.yt&&G_SCOPE.yt].filter(Boolean).join(" ");const code=await((window.google&&google.accounts&&google.accounts.oauth2)?sgCode(cid,scope):loadGIS().then(()=>sgCode(cid,scope)));setBusy("first");const j=await sgCall("connect",{code,agree:true});update(s=>{s.auto={...(s.auto||{}),on:true,agree:{at:Date.now(),v:"auto-1"}}});after(j,true)}
  catch(e){setErr(sgErr(e&&e.code))}finally{setBusy("")}}
 async function now(){if(busy)return;setBusy("now");setErr("");try{after(await sgCall("now"))}catch(e){setErr(sgErr(e&&e.code))}finally{setBusy("")}}
 async function answer(p,state){if(busy)return;setBusy("p"+p.id);setErr("");try{await sgCall("answer",{id:p.id,state});const pieces=d.pieces.map(x=>x.id===p.id?{...x,state}:x).filter(x=>x.state!=="hide");setD({...d,pieces});sync(pieces);
   toast(state==="keep"?"고마워요. 더 분명한 근거로 쓸게요.":state==="no"?"젬에서 뺐어요. 다시 꺼내지 않을게요.":state==="hide"?"숨겼어요.":"되돌렸어요.");track("sg_answer",{s:state,k:p.kind})}catch(e){setErr(sgErr(e&&e.code))}finally{setBusy("")}}
 async function off(wipe){if(busy)return;setBusy("off");setErr("");try{await sgCall("disconnect",{wipe});if(wipe)update(s=>{s.grown=[]});take(await sgCall("status"));setCut(false);setAgree(false);toast(wipe?"연결을 끊고 조각과 읽은 기록을 모두 지웠어요.":"연결을 끊었어요. 조각은 남아 있어요.")}catch(e){setErr(sgErr(e&&e.code))}finally{setBusy("")}}
 const L=d&&d.link,fresh=d?d.pieces.filter(p=>p.state==="new"):[],done=d?d.pieces.filter(p=>p.state==="keep"||p.state==="no"):[];
 const form=(again)=>html`<div className="stack">
   <label className="lk-mine"><input type="checkbox" checked=${want.cal} onChange=${e=>setWant({...want,cal:e.target.checked})}/><span><b>캘린더</b> · 일정 제목과 시각</span></label>
   <label className="lk-mine" style=${{marginTop:0}}><input type="checkbox" checked=${want.yt} onChange=${e=>setWant({...want,yt:e.target.checked})}/><span><b>유튜브</b> · 구독한 채널과 좋아요 누른 영상 제목</span></label>
   <div className="reads"><b>매일 새벽</b><span>달라진 것만 읽고, 제목을 AI에 보내 조각을 찾아요.</span><b>보관</b><span>읽기 전용 허락을 암호화해 서버에 보관해요. 끊으면 바로 지워요. 읽은 제목은 저장하지 않지만, 조각의 근거로 일부가 남아요.</span><b>걸러요</b><span>병원·종교·정치·돈으로 보이는 제목은 AI에 보내기 전에 빼요. 단어로 거르기 때문에 완벽하지는 않아요.</span><b>못 봐요</b><span>비밀번호, 메일, 참석자, 장소, 메모, 시청 기록</span></div>
   <label className="checkline"><input type="checkbox" checked=${agree} onChange=${e=>setAgree(e.target.checked)}/><span>끊을 때까지 매일 읽고 AI로 분석해 젬에 반영하는 데 동의해요.</span></label>
   <button className="btn" disabled=${!!busy||!agree||!cid||!d.ready||(!want.cal&&!want.yt)} onClick=${connect}>${busy==="connect"?"구글 창에서 허락해 주세요…":busy==="first"?"처음 읽는 중이에요…":again?"다시 연결하기":"구글로 연결하기"}</button>
   ${!d.ready&&html`<p className="small muted" style=${{margin:0}}>${SG_ERR.g_secret_missing}</p>`}</div>`;
 return html`<section className="panel sgrow" aria-label="스스로 자라는 젬">
  <div className="row between"><span className="eyebrow">스스로 자라는 젬 · 시험판</span>${L&&L.status==="on"&&html`<span className="chip">구글 연결됨</span>`}</div>
  ${!d&&!err&&html`<p className="small muted" style=${{margin:0}}>불러오는 중…</p>`}
  <${AutoSources} st=${st} update=${update} quietRead=${quietRead} toast=${toast}/>
  ${d&&!L&&html`<details className="sg-g"><summary>구글 캘린더·유튜브 취향도 매일 읽기</summary>${form(false)}</details>`}
  ${L&&L.status==="reconnect"&&html`<p className="small" style=${{margin:0}}>${SG_ERR.g_expired} 지금까지의 조각은 그대로 있어요.</p>${form(true)}`}
  ${fresh.length>0&&html`<h3>새로 찾은 조각 ${fresh.length}개</h3><p className="small muted" style=${{margin:0}}>고르지 않아도 젬에 쓰여요. 틀린 것만 알려 주세요.</p>${fresh.map(p=>html`<article className="sgp" key=${p.id}>
    <span className="small faint">${SG_KIND[p.kind]} · ${SG_SRC[p.source]}에서</span><b>${p.title}</b><p>${p.body}</p>${p.why&&html`<p className="small muted">근거: ${p.why}</p>`}
    <div className="row"><button className="btn sm grow" disabled=${!!busy} onClick=${()=>answer(p,"keep")}>맞아요</button><button className="btn ghost sm grow" disabled=${!!busy} onClick=${()=>answer(p,"no")}>아니에요</button><button className="btn ghost sm" disabled=${!!busy} onClick=${()=>answer(p,"hide")}>숨기기</button></div></article>`)}`}
  ${L&&L.status==="on"&&!fresh.length&&html`<p style=${{margin:0}}>${done.length?"구글에서 새로 찾은 조각은 없어요.":"구글에서 아직 찾은 조각이 없어요. 내일 새벽에 다시 읽어 볼게요."}</p>`}
  ${err&&html`<p className="err" role="alert" style=${{margin:0}}>${err}</p>`}
  ${d&&(L||done.length>0||d.runs.length>0)&&html`<details><summary>구글에서 읽은 기록과 연결 관리</summary>
   ${L&&html`<p className="small muted" style=${{margin:0}}>읽는 것: ${L.scopes.map(s=>s==="cal"?"캘린더":"유튜브").join(", ")} · 매일 새벽 6시쯤</p>`}
   ${L&&L.status==="on"&&html`<button className="btn quiet sm" disabled=${!!busy} onClick=${now}>${busy==="now"?"읽는 중이에요…":"지금 읽기"}</button>`}
   ${d.runs.length>0&&html`<div className="sgp-log">${d.runs.slice(0,7).map((r,i)=>html`<div key=${i}><span>${sgRunText(r)}${(r.read_counts||{}).skipped?` · ${r.read_counts.skipped}건은 걸렀어요`:""}</span><time>${sgWhen(r.created_at)}</time></div>`)}</div>`}
   ${done.length>0&&html`<div className="sgp-log">${done.slice(0,20).map(p=>html`<div key=${p.id}><span>${p.state==="keep"?"맞아요":"아니에요"} · ${p.title}</span><button className="linkbtn small" disabled=${!!busy} onClick=${()=>answer(p,"new")}>되돌리기</button></div>`)}</div>`}
   ${!cut?html`<button className="linkbtn small" onClick=${()=>setCut(true)}>${L?"연결 끊기":"조각과 기록 지우기"}</button>`:html`<div className="stack">${L&&html`<button className="btn ghost sm" disabled=${!!busy} onClick=${()=>off(false)}>연결만 끊고 조각은 남기기</button>`}<button className="btn ghost sm" style=${{color:"var(--danger)"}} disabled=${!!busy} onClick=${()=>off(true)}>${L?"끊고 ":""}조각과 읽은 기록 모두 지우기</button><button className="linkbtn small" onClick=${()=>setCut(false)}>그만두기</button></div>`}
  </details>`}
 </section>`;
}
