(() => {
  "use strict";
  const E=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
  const H=(tag,text,cls)=>E(tag,cls,text);
  const btn=(text,cls,fn)=>{const b=H("button",text,cls||"secondary");b.type="button";b.addEventListener("click",fn);return b;};
  const D=window.SingboxDateTime;
  const fmtDate=v=>D.formatDate(v)||"–";
  const local=v=>v?new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Helsinki",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(v)).replace(" ","T"):"";
  const formatDT=v=>v?fmtDate(local(v).slice(0,10))+" klo "+local(v).slice(11,16):"–";
  const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Helsinki",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const plus=(d,n)=>{const x=new Date(d+"T00:00:00Z");x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10);};
  const days=p=>{const a=[];for(let d=p.starts_on;d<=p.ends_on&&a.length<42;d=plus(d,1))a.push(d);return a;};
  const weekday=d=>new Intl.DateTimeFormat("fi-FI",{weekday:"short",timeZone:"UTC"}).format(new Date(d+"T00:00:00Z"));
  const hours=s=>(Date.parse(s.ends_at)-Date.parse(s.starts_at))/3600000;
  const number=v=>new Intl.NumberFormat("fi-FI",{maximumFractionDigits:2}).format(v);
  const kindLabel={prefer:"Toivoo vuoroa",available:"Sopii",unavailable:"Ei voi"};
  let root=null,rpc=null,info=null,periodId="",tab="plan",extraFilter="all",busy=false,version=0,dialog=null,invite=null,status="";
  const worker=id=>info?.employees.find(e=>String(e.id)===String(id));
  const period=()=>info?.periods.find(p=>String(p.id)===String(periodId));
  const selectedShifts=()=>info?.shifts.filter(s=>String(s.period_id)===String(periodId))||[];
  const extra=()=>info?.extra_work||[];
  const extraStatus={pending:"Odottaa vahvistusta",approved:"Vahvistettu",rejected:"Hylätty",withdrawn:"Peruttu"};
  const extraClass={pending:"prefer",approved:"available",rejected:"off",withdrawn:"off"};
  const extraSelected=p=>extra().filter(x=>x.status==="approved"&&local(x.starts_at).slice(0,10)>=p.starts_on&&local(x.starts_at).slice(0,10)<=p.ends_on);
  const clockRange=x=>local(x.starts_at).slice(11,16)+"–"+local(x.ends_at).slice(11,16)+(local(x.starts_at).slice(0,10)!==local(x.ends_at).slice(0,10)?" +1":"");
  const prefs=()=>info?.preferences.filter(p=>String(p.period_id)===String(periodId))||[];
  function preferenceFor(id,d){return prefs().find(p=>String(p.employee_id)===String(id)&&p.pref_date===d);}
  function shiftConflict(s){
    const from=local(s.starts_at),until=local(s.ends_at);
    const relevant=prefs().filter(p=>String(p.employee_id)===String(s.employee_id));
    return relevant.some(p=>{
      let a=p.pref_date+"T"+(p.from_time?.slice(0,5)||"00:00"),b;
      if(p.until_time){const t=p.until_time.slice(0,5);b=(t<=p.from_time.slice(0,5)?plus(p.pref_date,1):p.pref_date)+"T"+t;}
      else b=plus(p.pref_date,1)+"T00:00";
      if(p.kind==="unavailable")return from<b&&until>a;
      return p.from_time&&p.pref_date===from.slice(0,10)&&(from<a||until>b);
    });
  }
  async function load(){
    if(!rpc||busy)return;
    const token=version;busy=true;render();
    try{
      const data=await rpc("singbox_workforce_admin_view");
      if(token!==version)return;
      if(!data||!["employees","periods","preferences","shifts"].every(k=>Array.isArray(data[k])))throw new Error("Työvuorotietoja ei saatu.");
      info=data;if(!period())periodId=String((data.periods.filter(p=>p.ends_on>=today()).sort((a,b)=>a.starts_on.localeCompare(b.starts_on))[0]||data.periods[0])?.id||"");status="";
    }catch(e){if(token===version)status=e.message||"Tietojen haku epäonnistui.";}
    finally{if(token===version){busy=false;render();}}
  }
  async function action(name,payload){
    return rpc("singbox_workforce_admin_action",{p_action:name,p_payload:payload});
  }
  function alertText(text,kind="error"){const n=H("p",text,kind);n.setAttribute("role",kind==="error"?"alert":"status");return n;}
  function addNav(header){
    const group=E("div","wf-tabs");
    for(const [k,label] of [["plan","Työvuorot"],["employees","Työntekijät"],["extra","Lisätyöt"+(extra().filter(x=>x.status==="pending").length?" ("+extra().filter(x=>x.status==="pending").length+")":"")]]){
      const b=btn(label,"wf-tab"+(tab===k?" selected":""),()=>{tab=k;render();});b.setAttribute("aria-pressed",String(tab===k));group.append(b);
    }
    const a=H("a","Työntekijän näkymä ↗","secondary compact");a.href="tyovuorot.html";a.target="_blank";a.rel="noopener";group.append(a);header.append(group);
  }
  function render(){
    if(!root)return;
    root.replaceChildren();
    const header=E("div","wf-heading");header.append(H("h1","Työvuorot ja työntekijät"),H("p","Suunnittele työvuorot toiveiden pohjalta ja julkaise valmis lista."));
    addNav(header);root.append(header);
    if(status)root.append(alertText(status));
    if(!info){root.append(H("p",busy?"Ladataan työvuoroja…":"Työvuorotietoja ei ole vielä ladattu.","wf-muted"));if(!busy)root.append(btn("Yritä uudelleen","secondary",load));return;}
    if(tab==="employees")renderEmployees();else if(tab==="extra")renderExtra();else renderPlan();
  }
  function renderEmployees(){
    const heading=E("div","wf-section-head");heading.append(H("h2","Työntekijät"),btn("+ Lisää työntekijä","primary",()=>employeeDialog()));root.append(heading);
    const panel=E("div","wf-panel");
    if(!info.employees.length)panel.append(H("p","Lisää ensimmäinen työntekijä ja kopioi hänelle henkilökohtainen kutsu.","wf-empty"));
    else{
      const list=E("div","wf-employee-list");
      for(const e of info.employees){
        const row=E("div","wf-employee-row"),left=E("div"),ops=E("div","wf-actions");
        left.append(H("strong",e.name),H("p",e.email,"wf-muted"));
        left.append(H("span",!e.active?"Ei käytössä":e.linked?"Tunnus aktiivinen":e.invite_expires_at&&Date.parse(e.invite_expires_at)>Date.now()?"Kutsu luotu":"Tunnusta ei vielä liitetty","wf-chip "+(!e.active?"off":e.linked?"available":"prefer")));
        if(e.active&&!e.linked)ops.append(btn("Luo uusi kutsu","secondary compact",()=>runInvite(e)));
        ops.append(btn(e.active?"Poista käytöstä":"Ota käyttöön","secondary compact",()=>toggleEmployee(e)));
        row.append(left,ops);list.append(row);
      }
      panel.append(list);
    }
    root.append(panel);
  }
  async function runInvite(e){
    if(busy)return;
    if(!window.confirm("Luodaanko uusi kutsu työntekijälle "+e.name+"? Aiempi käyttämätön kutsu lakkaa toimimasta."))return;
    const token=version;busy=true;
    try{const r=await action("employee_invite",{id:e.id});if(token!==version)return;showInvite(r);busy=false;await load();}
    catch(e){if(token===version){status=e.message;busy=false;render();}}
  }
  async function toggleEmployee(e){
    if(busy)return;
    if(!window.confirm(e.active?"Poistetaanko "+e.name+" käytöstä? Työntekijä ei enää pääse työvuoronäkymään. Aiemmat tiedot säilyvät.":"Otetaanko "+e.name+" takaisin käyttöön?"))return;
    const token=version;busy=true;
    try{await action("employee_active",{id:e.id,active:!e.active});if(token!==version)return;busy=false;await load();}
    catch(err){if(token===version){status=err.message;busy=false;render();}}
  }
  function renderExtra(){
    const heading=E("div","wf-section-head"),filter=E("select");
    filter.setAttribute("aria-label","Lisätyöilmoitusten tila");
    for(const [v,t] of [["all","Kaikki ilmoitukset"],["pending","Odottaa vahvistusta"],["approved","Vahvistettu"],["rejected","Hylätty"],["withdrawn","Peruttu"]])filter.append(new Option(t,v));
    filter.value=extraFilter;filter.addEventListener("change",()=>{extraFilter=filter.value;render();});
    heading.append(H("h2","Lisätyöilmoitukset"),filter);root.append(heading);
    const panel=E("div","wf-panel"),pending=extra().filter(x=>x.status==="pending");
    panel.append(H("p",pending.length+" odottaa vahvistusta · "+number(pending.reduce((a,x)=>a+hours(x),0))+" h","wf-muted"));
    const list=extra().filter(x=>extraFilter==="all"||x.status===extraFilter).sort((a,b)=>(a.status==="pending"?0:1)-(b.status==="pending"?0:1)||Date.parse(b.starts_at)-Date.parse(a.starts_at));
    if(!list.length)panel.append(H("p","Ei lisätyöilmoituksia tässä näkymässä.","wf-empty"));
    for(const x of list){
      const row=E("div","wf-extra-row"),details=E("div","wf-extra-details"),ops=E("div","wf-actions"),e=worker(x.employee_id);
      details.append(H("strong",e?.name||"Työntekijä"),H("p",fmtDate(local(x.starts_at).slice(0,10))+" · "+clockRange(x)+" · "+number(hours(x))+" h"),H("span",extraStatus[x.status],"wf-chip "+extraClass[x.status]));
      if(x.note)details.append(H("p",x.note,"worker-note"));
      if(x.review_note)details.append(H("p","Päätöksen lisätieto: "+x.review_note,"wf-muted"));
      if(x.reviewed_at)details.append(H("p","Käsitelty "+formatDT(x.reviewed_at),"wf-muted"));
      if(x.status==="pending"){
        const approve=btn("Hyväksy","primary compact",()=>approveExtra(x));approve.disabled=busy;
        const reject=btn("Hylkää","secondary compact",()=>reviewExtraDialog(x,"reject"));reject.disabled=busy;ops.append(approve,reject);
      }else if(x.status==="approved"){const revoke=btn("Peru vahvistus","secondary compact",()=>reviewExtraDialog(x,"revoke"));revoke.disabled=busy;ops.append(revoke);}
      row.append(details,ops);panel.append(row);
    }
    root.append(panel);
  }
  async function approveExtra(x){
    if(busy)return;const token=version;busy=true;render();
    try{await rpc("singbox_workforce_extra_review",{p_id:x.id,p_decision:"approve",p_note:null});if(token!==version)return;busy=false;await load();}
    catch(e){if(token===version){busy=false;status=e.message||"Hyväksyntä epäonnistui.";render();}}
  }
  function reviewExtraDialog(x,decision){
    const revoke=decision==="revoke",note=makeField(revoke?"Perustelu":"Perustelu (valinnainen)","textarea","",{required:revoke,maxLength:500,help:"Näkyy työntekijälle."});
    openForm(revoke?"Peru lisätyön vahvistus":"Hylkää lisätyö",[note],()=>rpc("singbox_workforce_extra_review",{p_id:x.id,p_decision:decision,p_note:note.input.value.trim()||null}));
  }
  function renderPlan(){
    const controls=E("div","wf-periodbar");
    const select=E("select");select.setAttribute("aria-label","Työvuorojakso");
    if(!info.periods.length)select.append(new Option("Ei vielä jaksoja",""));
    for(const p of info.periods)select.append(new Option(D.periodLabel(p.starts_on,p.ends_on),String(p.id)));
    select.value=periodId;select.addEventListener("change",()=>{periodId=select.value;render();});
    controls.append(select,btn("+ Uusi jakso","primary",()=>periodDialog()));root.append(controls);
    const p=period();
    if(!p){root.append(H("p","Luo ensimmäinen kahden viikon jakso. Sen jälkeen työntekijät voivat ilmoittaa työvuorotoiveitaan.","wf-empty wf-panel"));return;}
    const shifts=selectedShifts(),adds=extraSelected(p),ps=prefs(),conflicts=shifts.filter(shiftConflict).length;
    const publication=p.published_at?(p.published_version===p.draft_version?"Julkaistu":"Julkaisuun on muutoksia"):"Luonnos";
    const top=E("div","wf-summary"),summary=E("div","wf-summary-info"),ops=E("div","wf-actions");
    summary.append(H("span",publication,"wf-chip "+(p.published_at&&p.published_version===p.draft_version?"available":"prefer")),
      H("strong",D.periodLabel(p.starts_on,p.ends_on)),H("p","Toiveiden määräaika: "+formatDT(p.preference_deadline),"wf-muted"),
      H("p",shifts.length+" vuoroa · "+number(shifts.reduce((a,s)=>a+hours(s),0))+" h · "+ps.length+" toivetta","wf-muted"));
    if(adds.length)summary.append(H("p","Vahvistettu lisätyö: "+number(adds.reduce((a,x)=>a+hours(x),0))+" h","wf-extra-text"));
    if(p.published_at)summary.append(H("p","Viimeksi julkaistu: "+formatDT(p.published_at),"wf-muted"));
    if(conflicts)summary.append(H("p",conflicts+" vuoroa poikkeaa ilmoitetusta toiveesta.","wf-conflict-label"));
    if(!p.published_at)ops.append(btn("Muuta määräaikaa","secondary compact",()=>deadlineDialog(p)));
    const publish=btn(p.published_at?"Julkaise muutokset":"Julkaise työvuorolista","primary",()=>publishPeriod(p,conflicts));
    publish.disabled=busy||!!p.published_at&&p.published_version===p.draft_version;ops.append(publish);top.append(summary,ops);root.append(top);
    const staff=info.employees.filter(e=>e.active||shifts.concat(adds).some(s=>String(s.employee_id)===String(e.id)));
    if(!staff.length){const empty=E("div","wf-panel wf-empty");empty.append(H("p","Lisää työntekijät ennen vuorojen suunnittelua."),btn("Lisää työntekijä","primary",()=>employeeDialog()));root.append(empty);return;}
    const sc=E("div","wf-calendar-scroll"),table=E("table","wf-calendar"),thead=E("thead"),tr=E("tr");
    tr.append(H("th","Työntekijä","wf-sticky"));
    const dates=days(p);for(const d of dates){const holiday=D.finnishHoliday(d),th=E("th","wf-day"+(d===today()?" wf-today":"")+(holiday?" wf-holiday":""));th.append(H("span",weekday(d)),H("strong",fmtDate(d).slice(0,-5)));if(holiday){th.append(H("small",holiday,"wf-holiday-name"));th.title=holiday+" – sunnuntai-/pyhätyö";}tr.append(th);}
    thead.append(tr);table.append(thead);const body=E("tbody");
    for(const e of staff){
      const row=E("tr");const emp=E("th","wf-sticky");emp.scope="row";emp.append(H("strong",e.name),H("small",number(shifts.concat(adds).filter(s=>String(s.employee_id)===String(e.id)).reduce((a,s)=>a+hours(s),0))+" h"+(!e.active?" · ei käytössä":"")));row.append(emp);
      for(const d of dates){
        const cell=E("td","wf-cell"+(D.finnishHoliday(d)?" wf-holiday-cell":"")),pref=preferenceFor(e.id,d);
        if(pref){const badge=E("div","wf-pref "+pref.kind);badge.append(H("strong",kindLabel[pref.kind]));if(pref.from_time)badge.append(H("small",pref.from_time.slice(0,5)+"–"+pref.until_time.slice(0,5)));if(pref.note)badge.append(H("small",pref.note,"wf-pref-note"));cell.append(badge);}
        const matches=shifts.filter(s=>String(s.employee_id)===String(e.id)&&local(s.starts_at).slice(0,10)===d);
        for(const s of matches){const a=local(s.starts_at),b=local(s.ends_at);const item=btn(a.slice(11,16)+"–"+b.slice(11,16)+(a.slice(0,10)!==b.slice(0,10)?" +1":"")+(shiftConflict(s)?" ⚠":""),"wf-shift"+(shiftConflict(s)?" conflict":""),()=>shiftDialog(p,e,d,s));if(s.label)item.append(H("small",s.label));item.title=s.note||"Muokkaa vuoroa";cell.append(item);}
        for(const x of adds.filter(x=>String(x.employee_id)===String(e.id)&&local(x.starts_at).slice(0,10)===d)){
          const item=btn(clockRange(x),"wf-shift wf-extra-shift",()=>{tab="extra";extraFilter="approved";render();});item.append(H("small","Lisätyö · vahvistettu"));cell.append(item);
        }
        if(e.active){const add=btn("+ Vuoro","wf-add",()=>shiftDialog(p,e,d,null));add.setAttribute("aria-label","Lisää vuoro "+e.name+" "+fmtDate(d));cell.append(add);}
        row.append(cell);
      }
      body.append(row);
    }
    table.append(body);sc.append(table);root.append(sc);
    const legend=E("div","wf-legend");legend.append(H("span","Toivoo vuoroa","wf-chip prefer"),H("span","Sopii","wf-chip available"),H("span","Ei voi","wf-chip unavailable"),H("span","⚠ Poikkeaa toiveesta","wf-conflict-label"),H("span","Vahvistettu lisätyö","wf-chip available"),H("span","Sunnuntai / pyhäpäivä","wf-chip wf-holiday-chip"));root.append(legend);
  }
  async function publishPeriod(p,conflicts){
    if(busy)return;
    const msg=(p.published_at?"Julkaistaanko luonnoksen muutokset?":"Julkaistaanko työvuorolista työntekijöille?")+
      (conflicts?" Listalla on "+conflicts+" toiveesta poikkeavaa vuoroa.":"")+
      (!p.published_at&&Date.parse(p.preference_deadline)>Date.now()?" Toiveiden ilmoitusaika päättyy samalla.":"");
    if(!window.confirm(msg))return;
    const token=version;busy=true;
    try{await action("publish",{id:p.id,expected_version:p.draft_version});if(token!==version)return;busy=false;await load();}
    catch(e){if(token===version){busy=false;status=e.message;render();}}
  }
  function makeField(label,type,value,opts={}){
    const box=E("label","wf-field");box.append(H("span",label));let input;
    if(type==="select"){input=E("select");for(const [v,t] of opts.options||[])input.append(new Option(t,v));}
    else if(type==="textarea"){input=E("textarea");input.rows=3;}
    else{input=E("input");input.type=type==="date"||type==="datetime-local"||type==="time"?"text":type;}
    const dateOnly=type==="date",dateTime=type==="datetime-local",isDate=dateOnly||dateTime,isTime=type==="time",isFormatted=isDate||isTime;
    const fmt=dateOnly?D.formatDate:dateTime?D.formatDateTime:v=>v,parse=dateOnly?D.parseDate:dateTime?D.parseDateTime:D.parseTime;
    const formatHint=dateOnly?"pp.kk.vvvv":dateTime?"pp.kk.vvvv hh:mm":"hh:mm";
    const write=v=>{input.value=isFormatted?fmt(v??""):v??"";};
    const read=()=>{
      if(!isFormatted)return input.value;
      const parsed=parse(input.value);
      if(!parsed)throw Error(label+": anna "+(dateOnly?"kelvollinen päivämäärä (esim. 16.12.2026).":dateTime?"päivämäärä ja 24 tunnin kellonaika (esim. 16.12.2026 18:30).":"kellonaika 24 tunnin muodossa (esim. 18:30)."));
      return parsed;
    };
    write(value);input.required=!!opts.required;if(opts.maxLength)input.maxLength=opts.maxLength;if(opts.min)input.min=opts.min;
    if(isFormatted){
      input.placeholder=formatHint;input.autocomplete="off";input.spellcheck=false;input.maxLength=dateOnly?10:dateTime?17:5;
      if(isTime)input.inputMode="numeric";
      input.addEventListener("blur",()=>{const parsed=parse(input.value);if(parsed)write(parsed);});
    }
    box.append(input);
    if(isDate)box.append(H("small",dateOnly?"Muoto: pp.kk.vvvv":"Muoto: pp.kk.vvvv hh:mm (24 h)","wf-muted"));
    if(opts.help)box.append(H("small",opts.help,"wf-muted"));return {box,input,read,write};
  }
  function closeDialog(){if(dialog){dialog.close();dialog.remove();dialog=null;}}
  function openForm(title,fields,onSave,onDelete){
    closeDialog();const d=E("dialog","wf-dialog");dialog=d;const form=E("form","wf-form"),head=E("header","dialog-header");head.append(H("h2",title),btn("×","icon-btn",closeDialog));form.append(head);
    const content=E("div","dialog-scroll wf-form-content");for(const f of fields)content.append(f.box);
    const error=H("p","","error");error.hidden=true;content.append(error);form.append(content);
    const footer=E("footer","dialog-footer"),actions=E("div","dialog-actions"),save=H("button","Tallenna","primary");save.type="submit";
    actions.append(btn("Peruuta","secondary",closeDialog),save);if(onDelete)footer.append(btn("Poista vuoro","danger",async()=>{if(!window.confirm("Poistetaanko vuoro luonnoksesta?"))return;await submit(onDelete);}));footer.append(actions);form.append(footer);d.append(form);document.body.append(d);
    let pending=false;const token=version;
    async function submit(fn){
      if(pending)return;pending=true;save.disabled=true;error.hidden=true;
      for(const b of form.querySelectorAll("button"))b.disabled=true;
      try{const result=await fn();if(token!==version)return;closeDialog();if(result?.invite_code)showInvite(result);await load();}
      catch(e){if(token===version){error.textContent=e.message||"Tallennus epäonnistui.";error.hidden=false;}}
      finally{pending=false;for(const b of form.querySelectorAll("button"))b.disabled=false;}
    }
    form.addEventListener("submit",e=>{e.preventDefault();submit(onSave);});d.addEventListener("cancel",e=>{e.preventDefault();if(!pending)closeDialog();});d.showModal();
  }
  function employeeDialog(){
    const name=makeField("Työntekijän nimi","text","",{required:true,maxLength:120}),email=makeField("Sähköposti","email","",{required:true,maxLength:254});
    openForm("Lisää työntekijä",[name,email],()=>action("employee_create",{name:name.input.value,email:email.input.value}));
  }
  function periodDialog(){
    let start=today();const dow=new Date(start+"T00:00:00Z").getUTCDay();start=plus(start,(8-dow)%7||7);
    if(info.periods.length){const latest=info.periods.map(p=>p.ends_on).sort().at(-1);if(latest>=start)start=plus(latest,1);}
    const a=makeField("Jakso alkaa","date",start,{required:true}),b=makeField("Jakso päättyy","date",plus(start,13),{required:true}),deadline=makeField("Työvuorotoiveiden määräaika","datetime-local",plus(start,-3)+"T18:00",{required:true,help:"Suomen aika. Määräajan on oltava ennen jakson alkua."});
    a.input.addEventListener("change",()=>{const startDate=D.parseDate(a.input.value);if(startDate){b.write(plus(startDate,13));deadline.write(plus(startDate,-3)+"T18:00");}});
    openForm("Uusi työvuorojakso",[a,b,deadline],async()=>{const r=await action("period_create",{starts_on:a.read(),ends_on:b.read(),deadline_local:deadline.read()});periodId=String(r.id);return r;});
  }
  function deadlineDialog(p){
    const f=makeField("Uusi määräaika","datetime-local",local(p.preference_deadline),{required:true});
    openForm("Muuta toiveiden määräaikaa",[f],()=>action("period_deadline",{id:p.id,deadline_local:f.read()}));
  }
  function shiftDialog(p,e,d,s){
    const employee=makeField("Työntekijä","select",String(e.id),{required:true,options:info.employees.filter(x=>x.active).map(x=>[String(x.id),x.name])});
    // Uudessa vuorossa kalenterin solu määrittää päivän. Muokkauksessa
    // päivämäärät säilyvät muutettavina, jotta vuoron voi myös siirtää.
    const from=makeField("Vuoro alkaa",s?"datetime-local":"time",s?local(s.starts_at):"14:00",{required:true});
    const until=makeField("Vuoro päättyy",s?"datetime-local":"time",s?local(s.ends_at):"23:00",{required:true,help:s?"Yön yli jatkuvassa vuorossa anna seuraavan päivän päivämäärä.":""});
    if(!s){
      const hint=H("small","","wf-muted");hint.setAttribute("aria-live","polite");until.box.append(hint);
      const updateHint=()=>{
        const a=D.parseTime(from.input.value),b=D.parseTime(until.input.value);
        hint.textContent=a&&b&&b<a?"Päättyy seuraavana päivänä "+fmtDate(plus(d,1))+".":a&&b&&a===b?"Aloitus- ja päättymisaikojen tulee olla eri ajat.":"24 h · Yön yli jatkuva vuoro päättyy automaattisesti seuraavana päivänä.";
      };
      for(const field of [from,until])field.input.addEventListener("input",updateHint);
      updateHint();
    }
    const label=makeField("Tehtävä / vuoron nimi","text",s?.label||"",{maxLength:120});
    const note=makeField("Viesti työntekijälle","textarea",s?.note||"",{maxLength:500,help:"Näkyy työntekijälle vasta julkaistussa vuorossa."});
    const title=s?"Muokkaa vuoroa":"Lisää vuoro · "+weekday(d)+" "+fmtDate(d);
    openForm(title,[employee,from,until,label,note],()=>{
      let start=from.read(),end=until.read();
      if(!s){
        if(start===end)throw Error("Aloitus- ja päättymisaikojen tulee olla eri ajat.");
        const endDate=end<start?plus(d,1):d;
        start=d+"T"+start;end=endDate+"T"+end;
      }
      return action("shift_save",{id:s?.id??null,period_id:p.id,employee_id:Number(employee.input.value),start_local:start,end_local:end,label:label.input.value,note:note.input.value,expected_updated_at:s?.updated_at??null});
    },s?()=>action("shift_delete",{id:s.id,period_id:p.id,expected_updated_at:s.updated_at}):null);
  }
  function showInvite(result){
    if(invite){invite.close();invite.remove();}
    const d=E("dialog","wf-dialog");invite=d;
    const title=H("h2","Työntekijän kutsu"),body=E("div","dialog-scroll wf-form-content");
    const link=new URL("tyovuorot.html",location.href).href;
    const msg="Tervetuloa SiNG BOXin työvuorojärjestelmään!\nAvaa "+link+" ja valitse Ota tunnus käyttöön.\nSähköposti: "+result.email+"\nKutsukoodi: "+result.invite_code+"\nKutsu on voimassa "+formatDT(result.expires_at)+" asti. Valitse oma salasana.";
    const text=E("textarea","wf-invite");text.readOnly=true;text.rows=7;text.value=msg;body.append(H("p","Kopioi kutsu ja toimita se henkilökohtaisesti työntekijälle. Koodia ei näytetä uudelleen sulkemisen jälkeen."),text);
    const feedback=H("p","","wf-muted");body.append(feedback);
    const close=()=>{text.value="";d.close();d.remove();if(invite===d)invite=null;};
    const footer=E("footer","dialog-footer"),actions=E("div","dialog-actions");actions.append(btn("Sulje","secondary",close),btn("Kopioi kutsu","primary",async()=>{try{await navigator.clipboard.writeText(text.value);feedback.textContent="Kutsu kopioitu.";}catch{text.focus();text.select();feedback.textContent="Kopioi valittu teksti."}}));footer.append(actions);
    const head=E("header","dialog-header");head.append(title,btn("×","icon-btn",close));const wrap=E("div","wf-form");wrap.append(head,body,footer);d.append(wrap);document.body.append(d);d.addEventListener("cancel",e=>{e.preventDefault();close();});d.showModal();
  }
  window.SingboxWorkforce={
    open(element,call){root=element;rpc=call;if(!info&&!busy)load();else render();},
    refresh:load,
    reset(){version++;busy=false;info=null;status="";periodId="";tab="plan";extraFilter="all";closeDialog();if(invite){invite.querySelector("textarea").value="";invite.close();invite.remove();invite=null;}if(root)root.replaceChildren();root=null;rpc=null;}
  };
})();
