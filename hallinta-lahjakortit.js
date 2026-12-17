(() => {
"use strict";
let root=null,rpc=null,version=0,busy=false,rows=[],issueRequest=null;
const money=x=>new Intl.NumberFormat("fi-FI",{style:"currency",currency:"EUR"}).format(x/100);
const fmt=(kind,n)=>kind==="money"?money(n):n+" h";
const date=x=>x ? new Intl.DateTimeFormat("fi-FI",{timeZone:"Europe/Helsinki",day:"numeric",month:"numeric",year:"numeric"}).format(new Date(x)):"Ei määräaikaa";
const status={active:"Aktiivinen",revoked:"Mitätöity",expired:"Vanhentunut",used:"Käytetty"};
const purpose={sale:"Myynti",compensation:"Hyvitys"};
const events={issued:"Luotu",test_redeemed:"Testikäyttö",revoked:"Mitätöity"};
const $=id=>root?.querySelector("#"+id);
function el(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;}
function msg(text="",error=false){const e=$("giftMessage");if(!e)return;e.className=error?"error":"notice";e.textContent=text;e.hidden=!text;}
function setBusy(v){busy=v;root?.querySelectorAll("[data-gift-action]").forEach(b=>b.disabled=v);}
function clearCode(){if(!$("giftResult"))return;$("giftCode").value="";$("giftResult").hidden=true;}
function reset(){version++;if(root)root.replaceChildren();root=null;rpc=null;busy=false;rows=[];issueRequest=null;}
async function call(action,payload={}){return rpc("singbox_gift_card_admin",{p_action:action,p_payload:payload});}
function open(container,fn){
 if(root===container){refresh();return;}
 root=container;rpc=fn;version++;rows=[];issueRequest=null;
 container.innerHTML=`
 <div class="page-heading"><div><h1>Lahjakortit<span class="accent">.</span></h1><p>Luo kortteja, seuraa saldoja ja tarkista niiden käyttöhistoria.</p></div><div class="heading-actions"><button class="primary" type="button" id="giftAdd" data-gift-action>+ Luo lahjakortti</button></div></div>
 <p class="hint">Esikatselu: kortit ja niiden käyttö ovat testitapahtumia. Oikeaa maksua tai myyntikirjausta ei synny.</p>
 <p id="giftMessage" role="status" hidden></p>
 <section class="table-panel" id="giftIssuePanel" hidden style="padding:20px;margin-bottom:18px">
  <h2 class="section-title">Uusi lahjakortti</h2>
  <form id="giftForm" class="form-grid">
   <label class="field">Lahjakortin tyyppi<select id="giftKind"><option value="money">Euromääräinen</option><option value="hours">Karaoketunteja</option></select></label>
   <label class="field"><span id="giftAmountLabel">Arvo (€)</span><input id="giftValue" type="number" min="0.01" max="10000" step="0.01" required value="50"></label>
   <label class="field">Luomisen syy<select id="giftPurpose"><option value="sale">Myynti (testi)</option><option value="compensation">Hyvitys (testi)</option></select></label>
   <label class="field">Voimassa asti (valinnainen)<input id="giftExpiry" type="date"></label>
   <label class="field" style="grid-column:1/-1">Viite / huomautus (valinnainen)<input id="giftReference" maxlength="120" placeholder="Esim. testimyynti"></label>
   <div class="dialog-actions" style="grid-column:1/-1"><button class="secondary" id="giftCancel" type="button" data-gift-action>Peruuta</button><button type="submit" class="primary" data-gift-action>Luo testilahjakortti</button></div>
  </form>
 </section>
 <section class="table-panel" id="giftResult" hidden style="padding:20px;margin-bottom:18px">
  <h2 class="section-title">Lahjakortti luotu</h2><p id="giftResultDescription"></p>
  <label for="giftCode">Lahjakorttikoodi – kopioi asiakkaalle</label>
  <div class="pairing-code-row"><input id="giftCode" readonly autocomplete="off" spellcheck="false"><button class="primary" id="giftCopy" type="button">Kopioi</button></div>
  <p class="hint">Koko koodia ei tallenneta luettavassa muodossa eikä näytetä uudelleen. Voit kokeilla sitä varaussivun esikatselussa.</p>
  <button class="secondary" id="giftDone" type="button">Sulje</button>
 </section>
 <div class="metric-grid" id="giftMetrics"></div>
 <div class="table-panel"><div class="table-toolbar"><label class="search-wrap"><span aria-hidden="true">⌕</span><input type="search" id="giftSearch" placeholder="Hae tunnisteella tai viitteellä…" aria-label="Hae lahjakortteja"></label><select id="giftFilter" aria-label="Rajaa tilan mukaan"><option value="">Kaikki</option><option value="active">Aktiiviset</option><option value="used">Käytetyt</option><option value="expired">Vanhentuneet</option><option value="revoked">Mitätöidyt</option></select><span class="row-count" id="giftCount"></span></div>
 <div class="table-scroll"><table><thead><tr><th>Tunniste</th><th>Arvo</th><th>Saldo</th><th>Myönnetty</th><th>Voimassa</th><th>Tila</th><th>Toiminnot</th></tr></thead><tbody id="giftRows"></tbody></table></div><div class="empty" id="giftEmpty" hidden>Ei lahjakortteja.</div></div>
 <dialog id="giftHistoryDialog" aria-labelledby="giftHistoryTitle"><div class="edit-form"><header class="dialog-header"><h2 id="giftHistoryTitle">Käyttöhistoria</h2><button id="giftHistoryClose" class="icon-btn" type="button" aria-label="Sulje">×</button></header><div class="dialog-scroll" id="giftHistoryBody"></div><footer class="dialog-footer"><button id="giftHistoryDone" type="button" class="secondary">Sulje</button></footer></div></dialog>`;
 $("giftAdd").addEventListener("click",()=>{clearCode();$("giftIssuePanel").hidden=false;if(!issueRequest)issueRequest=crypto.randomUUID();$("giftValue").focus();});
 $("giftCancel").addEventListener("click",()=>{$("giftIssuePanel").hidden=true;issueRequest=null;});
 $("giftKind").addEventListener("change",()=>{const h=$("giftKind").value==="hours";$("giftAmountLabel").textContent=h?"Karaoketunnit":"Arvo (€)";$("giftValue").min=h?"1":"0.01";$("giftValue").max=h?"100":"10000";$("giftValue").step=h?"1":"0.01";$("giftValue").value=h?"2":"50";});
 $("giftForm").addEventListener("submit",issue);
 $("giftSearch").addEventListener("input",render);
 $("giftFilter").addEventListener("change",render);
 $("giftCopy").addEventListener("click",async()=>{try{await navigator.clipboard.writeText($("giftCode").value);msg("Koodi kopioitu.");}catch{$("giftCode").select();msg("Koodi valittu. Kopioi se laitteen kopiointitoiminnolla.");}});
 $("giftDone").addEventListener("click",clearCode);
 $("giftHistoryClose").addEventListener("click",()=>$("giftHistoryDialog").close());
 $("giftHistoryDone").addEventListener("click",()=>$("giftHistoryDialog").close());
 refresh();
}
async function refresh(){if(!root||busy)return;const v=version;setBusy(true);try{const data=await call("list");if(v!==version)return;if(!Array.isArray(data))throw Error("Lahjakorttilista ei latautunut.");rows=data;render();}catch(e){if(v===version)msg(e.message||"Lahjakorttilistan lataus epäonnistui.",true);}finally{if(v===version)setBusy(false);}}
function render(){
 if(!root)return;
 const q=$("giftSearch").value.toLowerCase().trim(),f=$("giftFilter").value;
 const shown=rows.filter(r=>(!f||r.status===f)&&(!q||[r.suffix,r.reference,purpose[r.purpose],status[r.status]].join(" ").toLowerCase().includes(q)));
 const metrics=$("giftMetrics");metrics.replaceChildren();
 const active=rows.filter(r=>r.status==="active");
 for(const [label,value] of [["Aktiivisia testikortteja",active.length],["Euromääräistä saldoa",money(active.filter(r=>r.kind==="money").reduce((s,r)=>s+r.balance_units,0))],["Karaoketunteja jäljellä",active.filter(r=>r.kind==="hours").reduce((s,r)=>s+r.balance_units,0)+" h"]]){const n=el("div","metric");n.append(el("span","",label),el("strong","",String(value)));metrics.append(n);}
 const body=$("giftRows");body.replaceChildren();
 for(const r of shown){
  const tr=el("tr"), name=el("td"), label=el("div","main-text","SB-••••-"+r.suffix);label.append(el("small","sub-text",purpose[r.purpose]+(r.reference?" · "+r.reference:"")));name.append(label);tr.append(name);
  for(const s of [fmt(r.kind,r.initial_units),fmt(r.kind,r.balance_units),date(r.created_at),date(r.valid_until)])tr.append(el("td","",s));
  const st=el("td");st.append(el("span","pill"+(r.status==="active"?"":" off"),status[r.status]||r.status));tr.append(st);
  const actions=el("td","align-right"), history=el("button","secondary compact","Historia");history.type="button";history.addEventListener("click",()=>historyFor(r));actions.append(history);
  if(r.status==="active"){const revoke=el("button","danger compact","Mitätöi");revoke.type="button";revoke.style.marginLeft="6px";revoke.addEventListener("click",()=>revokeCard(r));actions.append(revoke);}
  tr.append(actions);body.append(tr);
 }
 $("giftEmpty").hidden=shown.length>0;$("giftCount").textContent=shown.length+" / "+rows.length;
}
async function issue(e){
 e.preventDefault();if(busy||!root)return;const v=version,kind=$("giftKind").value,n=Number($("giftValue").value),units=kind==="money"?Math.round(n*100):n;
 if(!Number.isInteger(units)||units<=0||!$("giftForm").reportValidity())return;
 issueRequest=issueRequest||crypto.randomUUID();setBusy(true);msg();
 try{
  const result=await call("issue",{kind,units,purpose:$("giftPurpose").value,valid_until:$("giftExpiry").value,reference:$("giftReference").value,request_id:issueRequest});
  if(v!==version)return;if(typeof result?.code!=="string")throw Error("Koodia ei voitu vahvistaa.");
  $("giftCode").value=result.code;$("giftResultDescription").textContent=fmt(result.kind,result.units)+" · "+(result.valid_until?"Voimassa "+date(result.valid_until):"Ei asetettua määräaikaa");$("giftResult").hidden=false;$("giftIssuePanel").hidden=true;issueRequest=null;
  msg("Testilahjakortti luotu.");
 }catch(err){if(v===version){msg(err.message||"Kortin luominen epäonnistui.",true);}}
 finally{if(v===version){setBusy(false);await refresh();}}
}
async function historyFor(r){if(busy)return;const v=version;setBusy(true);$("giftHistoryTitle").textContent="Kortti SB-••••-"+r.suffix;const b=$("giftHistoryBody");b.replaceChildren(el("p","","Ladataan…"));$("giftHistoryDialog").showModal();try{const list=await call("history",{id:r.id});if(v!==version)return;b.replaceChildren();for(const e of list){const line=el("div","hint");line.append(el("strong","",events[e.type]||e.type),el("p","",date(e.created_at)+" · "+fmt(r.kind,e.units)+" · Saldo "+fmt(r.kind,e.remaining_units)+(e.reason?" · "+e.reason:"")));b.append(line);}if(!list.length)b.append(el("p","","Ei tapahtumia."));}catch(e){if(v===version)b.replaceChildren(el("p","error",e.message));}finally{if(v===version)setBusy(false);}}
async function revokeCard(r){if(busy)return;const reason=window.prompt("Mitätöi testilahjakortti SB-••••-"+r.suffix+"? Anna syy (korttia ei voi enää käyttää).");if(!reason||!reason.trim())return;const v=version;setBusy(true);try{await call("revoke",{id:r.id,reason:reason.trim().slice(0,120)});if(v===version)msg("Testilahjakortti mitätöity.");}catch(e){if(v===version)msg(e.message,true);}finally{if(v===version){setBusy(false);await refresh();}}}
window.SingboxGiftCards={open,refresh,reset};
})();
