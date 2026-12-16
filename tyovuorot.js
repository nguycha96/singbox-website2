(() => {
 "use strict";
 const $=id=>document.getElementById(id);
 const E=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const kind={prefer:"Toivon vuoroa",available:"Minulle sopii",unavailable:"En voi työskennellä"};
 const local=v=>v?new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Helsinki",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(v)).replace(" ","T"):"";
 const D=window.SingboxDateTime;
 const date=v=>D.formatDate(v)||"–";
 const deadline=v=>date(local(v).slice(0,10))+" klo "+local(v).slice(11,16);
 const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Helsinki",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const plus=(d,n)=>{const x=new Date(d+"T00:00:00Z");x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10);};
 const weekday=d=>new Intl.DateTimeFormat("fi-FI",{weekday:"long",timeZone:"UTC"}).format(new Date(d+"T00:00:00Z"));
 const hours=x=>(Date.parse(x.ends_at)-Date.parse(x.starts_at))/3600000;
 const extraStatus={pending:"Odottaa vahvistusta",approved:"Vahvistettu",rejected:"Hylätty",withdrawn:"Peruttu"};
 const extraClass={pending:"prefer",approved:"available",rejected:"off",withdrawn:"off"};
 const extra=()=>info?.extra_work||[];
 const number=v=>new Intl.NumberFormat("fi-FI",{maximumFractionDigits:2}).format(v);
 let client=null,session=null,info=null,current="",mode="login",saving=false,authVersion=0,rows=[],passwordBusy=false,workerTab="plan",historyMonth="all";
 const msg=(id,t)=>{const n=$(id);n.textContent=t||"";n.hidden=!t;};
 const config=()=>window.SINGBOX_REPORT_CONFIG||{};
 function setMode(next){
   mode=next;const activate=next==="activate";$("signInTab").classList.toggle("selected",!activate);$("activateTab").classList.toggle("selected",activate);
   $("workerPasswordLabel").textContent=activate?"Valitse salasana (vähintään 10 merkkiä)":"Salasana";
   $("workerPassword").autocomplete=activate?"new-password":"current-password";$("workerPassword").minLength=activate?10:0;
   $("workerCode").required=activate;$("workerCodeLabel").textContent=activate?"Työnantajan kutsukoodi":"Kutsukoodi (jos sinulla on jo tunnus ja liität sen ensimmäistä kertaa)";
   $("workerLoginButton").textContent=activate?"Ota tunnus käyttöön →":"Kirjaudu sisään →";
   $("workerLoginHint").textContent=activate?"Valitse oma salasana. Kutsu on tarkoitettu vain sille työntekijälle, jolle se luotiin.":"Jos sinulla ei ole vielä tunnusta, pyydä työnantajalta kutsu.";
 }
 function getClient(){
   if(!client){const c=config();if(!window.supabase||!c.supabaseUrl||!c.publishableKey)throw Error("Kirjautumispalvelun lataus epäonnistui.");
     client=window.supabase.createClient(c.supabaseUrl,c.publishableKey,{auth:{persistSession:false,autoRefreshToken:true,detectSessionInUrl:false}});
     client.auth.onAuthStateChange(event=>{if(event==="SIGNED_OUT")exit();});
   }return client;
 }
 async function rpc(name,args){const {data,error}=await getClient().rpc(name,args);if(error)throw error;return data;}
 function hasDirty(){return rows.some(r=>JSON.stringify(r.value())!==JSON.stringify(r.initial));}
 function confirmDiscard(){return !hasDirty()||window.confirm("Sinulla on tallentamattomia toiveita. Hylätäänkö muutokset?");}
 function exit(){
   authVersion++;session=null;info=null;current="";rows=[];saving=false;passwordBusy=false;workerTab="plan";historyMonth="all";
   $("workerApp").hidden=true;$("workerLogin").hidden=false;$("workerPassword").value="";$("workerCode").value="";
   $("workerShifts").replaceChildren();$("workerPreferences").replaceChildren();$("workerPeriod").replaceChildren();$("workerPeriod").disabled=false;$("workerName").textContent="";
   msg("workerError","");msg("workerNotice","");closePassword();closeExtra();$("workerHistory").replaceChildren();
 }
 async function login(e){
   e.preventDefault();msg("workerLoginError","");const button=$("workerLoginButton");button.disabled=true;
   const email=$("workerEmail").value.trim().toLowerCase(),password=$("workerPassword").value,code=$("workerCode").value.trim().toLowerCase();
   try{
     if(mode==="activate"){
       button.textContent="Aktivoidaan…";
       const c=config();const r=await fetch(c.supabaseUrl+"/functions/v1/singbox-worker-activate",{method:"POST",headers:{"Content-Type":"application/json","apikey":c.publishableKey},body:JSON.stringify({email,password,code}),cache:"no-store"});
       const d=await r.json();if(!r.ok||!d.ok){if(d.existing_account)setMode("login");throw Error(d.error||"Aktivointi ei onnistunut.");}
       setMode("login");
     }
     button.textContent="Kirjaudutaan…";const {data:auth,error}=await getClient().auth.signInWithPassword({email,password});if(error)throw error;
     session=auth.session;if(!session)throw Error("Kirjautuminen ei onnistunut.");authVersion++;
     try{info=await rpc("singbox_workforce_employee_view");}
     catch(err){if(!code)throw err;await rpc("singbox_workforce_claim",{p_code:code});info=await rpc("singbox_workforce_employee_view");}
     if(!info?.employee)throw Error("Työntekijätietoja ei löydy.");
     $("workerPassword").value="";$("workerCode").value="";$("workerName").textContent=info.employee.name;
     $("workerLogin").hidden=true;$("workerApp").hidden=false;render();
   }catch(err){
     const t=err.message||"Kirjautuminen epäonnistui.";
     if(session){try{await client.auth.signOut({scope:"local"});}catch{}exit();$("workerCode").value=code;}
     msg("workerLoginError",t);
   }finally{button.disabled=false;button.textContent=mode==="activate"?"Ota tunnus käyttöön →":"Kirjaudu sisään →";}
 }
 function selected(){return info?.periods.find(p=>String(p.id)===current);}
 function render(){
   const select=$("workerPeriod");select.replaceChildren();
   if(!selected())current=String((info.periods.filter(p=>p.ends_on>=today()).sort((a,b)=>a.starts_on.localeCompare(b.starts_on))[0]||info.periods[0])?.id||"");
   if(!info.periods.length)select.append(new Option("Ei vielä työvuorojaksoja",""));
   for(const p of info.periods)select.append(new Option(D.periodLabel(p.starts_on,p.ends_on),String(p.id)));
   select.value=current;renderPeriod();renderHistory();showTab();
 }
 function showTab(){
   $("workerPlanPanel").hidden=workerTab!=="plan";$("workerHistory").hidden=workerTab!=="history";
   for(const [id,key] of [["workerPlanTab","plan"],["workerHistoryTab","history"]]){const b=$(id);b.classList.toggle("selected",workerTab===key);b.setAttribute("aria-pressed",String(workerTab===key));}
 }
 function chooseTab(next){
   if(saving||workerTab===next)return;
   if(workerTab==="plan"&&!confirmDiscard())return;
   if(hasDirty())renderPeriod();
   workerTab=next;showTab();if(next==="history")renderHistory();
 }
 function shiftRow(x,isExtra=false,withWithdraw=false){
   const start=local(x.starts_at),end=local(x.ends_at),d=start.slice(0,10),holiday=D.finnishHoliday(d);
   const r=E("div","worker-shift-row"+(holiday?" worker-holiday-row":"")),left=E("div","wf-extra-details"),right=E("div","worker-shift-time");
   left.append(E("strong","",weekday(d)+" "+date(d)));
   if(holiday)left.append(E("span","wf-chip wf-holiday-chip",holiday));
   if(isExtra){
     left.append(E("span","wf-chip "+extraClass[x.status],"Lisätyö · "+extraStatus[x.status]));
     if(x.review_note)left.append(E("p","wf-muted","Päätöksen lisätieto: "+x.review_note));
   }else if(x.label)left.append(E("p","wf-muted",x.label));
   if(x.note)left.append(E("p","worker-note",x.note));
   right.append(E("strong","",start.slice(11,16)+"–"+end.slice(11,16)+(d!==end.slice(0,10)?" (+1 pv)":"")),E("small","wf-muted",number(hours(x))+" h"));
   if(isExtra&&withWithdraw&&x.status==="pending"){const b=E("button","secondary compact","Peru ilmoitus");b.type="button";b.disabled=saving;b.addEventListener("click",()=>withdrawExtra(x));right.append(b);}
   r.append(left,right);return r;
 }
 function renderHistory(){
   const root=$("workerHistory");root.replaceChildren();if(!info)return;
   const records=info.shifts.filter(x=>Date.parse(x.ends_at)<=Date.now()).map(x=>({...x,isExtra:false})).concat(extra().map(x=>({...x,isExtra:true})));
   const months=[...new Set(records.map(x=>local(x.starts_at).slice(0,7)))].sort().reverse();
   if(historyMonth!=="all"&&!months.includes(historyMonth))historyMonth="all";
   const top=E("div","wf-section-head"),select=E("select");select.setAttribute("aria-label","Työhistorian kuukausi");select.append(new Option("Kaikki kuukaudet","all"));
   for(const m of months)select.append(new Option(m.slice(5)+"/"+m.slice(0,4),m));select.value=historyMonth;select.addEventListener("change",()=>{historyMonth=select.value;renderHistory();});
   top.append(E("h2","","Työhistoria ja lisätyöt"),select);root.append(top);
   const list=records.filter(x=>historyMonth==="all"||local(x.starts_at).slice(0,7)===historyMonth).sort((a,b)=>Date.parse(b.starts_at)-Date.parse(a.starts_at));
   const totals=E("div","worker-history-totals");
   for(const [label,items] of [["Menneet työvuorot",list.filter(x=>!x.isExtra)],["Vahvistettu lisätyö",list.filter(x=>x.isExtra&&x.status==="approved")],["Odottaa vahvistusta",list.filter(x=>x.isExtra&&x.status==="pending")]]){
     const metric=E("div","wf-history-metric");metric.append(E("small","wf-muted",label),E("strong","",number(items.reduce((a,x)=>a+hours(x),0))+" h"));totals.append(metric);
   }
   root.append(totals);
   if(!list.length)root.append(E("p","wf-muted","Ei menneitä vuoroja tai lisätyöilmoituksia tässä näkymässä."));
   for(const x of list)root.append(shiftRow(x,x.isExtra,true));
 }
 function extraHint(){
   const d=D.parseDate($("workerExtraDate").value),a=D.parseTime($("workerExtraStart").value),b=D.parseTime($("workerExtraEnd").value);
   $("workerExtraHint").textContent=d&&a&&b&&b<a?"Päättyy seuraavana päivänä "+date(plus(d,1))+".":"Yön yli jatkuva lisätyö päättyy seuraavana päivänä.";
 }
 function openExtra(){
   if(saving||!confirmDiscard())return;
   $("workerExtraDate").value=date(today());$("workerExtraStart").value="";$("workerExtraEnd").value="";$("workerExtraNote").value="";msg("workerExtraError","");extraHint();$("workerExtraDialog").showModal();
 }
 function closeExtra(){
   if(saving)return;
   if($("workerExtraDialog").open)$("workerExtraDialog").close();
   for(const id of ["workerExtraDate","workerExtraStart","workerExtraEnd","workerExtraNote"])$(id).value="";
   msg("workerExtraError","");
 }
 async function submitExtra(e){
   e.preventDefault();if(saving)return;msg("workerExtraError","");
   const d=D.parseDate($("workerExtraDate").value),a=D.parseTime($("workerExtraStart").value),b=D.parseTime($("workerExtraEnd").value);
   if(!d||!a||!b||a===b){msg("workerExtraError","Anna päivämäärä (pp.kk.vvvv) ja kaksi eri kellonaikaa (hh:mm).");return;}
   const end=b<a?plus(d,1):d;
   saving=true;$("workerExtraSave").disabled=true;$("workerExtraClose").disabled=true;$("workerExtraCancel").disabled=true;const token=authVersion;
   try{
     await rpc("singbox_workforce_extra_submit",{p_start_local:d+"T"+a,p_end_local:end+"T"+b,p_note:$("workerExtraNote").value.trim()||null});
     if(token!==authVersion)return;
     // Ilmoitus on tallennettu – sulje lomake, ettei sitä lähetetä uudelleen.
     saving=false;closeExtra();workerTab="history";historyMonth="all";
     try{info=await rpc("singbox_workforce_employee_view");if(token!==authVersion)return;render();msg("workerNotice","Lisätyö ilmoitettu. Odottaa vahvistusta.");}
     catch(err){if(token===authVersion){showTab();msg("workerNotice","Lisätyö ilmoitettu. Päivitä näkymä nähdäksesi sen.");}}
   }catch(err){if(token===authVersion)msg("workerExtraError",err.message||"Ilmoitus epäonnistui.");}
   finally{if(token===authVersion){saving=false;for(const id of ["workerExtraSave","workerExtraClose","workerExtraCancel"])$(id).disabled=false;}}
 }
 async function withdrawExtra(x){
   if(saving||!window.confirm("Perutaanko odottava lisätyöilmoitus?"))return;
   saving=true;const token=authVersion;renderHistory();
   try{await rpc("singbox_workforce_extra_withdraw",{p_id:x.id});if(token!==authVersion)return;info=await rpc("singbox_workforce_employee_view");if(token!==authVersion)return;msg("workerNotice","Lisätyöilmoitus peruttu.");}
   catch(e){if(token===authVersion)msg("workerError",e.message||"Ilmoituksen peruminen epäonnistui.");}
   finally{if(token===authVersion){saving=false;render();}}
 }
 function renderPeriod(){
   rows=[];const a=$("workerShifts"),b=$("workerPreferences");a.replaceChildren();b.replaceChildren();const p=selected();
   if(!p){a.append(E("h2","","Omat työvuorot"),E("p","wf-muted","Työvuorojaksoja ei ole vielä luotu."));return;}
   const s=info.shifts.filter(x=>String(x.period_id)===current),adds=extra().filter(x=>x.status==="approved"&&local(x.starts_at).slice(0,10)>=p.starts_on&&local(x.starts_at).slice(0,10)<=p.ends_on);
   const sh=E("div","wf-section-head");sh.append(E("h2","","Omat työvuorot"));
   if(p.published_at)sh.append(E("span","wf-chip available","Julkaistu"));
   else sh.append(E("span","wf-chip prefer","Odottaa julkaisua"));a.append(sh);
   if(!p.published_at)a.append(E("p","wf-muted","Työvuorolista näkyy täällä, kun työnantaja on julkaissut sen."));
   else{
     a.append(E("p","wf-muted",s.length+" vuoroa · "+number(s.reduce((n,x)=>n+hours(x),0))+" h · päivitetty "+deadline(p.published_at)));
     if(!s.length&&!adds.length)a.append(E("p","wf-muted","Sinulle ei ole suunniteltu vuoroja tällä jaksolla."));
   }
   if(adds.length)a.append(E("p","wf-extra-text","Vahvistettu lisätyö: "+number(adds.reduce((n,x)=>n+hours(x),0))+" h · yhteensä "+number(s.concat(adds).reduce((n,x)=>n+hours(x),0))+" h"));
   for(const x of s.map(x=>({...x,isExtra:false})).concat(adds.map(x=>({...x,isExtra:true}))).sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at)))a.append(shiftRow(x,x.isExtra));
   const open=!p.published_at&&Date.parse(p.preference_deadline)>Date.now();
   const h=E("div","wf-section-head");h.append(E("h2","","Työvuorotoiveet"),E("span","wf-chip "+(open?"available":"off"),open?"Ilmoittautuminen auki":"Ilmoittautuminen päättynyt"));b.append(h,E("p","wf-muted","Määräaika: "+deadline(p.preference_deadline)));
   if(open)b.append(E("p","wf-muted","Valitse päivät ja mahdolliset kellonajat (24 h, esim. 18:30). Voit jättää muut päivät tyhjiksi. Työnantaja näkee toiveesi, mutta muut työntekijät eivät. Älä kirjoita arkaluonteisia henkilökohtaisia tietoja."));
   else b.append(E("p","wf-muted","Voit katsoa aiemmin ilmoittamasi toiveet."));
   const list=E("div","worker-pref-list");
   for(let d=p.starts_on,n=0;d<=p.ends_on&&n<42;d=plus(d,1),n++){
     const old=info.preferences.find(x=>String(x.period_id)===current&&x.pref_date===d);
     const holiday=D.finnishHoliday(d),row=E("div","worker-pref-row"+(holiday?" worker-holiday-row":"")),day=E("div","worker-pref-day"),fields=E("div","worker-pref-fields");
     day.append(E("strong","",weekday(d)),E("small","wf-muted",date(d)));if(holiday)day.append(E("small","wf-holiday-name",holiday));
     const select=E("select");select.setAttribute("aria-label","Toive "+date(d));select.append(new Option("Ei toivetta",""));for(const [v,t] of Object.entries(kind))select.append(new Option(t,v));select.value=old?.kind||"";
     const from=E("input"),until=E("input");for(const input of [from,until]){
       input.type="text";input.placeholder="hh:mm";input.inputMode="numeric";input.autocomplete="off";input.spellcheck=false;input.maxLength=5;
       input.addEventListener("blur",()=>{const parsed=D.parseTime(input.value);if(parsed)input.value=parsed;});
     }
     from.value=old?.from_time?.slice(0,5)||"";until.value=old?.until_time?.slice(0,5)||"";
     const note=E("input");note.type="text";note.placeholder="Lisätieto (valinnainen)";note.maxLength=500;note.value=old?.note||"";
     const makeLabel=(t,input)=>{const l=E("label","wf-field");l.append(E("span","",t),input);return l;};
     fields.append(makeLabel("Toive",select),makeLabel("Alkaen",from),makeLabel("Asti",until),makeLabel("Lisätieto",note));
     row.append(day,fields);list.append(row);
     const timeValue=input=>input.value.trim()?(D.parseTime(input.value)||input.value.trim()):null;
     const value=()=>({date:d,kind:select.value||null,from:select.value?timeValue(from):null,until:select.value?timeValue(until):null,note:select.value?note.value.trim()||null:null});
     const initial=value();const set=()=>{select.disabled=!open||saving;from.disabled=until.disabled=note.disabled=!open||saving||!select.value;row.classList.toggle("changed",JSON.stringify(value())!==JSON.stringify(initial));};
     select.addEventListener("change",()=>{if(!select.value){from.value="";until.value="";note.value="";}set();});
     for(const i of [from,until,note])i.addEventListener("input",set);
     rows.push({value,initial,set});set();
   }
   b.append(list);
   if(open){const footer=E("div","worker-savebar"),save=E("button","primary","Tallenna kaikki toiveet");save.type="button";save.id="saveWorkerPrefs";save.addEventListener("click",()=>savePreferences(p,save));footer.append(E("span","wf-muted","Muutokset tallentuvat vasta painamalla Tallenna."),save);b.append(footer);}
 }
 async function savePreferences(p,button){
   if(saving)return;const changed=rows.filter(r=>JSON.stringify(r.value())!==JSON.stringify(r.initial)).map(r=>r.value());
   if(!changed.length){msg("workerNotice","Ei uusia muutoksia tallennettavaksi.");return;}
   msg("workerError","");msg("workerNotice","");
   for(const item of changed){
     if((item.from&&!D.parseTime(item.from))||(item.until&&!D.parseTime(item.until))||Boolean(item.from)!==Boolean(item.until)){
       msg("workerError",date(item.date)+": anna molemmat kellonajat 24 tunnin muodossa (esim. 14:00 ja 23:00) tai jätä molemmat tyhjiksi.");return;
     }
   }
   saving=true;$("workerPeriod").disabled=true;rows.forEach(r=>r.set());button.disabled=true;button.textContent="Tallennetaan…";const token=authVersion;
   try{await rpc("singbox_workforce_preferences_save_batch",{p_period_id:p.id,p_items:changed});if(token!==authVersion)return;info=await rpc("singbox_workforce_employee_view");if(token!==authVersion)return;saving=false;render();msg("workerNotice","Työvuorotoiveet tallennettu.");}
   catch(e){if(token===authVersion)msg("workerError",e.message||"Tallennus epäonnistui.");}
   finally{if(token===authVersion){saving=false;$("workerPeriod").disabled=false;rows.forEach(r=>r.set());button.disabled=false;button.textContent="Tallenna kaikki toiveet";}}
 }
 async function refresh(){if(saving||!confirmDiscard())return;const token=authVersion;try{const next=await rpc("singbox_workforce_employee_view");if(token!==authVersion)return;info=next;render();msg("workerError","");msg("workerNotice","Tiedot päivitetty.");}catch(e){if(token===authVersion)msg("workerError",e.message);}}
 function closePassword(){if(passwordBusy)return;if($("workerPasswordDialog").open)$("workerPasswordDialog").close();$("workerNewPassword").value="";$("workerNewPassword2").value="";msg("workerPasswordError","");}
 $("signInTab").addEventListener("click",()=>setMode("login"));$("activateTab").addEventListener("click",()=>setMode("activate"));
 $("workerLoginForm").addEventListener("submit",login);
 $("workerPeriod").addEventListener("change",()=>{if(!confirmDiscard()){$("workerPeriod").value=current;return;}current=$("workerPeriod").value;msg("workerNotice","");msg("workerError","");renderPeriod();});
 $("workerRefresh").addEventListener("click",refresh);
 $("workerPlanTab").addEventListener("click",()=>chooseTab("plan"));
 $("workerHistoryTab").addEventListener("click",()=>chooseTab("history"));
 $("workerExtraOpen").addEventListener("click",openExtra);
 $("workerExtraClose").addEventListener("click",closeExtra);$("workerExtraCancel").addEventListener("click",closeExtra);
 $("workerExtraDialog").addEventListener("cancel",e=>{e.preventDefault();closeExtra();});
 $("workerExtraForm").addEventListener("submit",submitExtra);
 for(const id of ["workerExtraDate","workerExtraStart","workerExtraEnd"]){
   $(id).addEventListener("input",extraHint);$(id).addEventListener("blur",()=>{const v=id==="workerExtraDate"?D.parseDate($(id).value):D.parseTime($(id).value);if(v)$(id).value=id==="workerExtraDate"?date(v):v;extraHint();});
 }
 $("workerLogout").addEventListener("click",async()=>{if(saving||!confirmDiscard())return;try{await getClient().auth.signOut({scope:"local"});}finally{exit();}});
 $("workerPasswordChange").addEventListener("click",()=>{$("workerPasswordDialog").showModal();});
 $("workerPasswordClose").addEventListener("click",closePassword);$("workerPasswordCancel").addEventListener("click",closePassword);
 $("workerPasswordDialog").addEventListener("cancel",e=>{e.preventDefault();closePassword();});
 $("workerPasswordForm").addEventListener("submit",async e=>{e.preventDefault();const p=$("workerNewPassword").value;if(p!==$("workerNewPassword2").value){msg("workerPasswordError","Salasanat eivät täsmää.");return;}
   passwordBusy=true;$("workerPasswordSave").disabled=true;
   try{const {error}=await getClient().auth.updateUser({password:p});if(error)throw error;passwordBusy=false;closePassword();msg("workerNotice","Salasana vaihdettu.");}
   catch(err){msg("workerPasswordError",err.message);}
   finally{passwordBusy=false;$("workerPasswordSave").disabled=false;}
 });
 window.addEventListener("beforeunload",e=>{if(session&&hasDirty()){e.preventDefault();e.returnValue="";}});
 setMode("login");
})();
