"use strict";
/* MIB · 1기 CBT 이후 연장 운영 — 계속 쓰려면 새 보관 조건에 다시 동의한다.
   1기 가입 때의 약속은 'CBT 종료 후 30일 안에 모두 삭제'였으므로, 동의하지 않은 기록은 그 약속대로 처리한다.
   동의 여부는 서버(profiles.consent.extend)에 남고, 나와 운영자만 본다. */

const PH_DEFAULT={stage:"cbt",cbt_end:"",label:"CBT 1기"};
function phaseDeadline(ph){if(!ph||!ph.cbt_end)return "";const d=new Date(ph.cbt_end+"T00:00:00+09:00");d.setDate(d.getDate()+30);return `${d.getMonth()+1}월 ${d.getDate()}일`}
const extendDone=c=>!!(c&&((c.extend&&c.extend.agree)||String(c.version||"").startsWith("ext")));
const extendAsked=c=>!!(c&&c.extend);

function ContinueSheet({ph,consent,onDone,onLater,onData,toast,demo}){
 const [research,setResearch]=useState(consent&&consent.research!==false);const [busy,setBusy]=useState(false);const [ok,setOk]=useState(false);
 const due=phaseDeadline(ph);const declined=consent&&consent.extend&&consent.extend.agree===false;
 async function agree(v){if(demo){onDone({...consent,extend:{agree:v}});return}setBusy(true);try{const c=await api.continueService(v,v?research:null);track("continue",{agree:v});if(v){setOk(true);setTimeout(()=>onDone(c),1400)}else{toast(`알겠어요. ${due||"약속한 기한"}까지는 지금처럼 쓰고 내보낼 수 있어요.`);onDone(c)}}catch(e){toast("저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.")}finally{setBusy(false)}}
 if(ok)return html`<div className="cont-ov" role="dialog" aria-modal="true" aria-label="계속 함께해요"><div className="cont-card done"><span className="cont-gem" aria-hidden="true">✦</span><h2 className="serif">계속 함께해요</h2><p className="small muted">젬과 기록, 친구와 마음은 그대로예요.</p></div></div>`;
 return html`<div className="cont-ov" role="dialog" aria-modal="true" aria-label="1기 CBT가 끝났어요">
  <div className="cont-card">
   <span className="eyebrow">MIB · ${ph.label||"연장 운영"}</span>
   <h2 className="serif">1기 CBT가 끝났어요.<br/>그래도 젬은 계속 자랄 수 있어요</h2>
   <p className="small">함께해 주셔서 고맙습니다. 정식 서비스 전까지 MIB를 계속 열어 두기로 했어요. 지금처럼 쓰려면 아래 내용에 한 번 더 동의해 주세요.</p>
   <ul className="cont-list">
    <li><b>그대로 이어져요</b> 젬·카드·선반·휘장·친구·받은 마음과 업적이 모두 그대로예요.</li>
    <li><b>보관 기간이 바뀌어요</b> 가입 때는 'CBT 종료 후 30일 안에 삭제'였어요. 동의하면 연장 운영 기간 동안 보관하고, 운영을 마치면 미리 알린 뒤 30일 안에 지워요. 정식 서비스로 옮길 때는 다시 묻고 옮겨요.</li>
    <li><b>나머지는 같아요</b> 원문 기록은 나만 보고, 카드는 내가 고른 항목만 보이며, AI 해석(Anthropic, 미국)도 가입 때와 같은 방식이에요.</li>
    <li><b>바뀔 수 있어요</b> 연장 운영 중에도 기능이 바뀌거나 잠시 멈출 수 있어요.</li>
    <li><b>떠날 자유</b> 언제든 전체를 내보내고 계정째 지울 수 있어요.</li>
   </ul>
   <label className="checkline"><input type="checkbox" checked=${research} onChange=${e=>setResearch(e.target.checked)}/><span><b>(선택) 서비스 개선 연구</b><br/><span className="small muted">사용 통계를 이름 없이 정식 서비스 설계에 써요.</span></span></label>
   <button className="btn block" disabled=${busy} onClick=${()=>agree(true)}>${busy?"저장하는 중…":"동의하고 계속 쓰기"}</button>
   <div className="row" style=${{gap:"8px"}}><button className="btn ghost grow" disabled=${busy} onClick=${onData}>내보내기 · 지우기</button>${!declined&&html`<button className="btn ghost grow" disabled=${busy} onClick=${()=>agree(false)}>동의하지 않을래요</button>`}</div>
   <button className="linkbtn small" onClick=${onLater}>나중에 정할게요${due?` · ${due}까지`:""}</button>
   ${due&&html`<p className="small faint">동의하지 않으면 가입 때 약속대로 ${due}까지 쓰고 내보낼 수 있고, 그 뒤 기록을 지워요.</p>`}
  </div></div>`;
}

/* 아직 동의하지 않은 사람에게 화면 위쪽에 남는 한 줄 */
function ContinueBar({ph,onOpen}){const due=phaseDeadline(ph);return html`<button className="cont-bar" onClick=${onOpen}><span>1기 CBT가 끝났어요 · 계속 쓰려면 동의가 필요해요${due?` (${due}까지)`:""}</span><b>확인 ›</b></button>`}
