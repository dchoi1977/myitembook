"use strict";
/* MIB · 연결만 해 두면 알아서 읽기 (시험판, grow-lab 계정만)
   공개 주소(블로그·유튜브 채널 등)는 한 번 넣어 두면 앱을 열 때마다 새 기록을 스스로 읽고,
   충분히 쌓이면 젬 해석까지 새로 고친다. 공개 카드를 켠 사람은 반영 전에 한 번 묻는다. */
const AR_EVERY=12*3600e3,AR_GAP=3*864e5,AR_MIN=3,AR_DAY_MAX=2,AR_MAX=8;
const AR_HOST=[[/(^|\.)blog\.naver\.com$/,"naverblog"],[/\.tistory\.com$/,"tistory"],[/(^|\.)brunch\.co\.kr$/,"brunch"],[/(^|\.)velog\.io$/,"velog"],[/^(www\.)?github\.com$/,"github"],[/(^|\.)medium\.com$/,"medium"],[/\.substack\.com$/,"substack"],[/^(www\.)?bsky\.app$/,"bluesky"],[/^(www\.)?letterboxd\.com$/,"letterboxd"],[/^(www\.)?goodreads\.com$/,"goodreads"],[/(^|\.)pinterest\.(com|co\.kr)$/,"pinterest"],[/^steamcommunity\.com$/,"steam"]];
const AR_WALL=/(^|\.)(instagram|facebook|fb|threads|tiktok|linkedin|twitter|x|netflix)\.(com|net)$/;
const AR_ERR={ar_addr:"전체 주소를 넣어 주세요. 예: blog.naver.com/아이디, youtube.com/@핸들",ar_wall:"이곳은 로그인해야 보이는 곳이라 자동으로 읽을 수 없어요. 블로그·유튜브처럼 공개된 주소를 넣어 주세요.",ar_full:"주소는 여덟 곳까지 넣을 수 있어요.",yt_invalid:"유튜브 채널 주소를 확인해 주세요.",yt_not_found:"그 주소에서 채널을 찾지 못했어요.",yt_empty:"공개된 영상이 없는 채널이에요.",yt_quota:"오늘 유튜브 읽기 횟수를 다 썼어요. 내일 다시 읽을게요.",yt_not_configured:"유튜브 읽기가 아직 준비되지 않았어요.",yt_unavailable:"유튜브에서 읽어오지 못했어요."};
const arErr=c=>AR_ERR[c]||(typeof LINK_ERR!=="undefined"&&LINK_ERR[c])||"읽어오지 못했어요. 잠시 뒤 다시 시도해 주세요.";
function arDetect(raw){const s=String(raw||"").trim();if(!s)throw {code:"ar_addr"};if(/^@[\w.\-가-힣]{2,60}$/.test(s))return {kind:"yt",ref:s};let u;try{if(/\s/.test(s)||!/\./.test(s))throw 0;u=new URL(/^https?:\/\//i.test(s)?s:"https://"+s)}catch(e){throw {code:"ar_addr"}}
 const h=u.hostname.toLowerCase();if(AR_WALL.test(h))throw {code:"ar_wall"};if(/(^|\.)youtube\.com$|^youtu\.be$/.test(h))return {kind:u.searchParams.get("list")&&!u.searchParams.get("v")?"ytlist":"yt",ref:s};
 const m=AR_HOST.find(x=>x[0].test(h));return {kind:m?m[1]:"rss",ref:s}}
/* 한 곳을 읽어 {patch(sources), fresh, titles} 로 돌려준다 */
async function arFetchYt(ref,old){const r=await api.youtube(ref);const d=ytDigest(r);if(!d.count)throw {code:"yt_empty"};const v=(r.videos||[]).filter(x=>x.d).sort((a,b)=>a.d<b.d?1:-1);const same=old&&old.id===r.channel.id;const had=same?old.last||new Date(old.at||Date.now()).toISOString().slice(0,10):"";const nw=had?v.filter(x=>x.d>had):[];
 return {id:"yt",title:r.channel.title,isNew:!same,fresh:nw.length,titles:nw.slice(0,3).map(x=>linkScrub(x.t).slice(0,40)),put:s=>{s.youtube=d.text;s.youtubeChannel={id:r.channel.id,title:r.channel.title,count:d.count,source:r.source,url:ref,last:v[0]?v[0].d:"",at:Date.now()}}}}
async function arFetchLink(kind,ref,old){const r=await api.link(kind,ref);const l=makeLink(linkSvc(kind),"feed",ref,{...r.profile,total:r.total},r.items);const nw=old&&old.last?(r.items||[]).filter(i=>i.d&&Date.parse(i.d)>old.last):[];const fresh=old?(l.last?nw.length:(l.text!==old.text?1:0)):0;
 return {id:l.id,title:l.title,isNew:!old,fresh,titles:nw.slice(0,3).map(i=>linkScrub(i.t||i.x).slice(0,40)),put:s=>{const cur=linkList(s).filter(x=>x.id!==l.id);s.links=[...cur,l].slice(-LINK_MAX)}}}
const arSources=src=>[...(src.youtubeChannel&&(src.youtube||"").trim()?[{id:"yt",kind:"yt",ref:src.youtubeChannel.url||src.youtubeChannel.id,title:src.youtubeChannel.title,at:src.youtubeChannel.at,old:src.youtubeChannel}]:[]),...linkList(src).filter(l=>l.via==="feed"&&l.ref).map(l=>({id:l.id,kind:l.kind,ref:l.ref,title:l.title,at:l.at,old:l}))];
const arRead=t=>t.kind==="yt"?arFetchYt(t.ref,t.old):arFetchLink(t.kind,t.ref,t.old);
const arGrown=st=>st.analysis?(st.grown||[]).filter(x=>x.at>(st.analysis.at||0)).length:0;
/* 이번에 해석까지 새로 할지 */
function arDue(st,manual){const A=st.auto||{};if(!st.analysis||A.hold)return false;const n=(A.pend||0)+arGrown(st);if(manual)return !!A.added||n>0;const today=(A.log||[]).filter(x=>x.k==="read"&&dayKey(new Date(x.at))===dayKey()).length;if(today>=AR_DAY_MAX)return false;return !!A.added||(n>=AR_MIN&&Date.now()-(st.analysis.at||0)>=AR_GAP)}
function arLog(A,x){A.log=[{at:Date.now(),...x},...(A.log||[])].slice(0,12)}
/* 지난 해석을 이어서 읽게 하는 글 */
function arContinue(a){return `[지난 해석 — 이어서 읽는다]\n한 문장: ${displaySentence(a)}\n키워드: ${displayKeywords(a).join(", ")}\n결: ${(a.axes||[]).filter(x=>x.level!=null).map(x=>`${x.name} ${x.level}${x.evidence&&x.evidence[0]?` (${x.evidence[0]})`:""}`).join(" / ")}\n→ 새 기록이 더해져 다시 읽는 것이다. 새 기록이 뒷받침하지 않는 변화는 만들지 말고, 여전히 맞는 결은 이름과 수준을 그대로 둔다. 달라진 곳만 고친다.`}
function arApply(s,an,auto){const prev=s.analysis;settleReread(an,prev);if(an.stoneSuggest&&an.stoneSuggest===(s.gemOverride||{}).stone)an.stoneSuggest=null;if(prev.editSentence)an.editSentence=prev.editSentence;if(prev.editKeywords)an.editKeywords=prev.editKeywords;
 s.axesHistory=[...(s.axesHistory||[]),{at:prev.at,axes:prev.axes.map(x=>({name:x.name,level:x.level}))}].slice(-4);const A=s.auto=s.auto||{};A.undo={analysis:prev,analyses:s.analyses||1};s.analysis=an;s.analyses=(s.analyses||1)+1;s.sources.at=Date.now();delete A.hold;A.pend=0;A.added=false;if(auto!==false)arLog(A,{k:"read",t:displaySentence(an)})}
let arBusy=false;

function AutoSources({st,update,quietRead,toast}){
 const cur=useRef(st);cur.current=st;const live=useRef(true);useEffect(()=>{live.current=true;return()=>{live.current=false}},[]);
 const [ref,setRef]=useState("");const [agree,setAgree]=useState(false);const [busy,setBusyS]=useState(arBusy?"wait":"");const [err,setErr]=useState("");
 const A=st.auto||{},list=arSources(st.sources),on=!!A.on;
 const setBusy=v=>{arBusy=!!v;if(live.current)setBusyS(v)};
 const save=r=>update(s=>{r.put(s.sources);const a=s.auto=s.auto||{};if(r.isNew){a.added=true;arLog(a,{k:"add",t:r.title})}else if(r.fresh){a.pend=(a.pend||0)+r.fresh;arLog(a,{k:"new",t:r.title,n:r.fresh,x:r.titles})}});
 async function think(manual){/* 방금 넣은 변경이 화면 상태에 닿은 다음 판단한다 */await new Promise(r=>setTimeout(r,60));const s0=cur.current;if(!arDue(s0,manual))return false;setBusy("read");
  const an=await quietRead(s0.sources,arContinue(s0.analysis));if(cur.current.analysis!==s0.analysis)return false;/* 그사이 직접 다시 읽었다 */
  if(s0.visibility&&s0.visibility.public){update(s=>{s.auto.hold={an,at:Date.now()};s.auto.pend=0;s.auto.added=false;arLog(s.auto,{k:"hold",t:an.sentence})});toast("새로 읽은 모습이 준비됐어요.")}
  else{update(s=>arApply(s,an));toast("새 기록으로 젬을 새로 읽었어요.")}
  track("ar_read",{manual:!!manual});return true}
 async function check(manual){if(arBusy)return;setBusy("check");setErr("");let n=0,bad="";
  try{const now=Date.now(),tried=(cur.current.auto||{}).tried||{};const T=arSources(cur.current.sources).filter(t=>manual||now-Math.max(t.at||0,tried[t.id]||0)>=AR_EVERY);
   for(const t of T){try{const r=await arRead(t);n+=r.fresh;save(r)}catch(e){bad=`${t.title}: ${arErr(e&&e.code)}`;update(s=>{s.auto.tried={...(s.auto.tried||{}),[t.id]:Date.now()}})}}
   if(T.length)track("ar_check",{t:T.length,n,manual:!!manual});
   const did=await think(manual);if(manual&&!did&&!bad)toast(n?`새 기록 ${n}개를 담아 두었어요.`:"지난번 이후 새로 올라온 것은 없어요.");if(bad&&manual&&live.current)setErr(bad)}
  catch(e){if(live.current&&manual)setErr(e&&e.code==="daily_limit"?"오늘 AI 읽기 횟수를 다 썼어요. 내일 이어서 읽을게요.":"새 기록은 담았지만 해석은 마치지 못했어요. 다음에 이어서 읽을게요.")}
  finally{setBusy("")}}
 useEffect(()=>{if(!on)return;const t=setTimeout(()=>check(false),2500);const f=()=>{if(document.visibilityState==="visible")check(false)};document.addEventListener("visibilitychange",f);return()=>{clearTimeout(t);document.removeEventListener("visibilitychange",f)}},[on,arGrown(st)>=AR_MIN]);
 async function add(e){e&&e.preventDefault();if(arBusy||(!on&&!agree))return;setErr("");let t;try{t=arDetect(ref);if(list.length>=AR_MAX)throw {code:"ar_full"}}catch(x){setErr(arErr(x.code));return}
  setBusy("add");try{const r=await arRead({...t,old:t.kind==="yt"?st.sources.youtubeChannel:null});const old=arSources(cur.current.sources).find(x=>x.id===r.id);if(old)r.isNew=t.kind==="yt"&&r.isNew;save(r);if(!on)start();if(live.current)setRef("");track("ar_add",{kind:t.kind});toast(`${r.title} · 연결했어요.`);await think(false)}
  catch(x){if(live.current)setErr(x&&x.code==="daily_limit"?"연결했어요. 오늘 AI 읽기 횟수를 다 써서 내일 읽을게요.":arErr(x&&x.code))}finally{setBusy("")}}
 function start(){update(s=>{s.auto={...(s.auto||{}),on:true,agree:{at:Date.now(),v:"auto-1"}}})}
 const drop=t=>{update(s=>{if(t.kind==="yt"){s.sources.youtube="";s.sources.youtubeChannel=null}else s.sources.links=linkList(s.sources).filter(x=>x.id!==t.id);if(s.auto)arLog(s.auto,{k:"drop",t:t.title})});toast(`${t.title} · 뺐어요.`)};
 const undo=()=>{update(s=>{const u=s.auto&&s.auto.undo;if(!u)return;s.analysis={...u.analysis,at:Date.now()};s.analyses=u.analyses;delete s.auto.undo;arLog(s.auto,{k:"undo",t:displaySentence(u.analysis)})});toast("이전 해석으로 되돌렸어요.")};
 const LOG={add:x=>`${x.t} 연결`,drop:x=>`${x.t} 뺌`,new:x=>`${x.t} · 새 기록 ${x.n}개${x.x&&x.x.length?` (${x.x.join(", ")})`:""}`,read:x=>`젬을 새로 읽음 · "${x.t}"`,hold:x=>`새로 읽은 모습 준비 · "${x.t}"`,undo:()=>"이전 해석으로 되돌림"};
 const BT={add:"읽어보는 중…",check:"새 기록을 확인하는 중…",read:"새 기록으로 젬을 다시 읽는 중이에요. 다른 화면을 봐도 괜찮아요.",wait:"읽는 중…"};
 return html`<div className="stack">
  <h3>주소만 넣어 두면, 새 기록을 스스로 읽어요.</h3>
  ${!list.length&&html`<p className="small muted" style=${{margin:0}}>네이버 블로그, 유튜브 채널, 티스토리, 브런치, 벨로그, GitHub처럼 공개된 내 주소면 돼요. 로그인도 필요 없어요.</p>`}
  ${list.length>0&&html`<div className="sgp-src">${list.map(t=>html`<div key=${t.id}><span><b>${t.title}</b><small>${t.kind==="yt"?"유튜브 채널":linkSvc(t.kind).n} · ${sgWhen(t.at||Date.now())} 읽음</small></span><button className="linkbtn small" aria-label=${t.title+" 빼기"} disabled=${!!busy} onClick=${()=>drop(t)}>빼기</button></div>`)}</div>`}
  <form className="row" style=${{flexWrap:"nowrap",gap:"8px"}} onSubmit=${add}><input type="text" className="grow" style=${{minWidth:0}} aria-label="내 공개 주소" placeholder="blog.naver.com/아이디" autoCapitalize="none" autoCorrect="off" value=${ref} onChange=${e=>{setRef(e.target.value);setErr("")}}/><button className="btn" style=${{flex:"none"}} disabled=${!!busy||!ref.trim()||(!on&&!agree)}>${busy==="add"?"읽는 중…":"연결"}</button></form>
  ${!on&&html`<label className="checkline"><input type="checkbox" checked=${agree} onChange=${e=>setAgree(e.target.checked)}/><span>내 공개 기록이에요. 앱을 열 때마다 새로 읽고 AI로 분석해 젬에 반영하는 데 동의해요.</span></label>`}
  ${!on&&list.length>0&&html`<button className="btn" disabled=${!agree||!!busy} onClick=${start}>연결해 둔 ${list.length}곳, 지금부터 스스로 읽기</button>`}
  ${busy&&busy!=="add"&&html`<p className="small muted" role="status" style=${{margin:0}}>${BT[busy]}</p>`}
  ${err&&html`<p className="err" role="alert" style=${{margin:0}}>${err}</p>`}
  ${A.hold&&html`<div className="panel tint stack"><b>새로 읽은 모습이 준비됐어요</b><p style=${{margin:0}}>${A.hold.an.sentence}</p><span className="small muted">카드를 공개 중이라, 다른 사람에게 보이기 전에 먼저 여쭤봐요.</span><div className="row"><button className="btn sm grow" disabled=${!!busy} onClick=${()=>{update(s=>{if(s.auto.hold)arApply(s,s.auto.hold.an)});toast("젬에 반영했어요.")}}>반영하기</button><button className="btn ghost sm grow" disabled=${!!busy} onClick=${()=>update(s=>{delete s.auto.hold})}>그대로 두기</button></div></div>`}
  ${on&&html`<details><summary>스스로 읽은 기록</summary>
   <div className="row"><button className="btn quiet sm" disabled=${!!busy} onClick=${()=>check(true)}>지금 확인하기</button>${A.undo&&html`<button className="btn ghost sm" disabled=${!!busy} onClick=${undo}>이전 해석으로</button>`}</div>
   <div className="sgp-log">${(A.log||[]).slice(0,8).map((x,i)=>html`<div key=${i}><span>${(LOG[x.k]||(()=>""))(x)}</span><time>${sgWhen(x.at)}</time></div>`)}</div>
   <p className="small muted" style=${{margin:0}}>앱을 열 때 반나절에 한 번 확인하고, 새 기록이 ${AR_MIN}개 이상 쌓이면 사흘에 한 번까지 젬을 새로 읽어요. 직접 고친 문장은 바꾸지 않아요.</p>
   <button className="linkbtn small" disabled=${!!busy} onClick=${()=>{update(s=>{s.auto={...s.auto,on:false}});setAgree(false);toast("스스로 읽기를 멈췄어요.")}}>스스로 읽기 멈추기</button></details>`}
 </div>`;
}
