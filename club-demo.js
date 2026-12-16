(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const staffMode = new URLSearchParams(location.search).get("view") === "staff";
  const prefix = "SINGBOX-DEMO:";
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const messages = {
    used: "Hylätty – tämä QR-koodi on jo käytetty.",
    expired: "Hylätty – QR-koodi on vanhentunut. Pyydä asiakkaalta uusi koodi.",
    invalid: "Hylätty – testikoodi on virheellinen tai kuuluu toiselle testitilille.",
    purchase_used: "Hylätty – tästä testiostoksesta on jo annettu leima.",
    purchase_required: "Anna testiostoksen tunniste muodossa TEST-…."
  };
  let supa, session = null, activeCode = null, inspectedToken = null, deadline = 0, staffDeadline = 0;
  let polling = null, ticker = null, camera = null, cameraBusy = false, scanBusy = false, grantBusy = false, pollBusy = false, issueBusy = false;
  let stamps = 0, revision = 0;
  const tell = (id, message, kind = "info") => {
    const el = $(id); el.textContent = message || ""; el.className = "message " + kind; el.hidden = !message;
  };
  const errorText = err => {
    if (err?.code === "42501") return "Testi on käytettävissä vain hallintapaneelin ylläpitäjätunnuksella.";
    if (err?.message?.includes("Invalid login credentials")) return "Sähköposti tai salasana on väärä.";
    return "Toiminto ei onnistunut. Tarkista verkkoyhteys ja kirjaudu tarvittaessa uudelleen.";
  };
  async function rpc(action, token = null, purchase = null) {
    const { data, error } = await supa.rpc("singbox_club_demo_action", {p_action:action,p_token:token,p_purchase_ref:purchase});
    if (error) throw error;
    if (!data || typeof data.ok !== "boolean") throw new Error("Missing response");
    return data;
  }
  function drawPass(n) {
    stamps = Number(n) || 0;
    $("stampCount").textContent = String(stamps);
    $("stampGrid").replaceChildren();
    for(let i=0;i<8;i++){
      const el=document.createElement("span");
      el.className="stamp"+(i<stamps?" filled":"");
      el.textContent=i<stamps?"✓":i===7?"✦":"✧";
      el.setAttribute("aria-label",i<stamps?"Leima "+(i+1):"Tyhjä leima "+(i+1));
      $("stampGrid").append(el);
    }
  }
  function drawQR(text) {
    if (typeof window.qrcode !== "function") throw new Error("QR reader could not load");
    const qr = window.qrcode(0,"M"); qr.addData(text); qr.make();
    const count=qr.getModuleCount(), scale=7, margin=4;
    const canvas=$("qrCanvas"), size=(count+margin*2)*scale;
    canvas.width=size;canvas.height=size;
    const ctx=canvas.getContext("2d"); ctx.fillStyle="#fff";ctx.fillRect(0,0,size,size);
    ctx.fillStyle="#000";
    for(let y=0;y<count;y++) for(let x=0;x<count;x++) if(qr.isDark(y,x))ctx.fillRect((x+margin)*scale,(y+margin)*scale,scale,scale);
  }
  function clearQR(text,kind="info") {
    activeCode=null;deadline=0;$("qrPanel").hidden=true;$("manualCode").textContent="";
    $("issue").textContent="Näytä uusi leimakoodi";if(text)tell("customerMessage",text,kind);
  }
  function remaining(until){return Math.max(0, Math.ceil((until-performance.now())/1000));}
  function tick() {
    if(activeCode){
      const seconds=remaining(deadline);
      $("countdown").textContent=seconds+" s";
      if(!seconds) clearQR("Koodi vanheni. Luo uusi koodi.");
    }
    if(inspectedToken && !remaining(staffDeadline)){
      inspectedToken=null;$("grant").disabled=true;
      tell("staffMessage",messages.expired,"error");
    }
  }
  async function refreshPass() {
    if(!session || staffMode || pollBusy || document.hidden)return;
    const generation=revision;
    pollBusy=true;
    try{
      const data=await rpc("status"); if(generation!==revision)return;
      const previous=stamps;drawPass(data.stamps);
      if(stamps>previous)clearQR("Uusi testileima tallennettu!","success");
    }catch(error){if(generation===revision)tell("customerMessage",errorText(error),"error");}
    finally{pollBusy=false;}
  }
  async function issue() {
    if(issueBusy)return;
    $("issue").disabled=true;issueBusy=true;
    const generation=revision;
    try{
      tell("customerMessage","");
      const data=await rpc("issue"); if(generation!==revision)return;
      if(!data.ok || !uuidPattern.test(data.token))throw new Error("Invalid QR");
      drawPass(data.stamps);
      activeCode=prefix+data.token;
      deadline=performance.now()+Math.max(0,Date.parse(data.expires_at)-Date.parse(data.server_now)-1000);
      $("manualCode").textContent=activeCode;
      $("qrHint").textContent="Näytä koodi työntekijän tabletin kameralle. Koodi on kertakäyttöinen.";
      try{drawQR(activeCode);$("qrCanvas").hidden=false;}
      catch{ $("qrCanvas").hidden=true;$("qrHint").textContent="QR-kuvan lataus ei onnistunut. Voit kopioida testikoodin käsin."; }
      $("qrPanel").hidden=false;$("issue").textContent="Näytä leimakoodi";tick();
    }catch(error){if(generation===revision)tell("customerMessage",errorText(error),"error");}
    finally{issueBusy=false;$("issue").disabled=false;}
  }
  function parseToken(text){
    const value=String(text||"").trim();
    const token=value.startsWith(prefix)?value.slice(prefix.length):value;
    return uuidPattern.test(token)?token.toLowerCase():null;
  }
  function setNewPurchase(){
    $("purchaseRef").value="TEST-"+crypto.randomUUID().slice(0,8).toUpperCase();
  }
  async function stopCamera() {
    if(cameraBusy)return;
    const reader=camera;camera=null;
    if(reader){try{if(reader.isScanning)await reader.stop();reader.clear();}catch{}}
    $("reader").hidden=true;$("cameraStart").hidden=false;$("cameraStart").disabled=false;$("cameraStop").hidden=true;
  }
  async function inspect(raw) {
    if(scanBusy || grantBusy)return;
    const token=parseToken(raw);
    inspectedToken=null;$("grant").disabled=true;staffDeadline=0;
    if(!token){tell("staffMessage","Tämä ei ole kelvollinen SiNG BOXin testikoodi.","error");return;}
    scanBusy=true;$("checkCode").disabled=true;
    const generation=revision;
    try{
      const data=await rpc("inspect",token);
      if(generation!==revision)return;
      if(!data.ok){tell("staffMessage",messages[data.reason]||"Koodi hylättiin.","error");return;}
      inspectedToken=token;staffDeadline=performance.now()+Math.max(0,Date.parse(data.expires_at)-Date.parse(data.server_now)-1000);
      $("grant").disabled=false;
      tell("staffMessage","Koodi hyväksytty. Asiakkaalla on "+data.stamps+" testileimaa. Vahvista testiostos ennen koodin vanhenemista.","success");tick();
    }catch(error){if(generation===revision)tell("staffMessage",errorText(error),"error");}
    finally{scanBusy=false;$("checkCode").disabled=false;}
  }
  async function startCamera(){
    if(cameraBusy || camera)return;
    if(typeof window.Html5Qrcode!=="function"){
      tell("staffMessage","QR-lukija ei latautunut. Liitä testikoodi käsin.","error");return;
    }
    if(!navigator.mediaDevices?.getUserMedia){
      tell("staffMessage","Selain ei tue kameran käyttöä täällä. Liitä testikoodi käsin.","error");return;
    }
    cameraBusy=true;$("cameraStart").disabled=true;$("reader").hidden=false;
    const generation=revision;
    try{
      camera=new window.Html5Qrcode("reader",{formatsToSupport:[window.Html5QrcodeSupportedFormats.QR_CODE],verbose:false});
      await camera.start({facingMode:"environment"},{fps:10,qrbox:{width:220,height:220}},async decoded=>{
        if(cameraBusy || scanBusy || !camera)return;
        if(!parseToken(decoded))return;
        $("scanInput").value=decoded;await stopCamera();await inspect(decoded);
      },()=>{});
      $("cameraStart").hidden=true;$("cameraStop").hidden=false;
    }catch(error){
      tell("staffMessage","Kameraa ei saatu käyttöön. Salli kameran käyttö selaimessa tai liitä koodi käsin.","error");
      const old=camera;camera=null;if(old){try{if(old.isScanning)await old.stop();old.clear();}catch{}}
      $("reader").hidden=true;
    }finally{
      cameraBusy=false;$("cameraStart").disabled=false;
      if(generation!==revision)await stopCamera();
    }
  }
  async function grant(){
    if(grantBusy || !inspectedToken)return;
    const generation=revision, token=inspectedToken;
    grantBusy=true;$("grant").disabled=true;
    try{
      const data=await rpc("grant",token,$("purchaseRef").value.trim());
      if(generation!==revision)return;
      if(!data.ok){
        tell("staffMessage",messages[data.reason]||"Leimaa ei voitu lisätä.","error");
        if(["purchase_used","purchase_required"].includes(data.reason) && remaining(staffDeadline)) $("grant").disabled=false;
        else inspectedToken=null;
        return;
      }
      inspectedToken=null;
      tell("staffMessage","Testileima tallennettu! Asiakkaalla on nyt "+data.stamps+" testileimaa.","success");
    }catch(error){
      if(generation===revision){tell("staffMessage",errorText(error)+" Tarkista koodi uudelleen ennen uutta yritystä.","error");inspectedToken=null;}
    }
    finally{grantBusy=false;}
  }
  async function signedIn(s){
    const generation=++revision;session=s;
    if(polling)clearInterval(polling);
    if(ticker)clearInterval(ticker);
    await stopCamera();
    if(generation!==revision)return;
    clearQR("");inspectedToken=null;$("grant").disabled=true;
    $("login").hidden=true;$("customer").hidden=true;$("staff").hidden=true;$("logout").hidden=!session;
    tell("globalMessage","");
    if(!session){$("login").hidden=false;return;}
    try{
      const data=await rpc("status");
      if(generation!==revision)return;
      if(staffMode){$("staff").hidden=false;setNewPurchase();tell("staffMessage","");}
      else{$("customer").hidden=false;drawPass(data.stamps);$("issue").textContent="Näytä oma leimakoodi";tell("customerMessage","");polling=setInterval(refreshPass,2000);}
      ticker=setInterval(tick,250);
    }catch(error){if(generation===revision){tell("globalMessage",errorText(error),"error");$("logout").hidden=false;}}
  }
  async function init(){
    $("demoRole").textContent=staffMode?"TYÖNTEKIJÄN QR-LUKIJAN TESTI":"ASIAKKAAN LEIMAPASSIN TESTI";
    $("demoBrand").href=staffMode?"club/?view=staff":"club/";
    if(!window.supabase?.createClient || !window.SINGBOX_REPORT_CONFIG){tell("globalMessage","Testin yhteys ei latautunut. Päivitä sivu.","error");return;}
    const config=window.SINGBOX_REPORT_CONFIG;
    // Dedicated local session; existing admin/staff site storage is untouched.
    supa=window.supabase.createClient(config.supabaseUrl,config.publishableKey,{auth:{storageKey:staffMode?"singbox-club-staff-v2":"singbox-club-customer-v2",persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
    $("loginForm").addEventListener("submit",async e=>{
      e.preventDefault();$("loginSubmit").disabled=true;tell("globalMessage","");
      try{
        const {data,error}=await supa.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});
        if(error)throw error;
        $("password").value="";await signedIn(data.session);
      }catch(error){tell("globalMessage",errorText(error),"error");}
      finally{$("loginSubmit").disabled=false;}
    });
    $("logout").addEventListener("click",async()=>{
      try{const {error}=await supa.auth.signOut({scope:"local"});if(error)throw error;await signedIn(null);}
      catch(error){tell("globalMessage",errorText(error),"error");}
    });
    $("issue").addEventListener("click",issue);
    $("copyCode").addEventListener("click",async()=>{
      if(!activeCode)return;
      try{await navigator.clipboard.writeText(activeCode);tell("customerMessage","Testikoodi kopioitu.","success");}
      catch{tell("customerMessage","Kopioi testikoodi QR-kuvan alta käsin.");}
    });
    $("cameraStart").addEventListener("click",startCamera);
    $("cameraStop").addEventListener("click",stopCamera);
    $("checkCode").addEventListener("click",()=>inspect($("scanInput").value));
    $("scanInput").addEventListener("input",()=>{inspectedToken=null;$("grant").disabled=true;});
    $("newPurchase").addEventListener("click",setNewPurchase);
    $("grant").addEventListener("click",grant);
    document.addEventListener("visibilitychange",()=>{if(!document.hidden){tick();refreshPass();}});
    window.addEventListener("pagehide",()=>{stopCamera();});
    const {data,error}=await supa.auth.getSession();
    if(error){tell("globalMessage",errorText(error),"error");$("login").hidden=false;return;}
    await signedIn(data.session);
  }
  init().catch(error=>tell("globalMessage",errorText(error),"error"));
})();
