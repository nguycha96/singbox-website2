(() => {
 "use strict";
 const $=id=>document.getElementById(id);
 const pages=["home","pass","campaigns","news","account","staff"];
 const staffEntry=new URLSearchParams(location.search).get("view")==="staff";
 let page=staffEntry?"staff":"home",supa=null,session=null,role=null,registrationOpen=false,installEvent=null,posts=[],adminPosts=[],employees=[],generation=0,adminLoading=false,pinAvailable=false;
 let pendingPass=false,testStamps=0,testLoaded=false,activeTestCode=null,testDeadline=0,testBusy=false,testPollBusy=false;
 const formatter=new Intl.DateTimeFormat("fi-FI",{timeZone:"Europe/Helsinki",day:"2-digit",month:"2-digit",year:"numeric"});
 const make=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;};
 function tell(text,kind="info"){const el=$("message");el.hidden=!text;el.textContent=text||"";el.className="feedback "+kind;}
 function explain(e){if(e?.code==="42501")return "Tähän toimintoon ei ole käyttöoikeutta tai jäsenrekisteröinti on suljettu.";if(e?.message?.includes("Invalid login credentials"))return "Tarkista sähköpostiosoite ja salasana.";if(e?.message?.includes("Email not confirmed"))return "Vahvista sähköpostiosoitteesi ensin.";return "Toiminto ei onnistunut. Tarkista tiedot ja verkkoyhteys.";}
 async function rpc(action,payload={}){const {data,error}=await supa.rpc("singbox_club_action",{p_action:action,p_payload:payload});if(error)throw error;return data;}
 async function pinAdmin(action,employee=null){const {data,error}=await supa.rpc("singbox_tablet_pin_admin",{p_action:action,p_employee_id:employee});if(error)throw error;if(!data?.ok)throw new Error("PIN request failed");return data;}
 function nav(name){
   if(!pages.includes(name)||(!staffEntry&&name==="staff")||(staffEntry&&!["staff","account"].includes(name)))return;
   if(name==="pass"&&(!session||!role)){pendingPass=true;name="account";tell("Kirjaudu sisään nähdäksesi oman leimapassisi.");}
   if(page==="pass"&&name!=="pass")clearTestCode();
   page=name;for(const p of pages)$(p).hidden=p!==page;
   for(const b of document.querySelectorAll(".bottom [data-nav]")){const selected=b.dataset.nav===page;b.classList.toggle("active",selected);if(selected)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");}
   window.scrollTo(0,0);
   if(page==="staff"&&staffEntry&&role?.admin)loadAdmin();
   if(page==="pass"&&isTestUser())refreshTestStamps();
 }
 function stamps(n){for(const id of ["homeStamps","passStamps"]){const el=$(id);el.replaceChildren();for(let i=0;i<8;i++){const stamp=make("span","stamp"+(i<n?" filled":""),i<n?"✓":i===7?"✦":"✧");stamp.setAttribute("aria-label",i<n?"Leima "+(i+1):"Tyhjä leima "+(i+1));el.append(stamp);}}}
 function isTestUser(){return !staffEntry&&!!session&&!!role?.admin&&!role?.member;}
 function paintPass(){
   const member=!staffEntry&&!!session&&!!role?.member,test=isTestUser();
   const n=member?Number(role.stamps)||0:test?testStamps:0;
   $("homeCount").textContent=member?n+" / 8 leimaa":test?n+" / 8 testileimaa":"Liity Clubiin ja kerää leimoja.";
   $("passCount").textContent=n+" / 8 "+(test?"testileimaa":"leimaa");stamps(n);
   $("passPanel").hidden=!(member||test);
   $("passGate").hidden=!session||!role||member||test;
   $("testActions").hidden=!test;
   $("passLabel").textContent=test?"SULJETTU TESTILEIMAPASSI":"OMA LEIMAPASSI";
   $("passNote").textContent=test?"Vain testileimoja, ei oikeita kanta-asiakasetuja.":"Leimatavoite on esimerkki. Oikeat leimat otetaan käyttöön erikseen.";
 }
 function updateAccount(){
   const member=!!role?.member;paintPass();
   $("registrationInfo").textContent=staffEntry?"Kirjaudu nykyisellä työntekijä- tai ylläpitäjätunnuksellasi.":registrationOpen?"Rekisteröidy sähköpostilla ja vahvista osoitteesi.":"Asiakasrekisteröityminen avataan myöhemmin. Jo olemassa olevilla tunnuksilla voi kirjautua.";
   $("registerBtn").hidden=staffEntry||!registrationOpen;$("guestPanel").hidden=!!session;$("accountPanel").hidden=!session;
   $("accountEmail").textContent=session?.user?.email||"";
   $("accountStatus").textContent=staffEntry?(role?.admin?"Ylläpitäjä":role?.employee?"Työntekijä":"Ei Clubin käyttöoikeutta"):(member?"Clubin jäsen":isTestUser()?"Testitunnus":"Ei vielä Club-jäsenyyttä");
   $("joinBtn").hidden=staffEntry||!session||!registrationOpen||member;
   $("staffGuest").hidden=!staffEntry||!!session;
   $("staffDenied").hidden=!staffEntry||!session||!!role?.can_issue||!!role?.admin;
   $("staffPanel").hidden=!staffEntry||!session||(!role?.can_issue&&!role?.admin);
   $("adminPanel").hidden=!staffEntry||!session||!role?.admin;
   $("demoStaff").hidden=!staffEntry||!role?.admin;
   if(!staffEntry||!role?.admin){$("adminPosts").replaceChildren();$("employees").replaceChildren();adminPosts=[];employees=[];if($("pinDialog").open)clearPinDialog();}
 }
 function dateLabel(date){return date?formatter.format(new Date(date)):"";}
 function postCard(post,preview=false){
   const el=make("article","post "+post.kind),kicker=make("div","kicker",preview?"ESIMERKKI · EI VOIMASSA":post.kind==="campaign"?"Kampanja":"Uutinen");
   el.append(kicker,make("h3",null,post.title),make("p",null,post.body));
   if(!preview&&post.published_at)el.append(make("p",null,"Julkaistu "+dateLabel(post.published_at)));
   return el;
 }
 const previews=[{kind:"campaign",title:"Tuplaleimaviikonloppu",body:"Esimerkki siitä, miten ajankohtainen kampanja näkyy Clubissa."},{kind:"news",title:"Uutta SiNG BOXissa",body:"Esimerkki: täällä kerromme tapahtumista, uudesta menusta ja muista kuulumisista."}];
 function renderPosts(){
   for(const [kind,ids] of [["campaign",["homeCampaigns","allCampaigns"]],["news",["homeNews","allNews"]]]){
     const filtered=posts.filter(p=>p.kind===kind);
     for(const id of ids){const el=$(id);el.replaceChildren();if(filtered.length){for(const p of filtered.slice(0,id.startsWith("home")?2:undefined))el.append(postCard(p));}else el.append(postCard(previews.find(p=>p.kind===kind),true));}
   }
 }
 async function loadPublic(){
   try{
    const [feed,settings]=await Promise.all([supa.from("singbox_club_posts").select("id,kind,title,body,published_at,starts_at,ends_at").order("published_at",{ascending:false}).limit(100),supa.from("singbox_club_settings").select("registration_open").eq("id",true).single()]);
    if(feed.error)throw feed.error;if(settings.error)throw settings.error;
    posts=feed.data||[];registrationOpen=!!settings.data.registration_open;renderPosts();updateAccount();
   }catch(e){tell("Julkaisuja ei saatu ladattua. Tarkista verkkoyhteys.","error");}
 }
 async function updateSession(s){
   const token=++generation;session=s;role=null;testStamps=0;testLoaded=false;clearTestCode();updateAccount();
   if(!s){if(page==="pass"){pendingPass=true;nav("account");}return;}
   try{
     const data=await rpc("status");if(token!==generation)return;
     role=data;registrationOpen=!!data.registration_open;updateAccount();
     if(!staffEntry&&pendingPass){pendingPass=false;nav("pass");}
     if(page==="staff"&&staffEntry&&role.admin)loadAdmin();
   }catch(e){if(token===generation)tell(explain(e),"error");}
 }
 async function auth(action){
   const btn=action==="login"?$("loginBtn"):$("registerBtn");
   if(!$("authForm").reportValidity())return;
   if(action==="register"&&(staffEntry||!registrationOpen)){tell("Rekisteröityminen on vielä suljettu.","error");return;}
   btn.disabled=true;
   try{
    const email=$("email").value.trim(),password=$("password").value;
    if(action==="register"&&password.length<8){tell("Valitse vähintään 8 merkin salasana.","error");return;}
    const result=action==="login"?await supa.auth.signInWithPassword({email,password}):await supa.auth.signUp({email,password,options:{emailRedirectTo:new URL("./",location.href).href}});
    if(result.error)throw result.error;
    $("password").value="";
    await updateSession(result.data.session);
    if(!result.data.session){tell("Tarkista sähköpostisi ja vahvista tunnus. Palaa sen jälkeen kirjautumaan Clubiin.");}
    else {tell("Kirjautuminen onnistui.","success");if(staffEntry&&role?.can_issue)nav("staff");}
   }catch(e){tell(explain(e),"error");}
   finally{btn.disabled=false;}
 }
 function dayToIso(s,after=false){
   s=s.trim();if(!s)return null;
   const m=/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s);
   if(!m)throw new Error("date");
   const day=Number(m[1]),month=Number(m[2]),year=Number(m[3]);
   if(year<2020||year>2100)throw new Error("date");
   const base=Date.UTC(year,month-1,day);
   const d=new Date(base);
   if(d.getUTCDate()!==day||d.getUTCMonth()!==month-1)throw new Error("date");
   const target=base+(after?86400000:0);
   const tz=new Intl.DateTimeFormat("en-US",{timeZone:"Europe/Helsinki",timeZoneName:"longOffset"});
   let utc=target;
   for(let i=0;i<3;i++){const p=tz.formatToParts(new Date(utc)).find(x=>x.type==="timeZoneName")?.value||"GMT";const off=/GMT([+-])(\d{2}):(\d{2})/.exec(p);const minutes=off?(Number(off[2])*60+Number(off[3]))*(off[1]==="-"?-1:1):0;utc=target-minutes*60000;}
   return new Date(utc).toISOString();
 }
 function clearPost(){for(const id of ["postId","postTitle","postBody","postStart","postEnd"])$(id).value="";$("postKind").value="campaign";}
 function editPost(p){$("postId").value=p.id;$("postKind").value=p.kind;$("postTitle").value=p.title;$("postBody").value=p.body;$("postStart").value=dateLabel(p.starts_at);$("postEnd").value=p.ends_at?dateLabel(new Date(Date.parse(p.ends_at)-1000)):"";$("postTitle").focus();tell(p.published_at?"Huom: julkaistun sisällön muokkaaminen palauttaa sen luonnokseksi.":"Muokkaa luonnosta.");}
 function actionButton(label,action,p,style="outline"){const b=make("button",style,label);b.type="button";b.addEventListener("click",async()=>{b.disabled=true;try{await rpc(action,{id:p.id});tell(action==="post_publish"?"Julkaisu tallennettu. Se näkyy asiakkaille voimassaoloaikanaan.":"Julkaisu poistettu näkyvistä.","success");await Promise.all([loadAdmin(),loadPublic()]);}catch(e){tell(explain(e),"error");}finally{b.disabled=false;}});return b;}
 function clearPinDialog(){const dlg=$("pinDialog");if(dlg.open)dlg.close();$("pinDisplay").textContent="";$("pinEmployeeName").textContent="";}
 async function issueEmployeePin(emp,button){
   if(emp.has_pin&&!window.confirm("Luodaanko uusi PIN-koodi? Vanha koodi ja tabletin istunto lakkaavat toimimasta."))return;
   button.disabled=true;const g=generation;
   try{const data=await pinAdmin("generate",emp.id);if(g!==generation||!role?.admin)return;if(!/^[0-9]{6}$/.test(data.pin))throw new Error("PIN missing");emp.has_pin=true;renderAdmin();$("pinEmployeeName").textContent=data.name;$("pinDisplay").textContent=data.pin;$("pinDialog").showModal();}
   catch(e){tell(explain(e),"error");}finally{button.disabled=false;}
 }
 async function revokeEmployeePin(emp,button){if(!window.confirm("Poistetaanko PIN-koodi ja kirjaudutaanko työntekijän tabletti ulos?"))return;button.disabled=true;try{await pinAdmin("revoke",emp.id);emp.has_pin=false;renderAdmin();tell("PIN poistettu ja sen istunnot katkaistu.","success");}catch(e){tell(explain(e),"error");}finally{button.disabled=false;}}
 function renderAdmin(){
   const box=$("adminPosts");box.replaceChildren();
   if(!adminPosts.length)box.append(make("p",null,"Ei vielä julkaisuja. Luo ensimmäinen luonnos yllä."));
   for(const p of adminPosts){
    const row=make("div","admin-item");let state=!p.published_at?"Luonnos":p.ends_at&&Date.parse(p.ends_at)<=Date.now()?"Päättynyt":p.starts_at&&Date.parse(p.starts_at)>Date.now()?"Ajastettu":"Julkaistu";
    row.append(make("h3",null,p.title),make("p",null,(p.kind==="campaign"?"Kampanja":"Uutinen")+" · "+state+(p.starts_at?" · "+dateLabel(p.starts_at):"")+(p.ends_at?" – "+dateLabel(new Date(Date.parse(p.ends_at)-1000)):"")));
    const actions=make("div","actions"),edit=make("button","outline","Muokkaa");edit.type="button";edit.addEventListener("click",()=>editPost(p));actions.append(edit);
    if(p.published_at)actions.append(actionButton("Poista näkyvistä","post_unpublish",p));else actions.append(actionButton("Julkaise","post_publish",p,"pink"));
    row.append(actions);box.append(row);
   }
   const employeeBox=$("employees");employeeBox.replaceChildren();
   const active=employees.filter(e=>e.active);
   if(!active.length)employeeBox.append(make("p",null,"Ei aktiivisia työntekijöitä."));
   for(const emp of active){
     const card=make("div","employee-card");
     const row=make("label","employee-row");const name=make("span",null,emp.name+" · leimaamisoikeus");const check=make("input");check.type="checkbox";check.checked=!!emp.can_issue;
     check.setAttribute("aria-label",emp.name+": leimaamisoikeus");
     check.addEventListener("change",async()=>{check.disabled=true;try{await rpc("staff_save",{employee_id:emp.id,can_issue:check.checked});emp.can_issue=check.checked;tell("Leimaamisoikeus tallennettu.","success");renderAdmin();}catch(e){check.checked=!!emp.can_issue;tell(explain(e),"error");}finally{check.disabled=false;}});
     row.append(name,check);card.append(row);
     const state=make("p","pin-state",!pinAvailable?"PIN-tietoja ei saatu haettua.":emp.has_pin?"PIN käytössä":"Ei PIN-koodia");
     const actions=make("div","pin-actions"),gen=make("button","outline",emp.has_pin?"Uusi PIN":"Luo PIN");gen.type="button";gen.disabled=!pinAvailable||!emp.can_issue;gen.addEventListener("click",()=>issueEmployeePin(emp,gen));actions.append(gen);
     if(emp.has_pin){const revoke=make("button","outline","Poista PIN");revoke.type="button";revoke.disabled=!pinAvailable;revoke.addEventListener("click",()=>revokeEmployeePin(emp,revoke));actions.append(revoke);}
     card.append(state,actions);employeeBox.append(card);
   }
 }
 async function loadAdmin(){
   if(!staffEntry||!role?.admin||adminLoading)return;
   adminLoading=true;const token=generation;
   try{const [p,e,pins]=await Promise.all([rpc("posts_list"),rpc("staff_list"),pinAdmin("list").catch(()=>null)]);if(token!==generation||!role?.admin)return;adminPosts=p.posts||[];pinAvailable=!!pins;const map=new Map((pins?.employees||[]).map(x=>[String(x.employee_id),x.has_pin]));employees=(e.employees||[]).map(emp=>({...emp,has_pin:map.get(String(emp.id))===true}));renderAdmin();}catch(e){if(token===generation)tell(explain(e),"error");}finally{adminLoading=false;}
 }
 async function savePost(e){
   e.preventDefault();const btn=$("savePost");btn.disabled=true;
   try{
     let start,end;try{start=dayToIso($("postStart").value);end=dayToIso($("postEnd").value,true);}catch{tell("Anna päivämäärät muodossa pp.kk.vvvv.","error");return;}
     if(start&&end&&Date.parse(end)<=Date.parse(start)){tell("Viimeinen päivä ei voi olla ennen alkamispäivää.","error");return;}
     await rpc("post_save",{id:$("postId").value||null,kind:$("postKind").value,title:$("postTitle").value.trim(),body:$("postBody").value.trim(),starts_at:start,ends_at:end});
     clearPost();tell("Luonnos tallennettu. Voit julkaista sen Julkaisut-listasta.","success");await Promise.all([loadAdmin(),loadPublic()]);
   }catch(e){tell(explain(e),"error");}finally{btn.disabled=false;}
 }
 async function testRPC(action){
   const {data,error}=await supa.rpc("singbox_club_demo_action",{p_action:action,p_token:null,p_purchase_ref:null});if(error)throw error;return data;
 }
 function qrTell(text,kind="info"){const el=$("qrMessage");el.hidden=!text;el.textContent=text||"";el.className="feedback "+kind;}
 function clearTestCode(text,kind){
   activeTestCode=null;testDeadline=0;$("qrPanel").hidden=true;$("testCodeText").textContent="";qrTell(text||"",kind);
 }
 function tickTest(){
   if(!activeTestCode)return;
   const left=Math.max(0,Math.ceil((testDeadline-performance.now())/1000));$("qrCountdown").textContent=left+" s";
   if(!left)clearTestCode("Koodi vanheni. Luo uusi testileimakoodi.");
 }
 async function refreshTestStamps(){
   if(!isTestUser()||page!=="pass"||testPollBusy||document.hidden)return;
   testPollBusy=true;const g=generation;
   try{const data=await testRPC("status");if(g!==generation||!isTestUser()||page!=="pass")return;
     const previous=testStamps;testStamps=Number(data.stamps)||0;paintPass();
     if(testLoaded&&testStamps>previous){const added=testStamps-previous;clearTestCode(added===1?"1 testileima tallennettu!":added+" testileimaa tallennettu!","success");}
     testLoaded=true;
   }catch(e){if(g===generation&&page==="pass")qrTell(explain(e),"error");}
   finally{testPollBusy=false;}
 }
 function drawTestQR(text){
   if(typeof window.qrcode!=="function")throw new Error("QR unavailable");
   const q=window.qrcode(0,"M");q.addData(text);q.make();
   const n=q.getModuleCount(),scale=7,margin=4,size=(n+margin*2)*scale,c=$("qrCanvas");c.width=size;c.height=size;
   const ctx=c.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,size,size);ctx.fillStyle="#000";
   for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(q.isDark(y,x))ctx.fillRect((x+margin)*scale,(y+margin)*scale,scale,scale);
 }
 async function issueTest(){
   if(!isTestUser()||page!=="pass"||testBusy)return;
   testBusy=true;$("issueTestCode").disabled=true;const g=generation;
   try{
     const data=await testRPC("issue");if(g!==generation||page!=="pass"||!isTestUser())return;
     if(!data.ok||!data.token)throw new Error("Invalid code");
     testStamps=Number(data.stamps)||0;testLoaded=true;paintPass();activeTestCode="SINGBOX-DEMO:"+data.token;
     testDeadline=performance.now()+Math.max(0,Date.parse(data.expires_at)-Date.parse(data.server_now)-1000);
     $("testCodeText").textContent=activeTestCode;qrTell("");
     try{drawTestQR(activeTestCode);$("qrCanvas").hidden=false;}catch{$("qrCanvas").hidden=true;qrTell("QR-kuva ei latautunut. Kopioi testikoodi käsin.");}
     $("qrPanel").hidden=false;tickTest();
   }catch(e){if(g===generation&&page==="pass")qrTell(explain(e),"error");}finally{testBusy=false;$("issueTestCode").disabled=false;}
 }
 async function init(){
   $("customerNav").hidden=staffEntry;
   $("staffAccount").hidden=!staffEntry;$("staffBack").hidden=!staffEntry;$("installInfo").hidden=staffEntry;
   if(staffEntry){document.body.classList.add("staff-mode");$("brandLink").href="?view=staff";$("brandSubtitle").textContent="CLUB YLLÄPITO";}
   document.querySelectorAll("[data-nav]").forEach(b=>b.addEventListener("click",()=>nav(b.dataset.nav)));
   nav(page);renderPosts();updateAccount();
   window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();if(!staffEntry){installEvent=event;$("install").hidden=false;}});
   $("install").addEventListener("click",async()=>{if(!installEvent)return;await installEvent.prompt();installEvent=null;$("install").hidden=true;});
   window.addEventListener("appinstalled",()=>{$("install").hidden=true;});
   // Cache only Club shell under its own path, never API or other SiNG BOX pages.
   if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js",{scope:"./"}).catch(()=>{});
   const cfg=window.SINGBOX_REPORT_CONFIG;
   if(!window.supabase?.createClient||!cfg){tell("Clubin yhteyttä ei saatu avattua. Päivitä sivu.","error");return;}
   supa=window.supabase.createClient(cfg.supabaseUrl,cfg.publishableKey,{auth:{storageKey:staffEntry?"singbox-club-staff-v2":"singbox-club-customer-v2",persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
   $("authForm").addEventListener("submit",e=>{e.preventDefault();auth("login");});
   $("registerBtn").addEventListener("click",()=>auth("register"));
   $("joinBtn").addEventListener("click",async()=>{try{await rpc("join");await updateSession(session);tell("Club-jäsenyys aktivoitu.","success");}catch(e){tell(explain(e),"error");}});
   $("pinDialogClose").addEventListener("click",clearPinDialog);
   $("pinDialog").addEventListener("close",()=>{$("pinDisplay").textContent="";$("pinEmployeeName").textContent="";});
   $("pinDialog").addEventListener("cancel",clearPinDialog);
   $("makeTestBookings").addEventListener("click",async()=>{const btn=$("makeTestBookings");btn.disabled=true;try{const {data,error}=await supa.rpc("singbox_club_demo_staff_booking",{p_action:"samples",p_booking_id:null,p_token:null,p_device_uuid:null});if(error)throw error;if(!data?.ok)throw new Error("Samples failed");tell("Testivaraukset luotu. Päivitä varaukset työntekijän tabletilla.","success");}catch(e){tell(explain(e),"error");}finally{btn.disabled=false;}});
   $("logoutBtn").addEventListener("click",async()=>{try{const {error}=await supa.auth.signOut({scope:"local"});if(error)throw error;pendingPass=false;await updateSession(null);tell("Kirjauduit ulos.");nav(staffEntry?"staff":"home");}catch(e){tell(explain(e),"error");}});
   $("issueTestCode").addEventListener("click",issueTest);
   $("copyTestCode").addEventListener("click",async()=>{if(!activeTestCode)return;try{await navigator.clipboard.writeText(activeTestCode);qrTell("Testikoodi kopioitu.","success");}catch{qrTell("Kopioi koodi QR-kuvan alta käsin.");}});
   setInterval(tickTest,250);setInterval(refreshTestStamps,2000);
   document.addEventListener("visibilitychange",()=>{if(!document.hidden){tickTest();refreshTestStamps();}});
   window.addEventListener("focus",()=>{tickTest();refreshTestStamps();});
   $("postForm").addEventListener("submit",savePost);$("clearPost").addEventListener("click",clearPost);
   await loadPublic();
   const {data,error}=await supa.auth.getSession();if(error){tell(explain(error),"error");return;}
   await updateSession(data.session);
 }
 init().catch(e=>tell(explain(e),"error"));
})();

