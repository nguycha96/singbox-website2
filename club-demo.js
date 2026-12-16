(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const params=new URLSearchParams(location.search);
  const staffMode=params.get("view")==="staff", tabletMode=staffMode&&params.get("tablet")==="1";
  const deviceKey="singbox-staff-device-uuid", pinSessionKey="singbox-tablet-club-pin-v1";
  let pinSession=null,pinBusy=false;
  const prefix = "SINGBOX-DEMO:";
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const messages = {
    used: "Hylätty – tämä QR-koodi on jo käytetty.",
    expired: "Hylätty – QR-koodi on vanhentunut. Pyydä asiakkaalta uusi koodi.",
    invalid: "Hylätty – testikoodi on virheellinen tai kuuluu toiselle testitilille.",
    purchase_used: "Hylätty – tästä testiostoksesta on jo annettu leima.",
    purchase_required: "Valitse testivaraus.",
    booking_required: "Valitse varaus. Jos käytät vanhaa testisivua, päivitä se.",
    booking_unpaid: "Leimoja ei voi myöntää maksamattomasta tai perutusta varauksesta.",
    booking_short: "Varauksessa ei ole täyttä karaoketuntia.",
    booking_not_today: "Varaus ei enää kuulu tämän päivän varauksiin.",
    booking_test_only: "Varaus ei ole testivaraus. Oikeita leimoja ei vielä myönnetä.",
    device_required: "Avaa Club paritetun työntekijätabletin kautta.",
    device_revoked: "Tabletin paritus ei ole enää voimassa. Palaa tabletille ja parita laite.",
    session_required: "Valitse työntekijä ja syötä PIN uudelleen.",
    pin_invalid: "Nimi tai PIN-koodi on väärä.",
    pin_locked: "Liian monta väärää yritystä. Kokeile uudelleen viiden minuutin kuluttua."
  };
  let supa, session = null, activeCode = null, inspectedToken = null, deadline = 0, staffDeadline = 0;
  let polling = null, ticker = null, camera = null, cameraBusy = false, scanBusy = false, grantBusy = false, pollBusy = false, issueBusy = false;
  let stamps = 0, revision = 0, bookings=[], inspectedBooking=null, inspectedQuantity=0;
  let bookingMode=tabletMode?"day":"sample", bookingDay="", bookingAdmin=false, loadingBookings=false;
  let cameraEpoch=0, frameTimer=null, detector=null, frameCanvas=null, frameCtx=null, readStarted=0, lastScanHint="";
  const tell = (id, message, kind = "info") => {
    const el = $(id); el.textContent = message || ""; el.className = "message " + kind; el.hidden = !message;
  };
  const errorText = err => {
    if (err?.code === "42501") return staffMode?"Clubin leimaamisoikeus puuttuu. Pyydä ylläpitäjää tarkistamaan oikeutesi.":"Testi on käytettävissä vain hallintapaneelin ylläpitäjätunnuksella.";
    if (err?.message?.includes("Invalid login credentials")) return "Sähköposti tai salasana on väärä.";
    return "Toiminto ei onnistunut. Tarkista verkkoyhteys ja kirjaudu tarvittaessa uudelleen.";
  };
  async function pinRPC(action,extra={}){
    const device=localStorage.getItem(deviceKey);
    if(!device)return {ok:false,reason:"device_revoked"};
    const {data,error}=await supa.rpc("singbox_tablet_pin_action",{
      p_action:action,p_device_uuid:device,p_employee_id:null,p_pin:null,p_session:pinSession,p_booking_id:null,p_qr_token:null,...extra
    });
    if(error)throw error;
    if(!data||typeof data.ok!=="boolean")throw new Error("Missing PIN response");
    return data;
  }
  function storePin(value){
    pinSession=value;
    try{if(value)sessionStorage.setItem(pinSessionKey,value);else sessionStorage.removeItem(pinSessionKey);}catch{}
  }
  async function loadPinEmployees(){
    const gen=revision;
    const select=$("pinEmployee");select.disabled=true;$("pinCode").disabled=true;$("pinSubmit").disabled=true;$("pinReload").disabled=true;
    try{
      const data=await pinRPC("staff_list");if(gen!==revision)return;
      if(!data.ok){tell("globalMessage",messages[data.reason]||"Työntekijälistaa ei saatu.","error");return;}
      const old=select.value;
      select.replaceChildren();const prompt=document.createElement("option");prompt.value="";prompt.textContent="Valitse työntekijä";select.append(prompt);
      const employees=Array.isArray(data.employees)?data.employees:[];
      for(const emp of employees){const o=document.createElement("option");o.value=String(emp.id);o.textContent=emp.name;select.append(o);}
      if(employees.some(e=>String(e.id)===old))select.value=old;
      else select.value=employees.length===1?String(employees[0].id):"";
      select.disabled=!employees.length;$("pinCode").disabled=!employees.length;$("pinSubmit").disabled=!employees.length;
      $("pinNote").textContent=employees.length?"Syötä oma kuusinumeroinen PIN-koodisi.":"Ei PIN-koodillisia työntekijöitä. Pyydä ylläpitäjää antamaan leimaamisoikeus ja luomaan PIN.";
    }catch(error){if(gen===revision)tell("globalMessage",errorText(error),"error");}
    finally{if(gen===revision)$("pinReload").disabled=false;}
  }
  async function showPinLogin(message="",kind="info"){
    const gen=++revision;storePin(null);session=null;bookings=[];
    if(ticker){clearInterval(ticker);ticker=null;}
    resetInspection();await stopCamera();if(gen!==revision)return;
    $("staff").hidden=true;$("pinIdentity").hidden=true;$("pinName").textContent="";$("login").hidden=true;$("customer").hidden=true;
    $("pinLogin").hidden=false;$("logout").hidden=true;$("pinCode").value="";
    tell("globalMessage",message,kind);await loadPinEmployees();
  }
  async function openPinSession(name){
    const gen=++revision;session={tablet:true};bookings=[];bookingMode="day";bookingAdmin=false;bookingDay="";resetInspection();
    $("pinLogin").hidden=true;$("login").hidden=true;$("customer").hidden=true;$("staff").hidden=false;
    $("pinName").textContent=name;$("pinIdentity").hidden=false;$("logout").hidden=false;$("logout").textContent="Vaihda työntekijää";
    $("bookingSelect").replaceChildren();tell("globalMessage","");tell("staffMessage","");
    if(ticker)clearInterval(ticker);ticker=setInterval(tick,250);
    await loadBookings();if(gen!==revision)return;
  }
  async function pinLoginSubmit(event){
    event.preventDefault();if(pinBusy)return;
    const employee=$("pinEmployee").value,pin=$("pinCode").value;
    if(!employee||!/^[0-9]{6}$/.test(pin)){tell("globalMessage","Valitse nimesi ja syötä kuusi numeroa.","error");return;}
    pinBusy=true;$("pinSubmit").disabled=true;$("pinEmployee").disabled=true;$("pinReload").disabled=true;
    try{const data=await pinRPC("login",{p_employee_id:Number(employee),p_pin:pin,p_session:null});
      $("pinCode").value="";
      if(!data.ok){tell("globalMessage",messages[data.reason]||"Kirjautuminen epäonnistui.","error");return;}
      if(!/^[a-f0-9]{64}$/.test(data.session))throw new Error("Invalid session");
      storePin(data.session);await openPinSession(data.name);
    }catch(error){tell("globalMessage",errorText(error),"error");}
    finally{pinBusy=false;$("pinSubmit").disabled=false;$("pinEmployee").disabled=false;$("pinReload").disabled=false;}
  }
  async function restorePinSession(){
    try{pinSession=sessionStorage.getItem(pinSessionKey);}catch{}
    if(pinSession){
      try{const data=await pinRPC("session");if(data.ok){await openPinSession(data.name);return;}}
      catch(error){tell("globalMessage",errorText(error),"error");}
    }
    await showPinLogin();
  }
  async function rpc(action, token = null, purchase = null) {
    if(tabletMode){
      const data=await pinRPC(action,{p_booking_id:purchase,p_qr_token:token});
      if(!data.ok&&["session_required","device_revoked"].includes(data.reason)){await showPinLogin(messages[data.reason],"error");}
      return data;
    }
    const device=staffMode?localStorage.getItem(deviceKey):null;
    if(tabletMode&&!device)return {ok:false,reason:"device_required"};
    const { data, error } = staffMode
      ? await supa.rpc("singbox_club_demo_staff_booking",{p_action:action,p_token:token,p_booking_id:purchase,p_device_uuid:device})
      : await supa.rpc("singbox_club_demo_action",{p_action:action,p_token:token,p_purchase_ref:purchase});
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
    if(inspectedToken&&!grantBusy){
      const seconds=remaining(staffDeadline);$("staffSeconds").textContent=seconds+" s jäljellä";
      if(!seconds){
        resetInspection();scanTell(messages.expired,"error");tell("staffMessage",messages.expired,"error");
      }
    }
  }
  async function refreshPass() {
    if(!session || staffMode || pollBusy || document.hidden)return;
    const generation=revision;
    pollBusy=true;
    try{
      const data=await rpc("status"); if(generation!==revision)return;
      const previous=stamps;drawPass(data.stamps);
      if(stamps>previous)clearQR((stamps-previous)+" "+((stamps-previous)===1?"testileima tallennettu!":"testileimaa tallennettu!"),"success");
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
  const quantityText=n=>Number(n)===1?"1 testileima":Number(n)+" testileimaa";
  const sourceOf=b=>b.source||"sample";
  const eligible=b=>!!b&&b.can_grant_test!==false&&!b.refunded&&b.payment_status==="paid"&&b.status==="confirmed"&&!b.used&&Number(b.quantity)>0;
  const visibleBookings=()=>bookings.filter(b=>sourceOf(b)===bookingMode);
  const selectedBooking=()=>visibleBookings().find(b=>b.id===$("bookingSelect").value);
  function bookingStatus(b){
    if(b.refunded)return b.used?"Hyvitetty · leimattu":"Hyvitetty";
    if(b.status==="cancelled")return "Peruttu";
    if(b.status!=="confirmed")return "Vahvistamatta";
    if(b.used)return "Leimattu";
    if(b.payment_status!=="paid")return "Maksamatta";
    if(b.can_grant_test===false)return "Maksettu · ei testileimoja";
    if(Number(b.quantity)<1)return "Ei täyttä tuntia";
    return "Maksettu";
  }
  function paintBookingCards(){
    const list=$("bookingList");list.replaceChildren();
    const rows=visibleBookings(),selected=$("bookingSelect").value;
    if(!rows.length){
      const empty=document.createElement("p");empty.className="booking-empty";
      empty.textContent=bookingMode==="day"?"Ei varauksia tälle päivälle.":"Ei tämän päivän testiesimerkkejä.";
      list.append(empty);
    }
    for(const b of rows){
      const btn=document.createElement("button");btn.type="button";btn.className="booking-card";
      btn.disabled=!eligible(b)||grantBusy||loadingBookings;
      btn.setAttribute("aria-pressed",String(b.id===selected));
      const main=document.createElement("span");main.className="booking-main";
      const label=document.createElement("strong");
      label.textContent=(sourceOf(b)==="day"&&b.starts_at?.slice(0,10)<bookingDay?"Eilen · ":"")+b.label;
      const duration=document.createElement("small");
      duration.textContent=b.can_grant_test===false?Number(b.quantity)+" leimaa (arvio) · Tosivaraus":quantityText(b.quantity)+(sourceOf(b)==="day"?" · Varausjärjestelmän testi":" · Kuvitteellinen varaus");
      main.append(label);main.append(duration);
      const state=document.createElement("span");state.className="booking-status";state.textContent=bookingStatus(b);
      btn.append(main);btn.append(state);
      btn.addEventListener("click",async()=>{if(grantBusy||loadingBookings||!eligible(b))return;$("bookingSelect").value=b.id;await bookingChanged();});
      list.append(btn);
    }
  }
  function updateBookingControls(){
    const b=selectedBooking(),ready=eligible(b)&&!loadingBookings;
    $("cameraStart").disabled=!ready||cameraBusy||grantBusy;
    $("checkCode").disabled=!ready||scanBusy||grantBusy;
    let message=ready?quantityText(b.quantity)+" varauksen "+(Number(b.minutes)/60).toLocaleString("fi-FI")+" tunnista.":"Valitse maksettu, vielä leimaamaton testivaraus.";
    if(!ready&&!visibleBookings().some(eligible))message=bookingMode==="day"?"Ei leimattavia päivän testivarauksia. Testaamiseen voit käyttää Testiesimerkit-välilehteä.":bookingAdmin?"Ei vapaita testiesimerkkejä. Valitse Luo testivarauksia.":"Ei vapaita testiesimerkkejä. Pyydä ylläpitäjää luomaan lisää.";
    tell("bookingSummary",message,"info");
    return ready;
  }
  function renderBookingList(preserve=true){
    const select=$("bookingSelect"),old=preserve?select.value:"";
    select.replaceChildren();
    const placeholder=document.createElement("option");placeholder.value="";placeholder.textContent="Valitse varaus";select.append(placeholder);
    for(const b of visibleBookings()){
      const option=document.createElement("option");option.value=b.id;option.textContent=b.label+" · "+bookingStatus(b);option.disabled=!eligible(b);select.append(option);
    }
    select.value=eligible(visibleBookings().find(b=>b.id===old))?old:"";select.disabled=grantBusy||loadingBookings;
    $("dayMode").setAttribute("aria-pressed",String(bookingMode==="day"));$("sampleMode").setAttribute("aria-pressed",String(bookingMode==="sample"));
    $("dayMode").disabled=grantBusy||loadingBookings;$("sampleMode").disabled=grantBusy||loadingBookings;
    $("bookingDate").textContent=bookingDay&&/^\d{4}-\d{2}-\d{2}$/.test(bookingDay)?bookingDay.split("-").reverse().join("."):"";
    $("bookingModeHint").textContent=bookingMode==="day"?"Varausjärjestelmän päivän varaukset ja keskiyön yli jatkuvat varaukset. Vain maksettu testivaraus voi kerryttää testileimoja.":"Kuvitteelliset tämän päivän varaukset. Ei oikeita myyntejä tai etuja.";
    $("newSamples").hidden=!bookingAdmin||bookingMode!=="sample";
    paintBookingCards();updateBookingControls();
  }
  async function bookingChanged(){
    resetInspection();await stopCamera();$("scanInput").value="";paintBookingCards();updateBookingControls();
    scanTell("Näytä asiakkaan tuore QR-koodi.");tell("staffMessage","");
  }
  async function chooseBookingMode(mode){
    if(grantBusy||loadingBookings||bookingMode===mode)return;
    bookingMode=mode;resetInspection();await stopCamera();$("scanInput").value="";renderBookingList(false);
    tell("staffMessage","");scanTell("Valitse varaus ennen QR-koodin lukemista.");
  }
  async function loadBookings(action="list"){
    if(loadingBookings)return false;
    const generation=revision;loadingBookings=true;
    $("refreshBookings").disabled=true;$("newSamples").disabled=true;$("dayMode").disabled=true;$("sampleMode").disabled=true;
    paintBookingCards();updateBookingControls();
    try{
      const data=await rpc(action);
      if(generation!==revision)return false;
      if(!data.ok)throw Object.assign(new Error(messages[data.reason]||"Varauksia ei saatu haettua."),{userMessage:messages[data.reason]});
      bookings=Array.isArray(data.bookings)?data.bookings:[];
      bookingDay=String(data.day||"");bookingAdmin=!!data.admin;
      if(action==="samples")bookingMode="sample";
      loadingBookings=false;renderBookingList(action!=="samples");return true;
    }catch(error){if(generation===revision){bookings=[];loadingBookings=false;renderBookingList(false);tell("bookingSummary",error.userMessage||errorText(error),"error");}return false;}
    finally{loadingBookings=false;$("refreshBookings").disabled=false;$("newSamples").disabled=false;$("dayMode").disabled=grantBusy;$("sampleMode").disabled=grantBusy;}
  }
  function scanTell(message,kind="info"){
    lastScanHint=message;tell("scanStatus",message,kind);
  }
  async function stopCamera(announce=false){
    cameraEpoch++;
    if(frameTimer!==null){clearTimeout(frameTimer);frameTimer=null;}
    cameraBusy=false;
    const stream=camera;camera=null;detector=null;
    if(stream)for(const track of stream.getTracks())track.stop();
    const video=$("scannerVideo");
    try{video.pause();video.srcObject=null;}catch{}
    $("reader").hidden=true;$("cameraStart").hidden=false;$("cameraStart").disabled=staffMode&&!eligible(selectedBooking());$("cameraStop").hidden=true;
    if(announce)scanTell("Kamera suljettu. Avaa se uudelleen tai liitä testikoodi käsin.");
  }
  function resetInspection(){
    inspectedToken=null;inspectedBooking=null;inspectedQuantity=0;staffDeadline=0;$("grant").disabled=true;$("grant").textContent="Lisää testileimat →";$("confirmPanel").hidden=true;$("confirmPanel").classList.remove("ready");
  }
  async function inspect(raw,source="manual"){
    if(scanBusy || grantBusy)return;
    const token=parseToken(raw), b=selectedBooking();
    resetInspection();
    if(!eligible(b)){scanTell("Valitse ensin maksettu testivaraus.","error");return;}
    if(!token){scanTell("Tämä ei ole kelvollinen SiNG BOXin testikoodi.","error");tell("staffMessage","Tämä ei ole kelvollinen SiNG BOXin testikoodi.","error");return;}
    scanBusy=true;$("checkCode").disabled=true;
    const generation=revision;
    scanTell(source==="camera"?"QR-koodi luettu! Tarkistetaan koodia…":"Tarkistetaan testikoodia…");
    tell("staffMessage","Tarkistetaan koodia…");
    try{
      const data=await rpc("inspect",token,b.id);
      if(generation!==revision||selectedBooking()?.id!==b.id)return;
      if(!data.ok){
        const message=messages[data.reason]||"Koodi hylättiin.";
        scanTell(message,"error");tell("staffMessage",message,"error");return;
      }
      inspectedToken=token;inspectedBooking=b.id;inspectedQuantity=Number(data.quantity);if(!Number.isInteger(inspectedQuantity)||inspectedQuantity<1||data.booking_id!==b.id){resetInspection();throw new Error("Invalid booking response");}staffDeadline=performance.now()+Math.max(0,Date.parse(data.expires_at)-Date.parse(data.server_now)-1000);
      $("grant").disabled=false;$("confirmPanel").hidden=false;$("confirmPanel").classList.add("ready");
      const message="QR-koodi tunnistettu. Vahvista "+quantityText(inspectedQuantity)+".";
      $("confirmText").textContent=b.label+" · "+quantityText(inspectedQuantity)+". Leimoja ei ole vielä myönnetty.";
      $("grant").textContent="Lisää "+quantityText(inspectedQuantity)+" →";
      scanTell(message,"success");
      tell("staffMessage","Asiakkaalla on nyt "+data.stamps+" testileimaa. Uutta leimaa ei ole vielä lisätty.","info");tick();
      if(source==="camera"&&inspectedToken)$("grant").scrollIntoView?.({behavior:"smooth",block:"nearest"});
    }catch(error){if(generation===revision){const message=errorText(error);scanTell(message,"error");tell("staffMessage",message,"error");}}
    finally{scanBusy=false;updateBookingControls();}
  }
  function cameraError(error){
    if(["NotAllowedError","PermissionDeniedError","SecurityError"].includes(error?.name))return "Kameran käyttö estettiin. Salli kamera selaimen sivustoasetuksista ja kokeile uudelleen.";
    if(error?.name==="NotFoundError")return "Laitteesta ei löytynyt kameraa. Kokeile puhelimella tai tabletilla.";
    if(error?.name==="NotReadableError")return "Kamera on toisen sovelluksen käytössä. Sulje muut kamerasovellukset ja kokeile uudelleen.";
    return "Kamera ei käynnistynyt. Kokeile selaimessa uudelleen tai liitä testikoodi käsin.";
  }
  async function readFrame(epoch){
    if(epoch!==cameraEpoch||!camera)return;
    const video=$("scannerVideo");
    let decoded=null;
    try{
      if(video.readyState>=2&&video.videoWidth&&video.videoHeight){
        if(detector){
          try{const hits=await detector.detect(video);decoded=hits?.find(x=>parseToken(x.rawValue))?.rawValue||hits?.[0]?.rawValue||null;}
          catch{detector=null;}
        }
        if(!detector&&typeof window.jsQR!=="function")throw new Error("Decoder unavailable");
        // Native decoding may not detect every QR. Use the independent JS decoder as a fallback.
        if(!decoded&&typeof window.jsQR==="function"){
          const scale=Math.min(1,1280/Math.max(video.videoWidth,video.videoHeight));
          const width=Math.max(1,Math.round(video.videoWidth*scale)),height=Math.max(1,Math.round(video.videoHeight*scale));
          if(!frameCanvas){frameCanvas=document.createElement("canvas");frameCtx=frameCanvas.getContext("2d",{willReadFrequently:true});}
          if(frameCanvas.width!==width)frameCanvas.width=width;if(frameCanvas.height!==height)frameCanvas.height=height;
          frameCtx.drawImage(video,0,0,width,height);
          const pixels=frameCtx.getImageData(0,0,width,height);
          decoded=window.jsQR(pixels.data,width,height,{inversionAttempts:"attemptBoth"})?.data||null;
        }
      }
      if(epoch!==cameraEpoch||!camera)return;
      if(decoded){
        if(parseToken(decoded)){
          $("scanInput").value=decoded;scanTell("QR-koodi luettu! Tarkistetaan koodia…");
          // Stop synchronously, then validate. Do not wait for a camera library shutdown promise.
          stopCamera();await inspect(decoded,"camera");return;
        }
        const msg="Tunnistettu QR ei ole SiNG BOXin testikoodi. Näytä asiakkaan leimapassin koodi.";
        if(lastScanHint!==msg)scanTell(msg,"error");
      }else if(performance.now()-readStarted>6500){
        const msg="Etsitään koodia… Pidä puhelin noin 15–30 cm kamerasta, lisää näytön kirkkautta ja kokeile hieman eri etäisyyttä.";
        if(lastScanHint!==msg)scanTell(msg);
      }
    }catch(error){
      if(epoch!==cameraEpoch)return;
      stopCamera();
      scanTell("QR-kuvan lukeminen epäonnistui. Käynnistä kamera uudelleen tai liitä testikoodi käsin.","error");return;
    }
    if(epoch===cameraEpoch&&camera)frameTimer=setTimeout(()=>readFrame(epoch),180);
  }
  async function startCamera(){
    if(cameraBusy||camera||scanBusy||grantBusy)return;
    if(!eligible(selectedBooking())){scanTell("Valitse ensin maksettu testivaraus.","error");return;}
    resetInspection();tell("staffMessage","");
    if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){
      scanTell("Kameran käyttö ei ole tässä selaimessa mahdollista. Avaa testisivu suoraan HTTPS-osoitteesta Chromessa tai Safarissa.","error");return;
    }
    if(typeof window.jsQR!=="function"&&typeof window.BarcodeDetector!=="function"){
      scanTell("QR-lukijan ohjelma ei latautunut. Päivitä sivu tai liitä testikoodi käsin.","error");return;
    }
    cameraBusy=true;const epoch=++cameraEpoch;
    $("cameraStart").disabled=true;$("cameraStop").hidden=false;
    scanTell("Pyydetään kameran käyttöoikeutta…");
    try{
      const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:1280},height:{ideal:720}},audio:false});
      if(epoch!==cameraEpoch){for(const track of stream.getTracks())track.stop();return;}
      camera=stream;
      if(typeof window.BarcodeDetector==="function"){
        try{
          const available=typeof window.BarcodeDetector.getSupportedFormats==="function"?await window.BarcodeDetector.getSupportedFormats():["qr_code"];
          if(epoch!==cameraEpoch)return;
          if(available.includes("qr_code"))detector=new window.BarcodeDetector({formats:["qr_code"]});
        }catch{detector=null;}
      }
      if(epoch!==cameraEpoch)return;
      if(!detector&&typeof window.jsQR!=="function")throw new Error("Decoder unavailable");
      const video=$("scannerVideo");$("reader").hidden=false;video.srcObject=stream;video.muted=true;
      await video.play();
      if(epoch!==cameraEpoch)return;
      cameraBusy=false;$("cameraStart").hidden=true;$("cameraStop").hidden=false;
      readStarted=performance.now();scanTell("Kamera on käynnissä. Näytä asiakkaan QR-koodi kameralle.");
      readFrame(epoch);
    }catch(error){
      if(epoch!==cameraEpoch)return;
      await stopCamera();scanTell(cameraError(error),"error");
    }finally{if(epoch===cameraEpoch){cameraBusy=false;updateBookingControls();}}
  }
  async function grant(){
    if(grantBusy)return;
    if(!inspectedToken||!inspectedBooking||selectedBooking()?.id!==inspectedBooking||!remaining(staffDeadline)){
      resetInspection();scanTell(messages.expired,"error");tell("staffMessage",messages.expired,"error");return;
    }
    const generation=revision, token=inspectedToken, booking=inspectedBooking;
    grantBusy=true;paintBookingCards();$("dayMode").disabled=true;$("sampleMode").disabled=true;$("bookingSelect").disabled=true;$("newSamples").disabled=true;$("refreshBookings").disabled=true;$("grant").disabled=true;$("grant").textContent="Tallennetaan leimaa…";
    scanTell("Tallennetaan testileimaa tietokantaan…");
    tell("staffMessage","");
    try{
      const data=await rpc("grant",token,booking);
      if(generation!==revision)return;
      if(!data.ok){
        const message=messages[data.reason]||"Leimaa ei voitu lisätä.";
        scanTell(message,"error");tell("staffMessage",message,"error");
        resetInspection();await loadBookings();
        return;
      }
      resetInspection();
      scanTell("✓ "+quantityText(data.quantity)+" tallennettu! Asiakkaalla nyt "+data.stamps+" testileimaa.","success");
      tell("staffMessage","Leimat päivittyvät asiakkaan passiin automaattisesti. Valitse seuraava testivaraus.","success");
      $("bookingSelect").value="";await loadBookings();
    }catch(error){
      if(generation===revision){
        resetInspection();
        const message=errorText(error)+" Tarkista koodi uudelleen ennen uutta yritystä.";
        scanTell(message,"error");tell("staffMessage",message,"error");
      }
    }
    finally{grantBusy=false;$("bookingSelect").disabled=false;$("newSamples").disabled=false;$("refreshBookings").disabled=false;$("dayMode").disabled=false;$("sampleMode").disabled=false;paintBookingCards();updateBookingControls();}
  }
  async function signedIn(s){
    const generation=++revision;session=s;
    if(polling)clearInterval(polling);
    if(ticker)clearInterval(ticker);
    await stopCamera();
    if(generation!==revision)return;
    clearQR("");resetInspection();bookings=[];$("bookingSelect").replaceChildren();
    $("login").hidden=true;$("customer").hidden=true;$("staff").hidden=true;$("logout").hidden=!session;
    tell("globalMessage","");
    if(!session){$("login").hidden=false;return;}
    try{
      if(staffMode){$("staff").hidden=false;tell("staffMessage","");if(!await loadBookings()){return;}if(generation!==revision)return;}
      else{const data=await rpc("status");if(generation!==revision)return;$("customer").hidden=false;drawPass(data.stamps);$("issue").textContent="Näytä oma leimakoodi";tell("customerMessage","");polling=setInterval(refreshPass,2000);}
      ticker=setInterval(tick,250);
    }catch(error){if(generation===revision){tell("globalMessage",errorText(error),"error");$("logout").hidden=false;}}
  }
  async function init(){
    $("demoRole").textContent=staffMode?"TYÖNTEKIJÄN QR-LUKIJAN TESTI":"ASIAKKAAN LEIMAPASSIN TESTI";
    $("demoBrand").href=tabletMode?"tablet_staff.html":staffMode?"club/?view=staff":"club/";
    $("returnTablet").hidden=!tabletMode;
    if(staffMode)$("loginHint").textContent=tabletMode?"Kirjaudu henkilökohtaisella työntekijätunnuksellasi. Ylläpitäjä voi testata ja luoda testivarauksia.":"Kirjaudu ylläpitäjätunnuksella. Työntekijät käyttävät paritettua tablettia.";
    if(!window.supabase?.createClient || !window.SINGBOX_REPORT_CONFIG){tell("globalMessage","Testin yhteys ei latautunut. Päivitä sivu.","error");return;}
    const config=window.SINGBOX_REPORT_CONFIG;
    // Dedicated local session; existing admin/staff site storage is untouched.
    supa=window.supabase.createClient(config.supabaseUrl,config.publishableKey,{auth:{storageKey:staffMode?"singbox-club-staff-v2":"singbox-club-customer-v2",persistSession:!tabletMode,autoRefreshToken:!tabletMode,detectSessionInUrl:false}});
    $("pinForm").addEventListener("submit",pinLoginSubmit);
    $("pinReload").addEventListener("click",loadPinEmployees);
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
      if(tabletMode){if(grantBusy)return;$("logout").disabled=true;try{await pinRPC("logout");}catch{}finally{await showPinLogin();$("logout").disabled=false;}return;}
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
    $("cameraStop").addEventListener("click",()=>stopCamera(true));
    $("checkCode").addEventListener("click",async()=>{if(camera||cameraBusy)await stopCamera();await inspect($("scanInput").value);});
    $("scanInput").addEventListener("input",resetInspection);
    $("bookingSelect").addEventListener("change",bookingChanged);
    $("dayMode").addEventListener("click",()=>chooseBookingMode("day"));
    $("sampleMode").addEventListener("click",()=>chooseBookingMode("sample"));
    $("newSamples").addEventListener("click",async()=>{resetInspection();await stopCamera();await loadBookings("samples");});
    $("refreshBookings").addEventListener("click",async()=>{resetInspection();await stopCamera();await loadBookings();});
    $("grant").addEventListener("click",grant);
    function refreshVisibleBookings(){
      if(staffMode&&session&&!$("staff").hidden&&!camera&&!cameraBusy&&!scanBusy&&!grantBusy&&!inspectedToken&&!loadingBookings)loadBookings();
    }
    document.addEventListener("visibilitychange",()=>{if(!document.hidden){tick();refreshPass();refreshVisibleBookings();}});
    window.addEventListener("pageshow",event=>{if(event.persisted){tick();refreshVisibleBookings();}});
    window.addEventListener("pagehide",()=>{stopCamera();});
    if(tabletMode){await restorePinSession();return;}
    const {data,error}=await supa.auth.getSession();
    if(error){tell("globalMessage",errorText(error),"error");$("login").hidden=false;return;}
    await signedIn(data.session);
  }
  init().catch(error=>tell("globalMessage",errorText(error),"error"));
})();



