(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const labels = {
    categories: {snacks:"Suolaiset",sweets:"Makeat",combos:"Yhdistelmätuotteet",non_alcoholic:"Alkoholittomat",alcohol:"Alkoholijuomat",hot_drinks:"Kuumat juomat"},
    days: {mon_thu:"Ma–to",fri:"Perjantai",sat:"Lauantai",sun:"Sunnuntai"},
    weekdays: {0:"Sunnuntai",1:"Maanantai",2:"Tiistai",3:"Keskiviikko",4:"Torstai",5:"Perjantai",6:"Lauantai"},
    exceptions: {closed:"Suljettu",custom_hours:"Poikkeusaukiolo",private_event:"Yksityistilaisuus"}
  };
  const money = new Intl.NumberFormat("fi-FI",{style:"currency",currency:"EUR"});
  const decimal = new Intl.NumberFormat("fi-FI",{maximumFractionDigits:2});
  const time = v => v == null ? "–" : String(v).slice(0,5);
  const fmtMoney = v => v == null ? "–" : money.format(Number(v));
  const pct = v => v == null ? "–" : decimal.format(Number(v)) + " %";
  const date = v => v ? String(v).split("-").reverse().join(".") : "–";
  const clock = v => new Intl.DateTimeFormat("fi-FI",{timeZone:"Europe/Helsinki",hour:"2-digit",minute:"2-digit"}).format(new Date(v));
  const deviceType = v => v==="staff"?"Henkilökunta":v==="customer"?"Asiakas":"Tuntematon";
  const pendingCode = r => r.active && !!r.code_expires_at && Date.parse(r.code_expires_at)>Date.now();
  const canPair = r => r.active && (r.device_type==="staff" || (r.device_type==="customer"&&r.room_id!=null));
  const nowDate = () => new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Helsinki",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const status = (active, on="Aktiivinen", off="Pois käytöstä") => el("span","pill"+(active?"":" off"),active?on:off);
  function mainText(name, sub) {const n=el("div","main-text",name||"–"); if(sub)n.append(el("small","sub-text",sub));return n;}
  const options = obj => Object.entries(obj).map(([v,label])=>({v,label}));
  let data={}, current="home", client=null, session=null, loading=false, saving=false, authVersion=0, edit=null, noticeTimer=null, listFilter="";
  let pairingBusy=false, pairingTimer=null, pairingExpires=0, revoking=false;
  const nameOfRoom = id => data.rooms?.find(r=>String(r.id)===String(id))?.name || "Huone "+id;
  const nameOfOffer = id => data.offers?.find(r=>String(r.id)===String(id))?.title_fi || "Tarjous "+id;
  const matches = (id,list) => list.find(x=>String(x.id)===String(id));
  const field = (key,label,type="text",extra={}) => ({key,label,type,...extra});
  const textField = (key,label,extra={}) => field(key,label,"text",extra);
  const amount = (key,label,extra={}) => field(key,label,"number",{min:0,max:10000000,step:"0.01",...extra});
  const orderField = (key="sort_order") => field(key,"Näyttöjärjestys","number",{min:0,max:10000000,step:1,required:true,help:"Pienempi numero näkyy ensin."});
  const check = (key,label,extra={}) => field(key,label,"checkbox",extra);
  const select = (key,label,opts,extra={}) => field(key,label,"select",{opts,required:true,...extra});
  const memo = (key,label) => field(key,label,"textarea",{full:true});
  const timeField=(key,label,extra={})=>field(key,label,"time",extra);
  const hoursText=(r)=>r.opens_at && r.closes_at ? time(r.opens_at)+"–"+time(r.closes_at)+(r.closes_next_day?" (+1 pv)":"") : "–";
  const boolFilter=[{v:"active",label:"Aktiiviset"},{v:"inactive",label:"Pois käytöstä"}];
  const pages = {
    products:{
      title:"Tuotteet",desc:"Muokkaa menun tuotteita, myyntihintoja, ostohintoja ja saatavuutta.",icon:"▤",add:"Lisää tuote",single:"tuote",filter:()=>options(labels.categories),
      filterMatch:(r,v)=>r.category===v,defaults:()=>({name:"",name_fi:"",name_en:"",category:"",price:null,description_fi:null,description_en:null,available:false,sort_order:10,cost_price:null,vat_rate:null}),
      fields:r=>[
        textField("name_fi","Tuotteen nimi (suomi)",{required:true}),textField("name_en","Tuotteen nimi (englanti)",{required:true}),
        select("category","Tuoteryhmä",options(labels.categories).filter(o=>o.v!=="combos"||r.category==="combos"),{disabled:r.category==="combos"}),
        amount("price","Myyntihinta (€)",{required:true}),amount("vat_rate","Myynnin ALV (%)",{max:100,required:r.category!=="combos",disabled:r.category==="combos"}),
        amount("cost_price","Ostohinta ilman ALV:tä (€)",{help:"Nykyinen tietokantalogiikka laskee ostojen ALV:n myynnin ALV:n perusteella."}),
        memo("description_fi","Kuvaus (suomi)"),memo("description_en","Kuvaus (englanti)"),orderField(),check("available","Näkyy asiakkaan menussa")
      ],
      values:(v,r)=>({...v,name:!r.id || !r.name || r.name===r.name_fi ? v.name_fi : r.name}),
      hint:r=>r.category==="combos"?"Yhdistelmätuotteen tuoteryhmä ja ALV-jako määritellään erikseen. Voit muokata tuotetietoja ja hintaa.":"Uudet tuotteet ovat oletuksena piilossa. Valitse näkyvyys vasta, kun tiedot ovat valmiit.",
      columns:[["Tuote",r=>mainText(r.name_fi||r.name,r.name_en)],["Tuoteryhmä",r=>labels.categories[r.category]||r.category],["Myyntihinta",r=>fmtMoney(r.price),"money"],["Ostohinta (alv 0)",r=>fmtMoney(r.cost_price),"money"],["ALV",r=>pct(r.vat_rate)],["Tila",r=>status(r.available,"Näkyvissä","Piilossa")]],
      sort:(a,b)=>a.sort_order-b.sort_order||a.id-b.id
    },
    offers:{
      title:"Tarjoukset",desc:"Hallitse tarjousten nimiä, kuvauksia, aikavälejä ja näkyvyyttä.",icon:"◇",add:"Lisää tarjous",single:"tarjous",filter:()=>boolFilter,filterMatch:(r,v)=>r.active===(v==="active"),
      defaults:()=>({title_fi:"",title_en:"",description_fi:null,description_en:null,price:null,starts_at:null,ends_at:null,active:false,sort_order:10}),
      fields:()=>[textField("title_fi","Nimi (suomi)",{required:true}),textField("title_en","Nimi (englanti)",{required:true}),memo("description_fi","Kuvaus (suomi)"),memo("description_en","Kuvaus (englanti)"),amount("price","Tarjouksen hinta (€)",{help:"Voit jättää tyhjäksi, jos hinnat ovat tarjouksen tuotteilla."}),orderField(),timeField("starts_at","Voimassa alkaen"),timeField("ends_at","Voimassa asti"),check("active","Tarjous näkyy asiakkaalle")],
      columns:[["Tarjous",r=>mainText(r.title_fi,r.title_en)],["Hinta",r=>fmtMoney(r.price),"money"],["Kellonaika",r=>r.starts_at?time(r.starts_at)+"–"+time(r.ends_at):"Koko päivä"],["Tuotteita",r=>(data.offer_items||[]).filter(x=>x.offer_id===r.id).length],["Tila",r=>status(r.active)]],
      sort:(a,b)=>a.sort_order-b.sort_order||a.id-b.id
    },
    offer_items:{
      title:"Tarjousten tuotteet",desc:"Lisää yksittäisiä tuotteita tarjouksiin ja määritä tarjoushinnat.",icon:"↳",add:"Lisää tarjoustuote",single:"tarjoustuote",
      filter:()=>data.offers.map(r=>({v:String(r.id),label:r.title_fi})),filterMatch:(r,v)=>String(r.offer_id)===v,
      defaults:()=>({offer_id:listFilter||null,name_fi:"",name_en:"",price:null,active:false,sort_order:10}),
      fields:()=>[select("offer_id","Tarjous",data.offers.map(r=>({v:String(r.id),label:r.title_fi})),{numeric:true,full:true}),textField("name_fi","Nimi (suomi)",{required:true}),textField("name_en","Nimi (englanti)",{required:true}),amount("price","Tarjoushinta (€)",{required:true}),orderField(),check("active","Tuote näkyy tarjouksessa")],
      columns:[["Tuote",r=>mainText(r.name_fi,r.name_en)],["Tarjous",r=>nameOfOffer(r.offer_id)],["Tarjoushinta",r=>fmtMoney(r.price),"money"],["Tila",r=>status(r.active)]],
      sort:(a,b)=>a.offer_id-b.offer_id||a.sort_order-b.sort_order||a.id-b.id
    },
    rooms:{
      title:"Huoneet",desc:"Hallitse karaokehuoneiden tietoja, perushintoja ja näkyvyyttä.",icon:"▥",single:"huone",add:"Lisää huone",
      defaults:()=>({name:"",capacity:null,weekday_price:null,weekend_price:null,is_active:false,image_path:null,display_order:100}),
      fields:()=>[textField("name","Huoneen nimi",{required:true}),field("capacity","Henkilömäärä","number",{min:1,max:1000,step:1,required:true}),amount("weekday_price","Arkihinta (€/h)",{required:true}),amount("weekend_price","Viikonloppuhinta (€/h)",{required:true}),textField("image_path","Kuvan polku",{full:true,help:"Esim. images/seoul.png. Kuva on oltava verkkosivuston images-hakemistossa."}),orderField("display_order"),check("is_active","Huone käytössä")],
      hint:()=>"Kellonaikakohtaiset hinnat löytyvät Huoneiden hinnat -osiosta. Uusi huone on oletuksena pois käytöstä; hinnoittelu ja laitteet pitää määritellä ennen käyttöönottoa.",
      columns:[["Huone",r=>mainText(r.name)],["Henkilöitä",r=>r.capacity],["Arkihinta",r=>fmtMoney(r.weekday_price),"money"],["Viikonloppuhinta",r=>fmtMoney(r.weekend_price),"money"],["Tila",r=>status(r.is_active)]],
      sort:(a,b)=>a.display_order-b.display_order||a.id-b.id
    },
    pricing_rules:{
      title:"Huoneiden hinnat",desc:"Muokkaa huonekohtaista tuntihintaa viikonpäivän ja kellonajan mukaan.",icon:"€",add:"Lisää hinnoittelusääntö",single:"hinnoittelusääntö",deletable:true,
      filter:()=>data.rooms.map(r=>({v:String(r.id),label:r.name})),filterMatch:(r,v)=>String(r.room_id)===v,
      defaults:()=>({room_id:listFilter||null,day_group:"",start_time:null,end_time:null,price:null}),
      fields:()=>[select("room_id","Huone",data.rooms.map(r=>({v:String(r.id),label:r.name})),{numeric:true}),select("day_group","Viikonpäivät",options(labels.days)),timeField("start_time","Alkaa",{required:true}),timeField("end_time","Päättyy",{required:true}),amount("price","Tuntihinta (€)",{required:true})],
      hint:()=>"Yön yli jatkuva aika on mahdollinen (esim. 18.00–02.00). Samalle huoneelle ja päiväryhmälle ei voi tallentaa päällekkäisiä aikavälejä.",
      columns:[["Huone",r=>nameOfRoom(r.room_id)],["Viikonpäivät",r=>labels.days[r.day_group]||r.day_group],["Kello",r=>time(r.start_time)+"–"+time(r.end_time)],["Tuntihinta",r=>fmtMoney(r.price),"money"]],
      sort:(a,b)=>a.room_id-b.room_id||Object.keys(labels.days).indexOf(a.day_group)-Object.keys(labels.days).indexOf(b.day_group)||String(a.start_time).localeCompare(String(b.start_time))
    },
    opening_hours:{
      title:"Aukioloajat",desc:"Viikoittaiset aukioloajat ja keskiyön yli jatkuva aukiolo.",icon:"◷",single:"aukioloaika",add:null,
      fields:()=>[select("weekday","Viikonpäivä",options(labels.weekdays),{numeric:true,disabled:true,full:true}),check("closed","Suljettu koko päivän",{full:true}),timeField("opens_at","Avataan"),timeField("closes_at","Suljetaan"),check("closes_next_day","Suljetaan seuraavan vuorokauden puolella",{full:true})],
      values:v=>v.closed?{...v,opens_at:null,closes_at:null,closes_next_day:false}:v,
      columns:[["Viikonpäivä",r=>mainText(labels.weekdays[r.weekday])],["Avataan",r=>time(r.opens_at)],["Suljetaan",r=>time(r.closes_at)+(r.closes_next_day?" (+1 pv)":"")],["Tila",r=>status(!r.closed,"Avoinna","Suljettu")]],
      sort:(a,b)=>(a.weekday+6)%7-(b.weekday+6)%7
    },
    opening_exceptions:{
      title:"Poikkeusaukiolot",desc:"Lisää pyhäpäivät, poikkeavat aukioloajat ja yksityistilaisuudet.",icon:"▦",add:"Lisää poikkeus",single:"poikkeus",deletable:true,
      filter:()=>options(labels.exceptions),filterMatch:(r,v)=>r.exception_type===v,
      defaults:()=>({exception_date:nowDate(),exception_type:"closed",opens_at:null,closes_at:null,closes_next_day:false,blocks_booking:true,message_fi:null,message_en:null,blocked_from:null,blocked_until:null}),
      fields:()=>[field("exception_date","Päivämäärä","date",{required:true}),select("exception_type","Poikkeuksen tyyppi",options(labels.exceptions)),timeField("opens_at","Avataan",{show:"custom_hours"}),timeField("closes_at","Suljetaan",{show:"custom_hours"}),check("closes_next_day","Suljetaan seuraavan vuorokauden puolella",{full:true,show:"custom_hours"}),timeField("blocked_from","Yksityistilaisuus alkaa",{show:"private_event"}),timeField("blocked_until","Yksityistilaisuus päättyy",{show:"private_event"}),check("blocks_booking","Estetään varaaminen",{full:true}),memo("message_fi","Viesti asiakkaalle (suomi)"),memo("message_en","Viesti asiakkaalle (englanti)")],
      values:v=>({...v,...(v.exception_type!=="custom_hours"?{opens_at:null,closes_at:null,closes_next_day:false}:{}),...(v.exception_type!=="private_event"?{blocked_from:null,blocked_until:null}:{})}),
      columns:[["Päivä",r=>mainText(date(r.exception_date))],["Tyyppi",r=>labels.exceptions[r.exception_type]||r.exception_type],["Aika",r=>r.exception_type==="custom_hours"?hoursText(r):r.exception_type==="private_event"?time(r.blocked_from)+"–"+time(r.blocked_until):"Koko päivä"],["Varaus",r=>status(!r.blocks_booking,"Sallittu","Estetty")],["Viesti",r=>r.message_fi||"–"]],
      sort:(a,b)=>String(b.exception_date).localeCompare(String(a.exception_date))
    },
    devices:{
      title:"Laitteet",desc:"Luo kertakäyttökoodi tai kirjaa tabletti etänä ulos. Uusi koodi mitätöi aiemmat käyttämättömät koodit; uloskirjaus vaatii uuden parituksen.",icon:"▣",single:"tabletti",add:null,
      filter:()=>[{v:"staff",label:"Henkilökunnan tabletit"},{v:"customer",label:"Asiakastabletit"}],filterMatch:(r,v)=>r.device_type===v,
      columns:[["Tabletti",r=>mainText(r.device_name,r.device_type==="customer"?(r.room_name||"Huonetta ei ole valittu"):"Henkilökunnan tabletti")],["Tyyppi",r=>deviceType(r.device_type)],["Huone",r=>r.room_name||"–"],["Paritus",r=>status(r.active,"Sallittu","Estetty")],["Parituskoodi",r=>pendingCode(r)?el("span","pill warn","Voimassa klo "+clock(r.code_expires_at)):el("span","pill off","Ei voimassa olevaa")]],
      sort:(a,b)=>(a.device_type==="staff"?0:1)-(b.device_type==="staff"?0:1)||String(a.device_name).localeCompare(String(b.device_name),"fi")
    }
  };
  function message(id,text){const n=$(id);n.textContent=text||"";n.hidden=!text;}
  function notify(text){clearTimeout(noticeTimer);message("notice",text);if(text)noticeTimer=setTimeout(()=>message("notice",""),5000);}
  function errText(e){return e?.message||"Tapahtui odottamaton virhe. Yritä uudelleen.";}
  function setLoading(flag){loading=flag;$("refreshButton").disabled=flag||revoking;$("refreshButton").textContent=flag?"Päivitetään…":"↻ Päivitä";$("addButton").disabled=flag;$("revokeAllButton").disabled=flag||revoking||pairingBusy;}
  async function rpc(name,args){const {data:result,error}=await client.rpc(name,args);if(error)throw error;return result;}
  async function refresh(initial=false){
    if(loading&&!initial)return false;
    const token=authVersion;setLoading(true);message("pageError","");
    try{
      const [catalog,devices]=await Promise.all([rpc("singbox_admin_catalog"),rpc("singbox_admin_devices")]);
      const result=catalog?{...catalog,devices}:null;
      if(token!==authVersion)return false;
      if(!result||!Object.keys(pages).every(k=>Array.isArray(result[k])))throw new Error("Hallintapalvelin ei palauttanut odotettuja tietoja.");
      data=result;render();return true;
    } catch(e) {if(token!==authVersion)return false;if(initial)throw e;message("pageError",errText(e));return false;}
    finally {if(token===authVersion){setLoading(false);if(current==="devices")renderRows();}}
  }
  function showPage(page){
    if(page!=="home"&&page!=="workforce"&&page!=="gift_cards"&&!pages[page])return;
    if(current==="gift_cards"&&page!=="gift_cards")window.SingboxGiftCards?.reset();
    current=page;listFilter="";$("searchBox").value="";message("pageError","");
    $("app").classList.remove("menu-open");$("menuToggle").setAttribute("aria-expanded","false");
    render();window.scrollTo(0,0);
  }
  function render(){
    const config=pages[current];$("breadTitle").textContent=current==="workforce"?"Työvuorot ja työntekijät":current==="gift_cards"?"Lahjakortit":config?.title||"Yleiskatsaus";
    document.querySelectorAll("[data-page]").forEach(b=>{const active=b.dataset.page===current;b.classList.toggle("active",active);if(active)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");});
    $("homeView").hidden=current!=="home";$("listView").hidden=current==="home"||current==="workforce"||current==="gift_cards";$("workforceView").hidden=current!=="workforce";$("giftCardView").hidden=current!=="gift_cards";
    $("revokeAllButton").hidden=current!=="devices"||!(data.devices||[]).length;
    $("revokeAllButton").disabled=loading||revoking||pairingBusy;
    if(current==="home"){renderHome();return;}
    if(current==="workforce"){window.SingboxWorkforce.open($("workforceView"),rpc);return;}
    if(current==="gift_cards"){window.SingboxGiftCards.open($("giftCardView"),rpc);return;}
    $("pageTitle").textContent=config.title;$("pageDescription").textContent=config.desc;
    $("addButton").hidden=!config.add;$("addButton").textContent=config.add?"+ "+config.add.replace(/^Lisää /,"Lisää "):"";
    const filter=$("filterBox");filter.hidden=!config.filter;filter.replaceChildren();
    if(config.filter){filter.append(new Option("Kaikki",""));for(const op of config.filter())filter.append(new Option(op.label,op.v));filter.value=listFilter;if(filter.value!==listFilter)listFilter="";}
    renderRows();
  }
  function renderHome(){
    const metrics=$("overviewMetrics");metrics.replaceChildren();
    for(const [page,label,value,sub] of [
      ["products","Tuotteita",(data.products||[]).length,(data.products||[]).filter(r=>r.available).length+" näkyvissä menussa"],
      ["offers","Tarjouksia",(data.offers||[]).length,(data.offers||[]).filter(r=>r.active).length+" aktiivisena"],
      ["rooms","Huoneita",(data.rooms||[]).length,(data.rooms||[]).filter(r=>r.is_active).length+" käytössä"],
      ["opening_exceptions","Tulevia poikkeuksia",(data.opening_exceptions||[]).filter(r=>r.exception_date>=nowDate()).length,"Aukioloaikojen muutokset"]
    ]){const b=el("button","metric");b.type="button";b.append(el("span","",label),el("strong","",String(value)),el("small","",sub));b.addEventListener("click",()=>showPage(page));metrics.append(b);}
    const cards=$("overviewCards");cards.replaceChildren();
    const staffCard=el("button","overview-card");staffCard.type="button";staffCard.append(el("span","overview-icon","▦"),el("strong","","Työvuorot ja työntekijät"),el("p","","Suunnittele työvuorot, julkaise listat ja hallitse työntekijätunnuksia."),el("span","arrow","Avaa →"));staffCard.addEventListener("click",()=>showPage("workforce"));cards.append(staffCard);
    const giftCard=el("button","overview-card");giftCard.type="button";giftCard.append(el("span","overview-icon","◇"),el("strong","","Lahjakortit"),el("p","","Luo lahjakortteja ja seuraa saldoja ja käyttöhistoriaa."),el("span","arrow","Avaa →"));giftCard.addEventListener("click",()=>showPage("gift_cards"));cards.append(giftCard);
    for(const [key,p] of Object.entries(pages)){const b=el("button","overview-card");b.type="button";b.append(el("span","overview-icon",p.icon),el("strong","",p.title),el("p","",p.desc),el("span","arrow","Avaa →"));b.addEventListener("click",()=>showPage(key));cards.append(b);}
  }
  function displayValue(v){return v instanceof Node?v.textContent:String(v??"–");}
  function renderRows(){
    const p=pages[current];if(!p)return;
    const query=$("searchBox").value.trim().toLocaleLowerCase("fi-FI");
    const rows=[...(data[current]||[])].sort(p.sort).filter(r=>{
      if(listFilter&&p.filterMatch&&!p.filterMatch(r,listFilter))return false;
      return !query||p.columns.some(([,f])=>displayValue(f(r)).toLocaleLowerCase("fi-FI").includes(query));
    });
    const h=el("tr");for(const [title,,cl] of p.columns){const th=el("th",cl||"",title);th.scope="col";h.append(th);}h.append(el("th","align-right","Toiminnot"));$("tableHead").replaceChildren(h);
    const fragment=document.createDocumentFragment();
    for(const r of rows){
      const tr=el("tr");
      for(const [,f,cl] of p.columns){const td=el("td",cl||"");const val=f(r);if(val instanceof Node)td.append(val);else td.textContent=String(val??"–");tr.append(td);}
      const td=el("td");const actions=el("div","row-actions");if(current==="offers"){const b=el("button","edit-button","Tuotteet");b.type="button";b.addEventListener("click",()=>{showPage("offer_items");listFilter=String(r.id);$("filterBox").value=listFilter;renderRows();});actions.append(b);}
      if(current==="devices"){
        const b=el("button","edit-button pairing-action",pendingCode(r)?"Luo uusi koodi":"Luo koodi");b.type="button";
        b.disabled=!canPair(r)||pairingBusy||revoking||loading;b.setAttribute("aria-label",b.textContent+" – "+r.device_name);
        if(!canPair(r))b.title=r.active?"Asiakastabletille on ensin määritettävä huone.":"Laite ei ole käytössä.";
        b.addEventListener("click",()=>generatePairing(r));actions.append(b);
        const end=el("button","edit-button revoke-action","Kirjaa ulos");end.type="button";end.disabled=revoking||pairingBusy||loading;
        end.setAttribute("aria-label","Kirjaa ulos – "+r.device_name);
        end.addEventListener("click",()=>revokePairings(r));actions.append(end);
      }else{
        const b=el("button","edit-button","Muokkaa");b.type="button";b.addEventListener("click",()=>openEdit(r));actions.append(b);
      }
      td.append(actions);tr.append(td);fragment.append(tr);
    }
    $("tableBody").replaceChildren(fragment);$("emptyState").hidden=rows.length!==0;$("rowCount").textContent=rows.length+" / "+(data[current]||[]).length+" tietuetta";
  }
  function buildField(f,row){
    const wrapper=el("div","field"+(f.full?" full":"")+(f.type==="checkbox"?" check":"")+(f.required&&f.type!=="checkbox"?" required":""));
    wrapper.dataset.key=f.key;if(f.show)wrapper.dataset.show=f.show;
    const id="field-"+f.key;const label=el("label","",f.label);label.htmlFor=id;
    let input;
    if(f.type==="select"){
      input=el("select");input.append(new Option("Valitse",""));for(const op of f.opts)input.append(new Option(op.label,op.v));
      if(row[f.key]!=null&&!f.opts.some(o=>String(o.v)===String(row[f.key])))input.append(new Option(String(row[f.key]),String(row[f.key])));
      input.value=row[f.key]==null?"":String(row[f.key]);
    } else if(f.type==="textarea"){input=el("textarea");input.value=row[f.key]??"";input.rows=3;}
    else{input=el("input");input.type=f.type;if(f.type==="checkbox")input.checked=!!row[f.key];else input.value=f.type==="time"?(row[f.key]?time(row[f.key]):""):(row[f.key]??"");}
    input.id=id;input.name=f.key;input.required=!!f.required;input.disabled=!!f.disabled;
    if(f.min!==undefined)input.min=f.min;if(f.max!==undefined)input.max=f.max;if(f.step!==undefined)input.step=f.step;
    if(f.type==="text"||f.type==="textarea")input.maxLength=3000;
    if(f.type==="number")input.inputMode="decimal";
    if(f.type==="checkbox")wrapper.append(input,label);else wrapper.append(label,input);
    if(f.help)wrapper.append(el("small","",f.help));return wrapper;
  }
  function visibility(){
    if(!edit)return;
    if(edit.entity==="opening_hours"){
      const closed=$("field-closed").checked;
      for(const k of ["opens_at","closes_at","closes_next_day"]){const input=$("field-"+k);input.disabled=closed;input.required=!closed&&k!=="closes_next_day";}
    }
    if(edit.entity==="opening_exceptions"){
      const type=$("field-exception_type").value;
      document.querySelectorAll("#editFields [data-show]").forEach(w=>{const show=w.dataset.show===type;w.hidden=!show;const input=w.querySelector("input,select,textarea");input.disabled=!show;input.required=show&&input.type!=="checkbox";});
    }
  }
  function openEdit(row){
    if(loading||saving)return;
    const config=pages[current], isNew=!row;
    if(isNew&&!config.add)return;
    if(isNew&&current==="offer_items"&&!data.offers.length){message("pageError","Luo ensin tarjous.");return;}
    if(isNew&&current==="pricing_rules"&&!data.rooms.length){message("pageError","Luo ensin huone.");return;}
    const source=row||config.defaults();const fields=config.fields(source);
    edit={entity:current,source,original:isNew?null:row,fields,config};
    $("dialogSection").textContent=config.title;
    $("dialogTitle").textContent=(isNew?"Lisää ":"Muokkaa: ")+(isNew?config.single:(source.name_fi||source.title_fi||source.name||config.single));
    message("editHint",config.hint?.(source)||"");message("editError","");
    $("editFields").replaceChildren(...fields.map(f=>buildField(f,source)));
    $("deleteButton").hidden=isNew||!config.deletable;
    visibility();$("editDialog").showModal();
  }
  function closeEdit(){if(saving)return;$("editDialog").close();edit=null;}
  function payload(){
    const values={};
    for(const f of edit.fields){const n=$("field-"+f.key);
      if(f.type==="checkbox")values[f.key]=n.checked;
      else if(n.value==="")values[f.key]=null;
      else if(f.type==="number"||f.numeric){const v=Number(n.value);if(!Number.isFinite(v))throw new Error("Virheellinen luku: "+f.label);values[f.key]=v;}
      else values[f.key]=n.value.trim();
    }
    return edit.config.values?edit.config.values(values,edit.source):values;
  }
  function busy(flag){
    saving=flag;$("saveButton").disabled=flag;$("saveButton").textContent=flag?"Tallennetaan…":"Tallenna";
    for(const id of ["cancelButton","closeDialog","deleteButton","logoutButton"])$(id).disabled=flag;
  }
  async function save(remove=false){
    if(!edit||saving)return;
    const activeEdit=edit, token=authVersion;
    if(remove&&!window.confirm("Poistetaanko tämä "+edit.config.single+"? Toimintoa ei voi peruuttaa."))return;
    if(!remove&&!$("editForm").reportValidity())return;
    message("editError","");busy(true);
    try{
      const result=await rpc("singbox_admin_save",{p_entity:activeEdit.entity,p_id:activeEdit.original?.id??null,p_values:remove?null:payload(),p_expected:activeEdit.original,p_action:remove?"delete":"save"});
      if(token!==authVersion)return;
      if(!result||result.id==null)throw new Error("Palvelin ei vahvistanut tallennusta. Päivitä lista ennen uutta yritystä.");
      const list=data[activeEdit.entity]||[];
      data[activeEdit.entity]=remove?list.filter(r=>r.id!==result.id):[...list.filter(r=>r.id!==result.id),result];
      busy(false);closeEdit();render();notify(remove?"Tieto poistettu.":"Muutokset tallennettu Supabaseen.");
      await refresh();
    }catch(e){if(token===authVersion)message("editError",errText(e));}
    finally{if(token===authVersion)busy(false);}
  }
  function clearPairing(){
    clearInterval(pairingTimer);pairingTimer=null;pairingExpires=0;
    $("pairingCode").value="";$("pairingResult").hidden=true;$("pairingProgress").hidden=true;
    message("pairingError","");message("pairingFeedback","");$("pairingExpiry").textContent="";$("pairingDevice").textContent="";
  }
  function pairingControls(flag){
    pairingBusy=flag;$("pairingClose").disabled=flag;$("pairingDone").disabled=flag;
    $("pairingProgress").hidden=!flag;
  }
  function tickPairing(){
    const remaining=Math.max(0,Math.ceil((pairingExpires-Date.now())/1000));
    if(!remaining){
      $("pairingCode").value="";$("pairingResult").hidden=true;clearInterval(pairingTimer);pairingTimer=null;
      message("pairingError","Koodi on vanhentunut. Sulje ikkuna ja luo uusi koodi.");
      if(current==="devices")renderRows();return;
    }
    const m=Math.floor(remaining/60),sec=String(remaining%60).padStart(2,"0");
    $("pairingExpiry").textContent="Voimassa enintään klo "+clock(pairingExpires)+" · "+m+":"+sec+" jäljellä";
  }
  async function generatePairing(device){
    if(pairingBusy||loading||revoking||!canPair(device)||$("pairingDialog").open)return;
    const token=authVersion;clearPairing();
    $("pairingTitle").textContent="Tabletin kertakäyttökoodi";
    $("pairingDevice").textContent=device.device_name+" · "+deviceType(device.device_type)+(device.room_name?" · "+device.room_name:"");
    pairingControls(true);$("pairingDialog").showModal();
    try{
      const result=await rpc("singbox_admin_generate_pairing_code",{p_device_id:device.id});
      if(token!==authVersion)return;
      if(!result||String(result.device_id)!==String(device.id)||typeof result.code!=="string"||!Number.isFinite(Date.parse(result.expires_at)))throw new Error("Palvelin ei vahvistanut koodin luomista. Sulje ikkuna ja yritä uudelleen.");
      $("pairingCode").value=result.code;pairingExpires=Date.parse(result.expires_at);
      $("pairingResult").hidden=false;
      data.devices=data.devices.map(r=>String(r.id)===String(device.id)?{...r,code_expires_at:result.expires_at}:r);
      tickPairing();if(pairingExpires>Date.now())pairingTimer=setInterval(tickPairing,1000);
    }catch(e){if(token===authVersion)message("pairingError",errText(e));}
    finally{if(token===authVersion){pairingControls(false);if(current==="devices")renderRows();}}
  }
  function closePairing(){
    if(pairingBusy)return;
    clearPairing();$("pairingDialog").close();
    if(session)refresh();
  }
  async function copyPairing(){
    const field=$("pairingCode");if(!field.value||Date.now()>=pairingExpires)return;
    try{await navigator.clipboard.writeText(field.value);message("pairingFeedback","Koodi kopioitu.");}
    catch{field.focus();field.select();message("pairingFeedback","Koodi on valittu. Kopioi se laitteen kopiointitoiminnolla.");}
  }
  async function revokePairings(device=null){
    if(revoking||pairingBusy||loading||!session)return;
    const all=device===null;
    const prompt=all
      ?"Kirjataanko KAIKKI tabletit ulos? Kaikki nykyiset paritukset ja käyttämättömät koodit lakkaavat toimimasta. Jokainen tabletti on paritettava uudella koodilla. Tilaukset ja muut tiedot säilyvät."
      :"Kirjataanko "+device.device_name+" ulos? Tämän tabletin kaikki nykyiset paritukset ja käyttämättömät koodit lakkaavat toimimasta. Laite on paritettava uudella koodilla. Muut tabletit säilyvät käytössä.";
    if(!window.confirm(prompt))return;
    revoking=true;const token=authVersion;message("pageError","");$("revokeAllButton").disabled=true;$("refreshButton").disabled=true;$("logoutButton").disabled=true;
    if(current==="devices")renderRows();
    try{
      const result=await rpc("singbox_admin_revoke_pairings",{p_device_id:all?null:device.id,p_all:all});
      if(token!==authVersion)return;
      if(!result||!Number.isInteger(result.revoked_devices)||result.revoked_devices<1)throw new Error("Palvelin ei vahvistanut uloskirjausta. Päivitä laitelista.");
      data.devices=data.devices.map(r=>all||String(r.id)===String(device.id)?{...r,code_expires_at:null}:r);
      if(current==="devices")renderRows();
      notify(all?result.revoked_devices+" tablettia kirjattu ulos. Uudet parituskoodit tarvitaan.":device.device_name+" kirjattu ulos. Laite tarvitsee uuden parituskoodin.");
      await refresh();
    }catch(e){if(token===authVersion)message("pageError",errText(e));}
    finally{if(token===authVersion){revoking=false;$("revokeAllButton").disabled=loading||pairingBusy;$("refreshButton").disabled=loading;$("logoutButton").disabled=false;if(current==="devices")renderRows();}}
  }
  function exit(){
    authVersion++;window.SingboxWorkforce?.reset();window.SingboxGiftCards?.reset();session=null;data={};edit=null;loading=false;revoking=false;busy(false);setLoading(false);
    pairingControls(false);clearPairing();if($("pairingDialog").open)$("pairingDialog").close();
    if($("editDialog").open)$("editDialog").close();
    $("app").hidden=true;$("loginPanel").hidden=false;$("sessionEmail").textContent="";$("password").value="";
    message("pageError","");notify("");$("tableBody").replaceChildren();$("tableHead").replaceChildren();$("editFields").replaceChildren();$("overviewMetrics").replaceChildren();$("overviewCards").replaceChildren();
  }
  $("loginForm").addEventListener("submit",async e=>{
    e.preventDefault();message("loginError","");$("loginButton").disabled=true;$("loginButton").textContent="Kirjaudutaan…";
    try{
      if(!client){const cfg=window.SINGBOX_REPORT_CONFIG;if(!cfg?.supabaseUrl||!cfg?.publishableKey||!window.supabase)throw new Error("Kirjautumispalvelun lataus epäonnistui. Päivitä sivu.");
        client=window.supabase.createClient(cfg.supabaseUrl,cfg.publishableKey,{auth:{persistSession:false,autoRefreshToken:true,detectSessionInUrl:false}});
        client.auth.onAuthStateChange((event)=>{if(event==="SIGNED_OUT"){exit();message("loginError","");}});
      }
      const {data:auth,error}=await client.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});if(error)throw error;
      session=auth.session;if(!session)throw new Error("Kirjautuminen ei onnistunut.");
      session=await window.SingboxMFA.ensure(client,session);authVersion++;
      current="home";listFilter="";$("searchBox").value="";const ok=await refresh(true);if(!ok)throw new Error("Tietojen lataus keskeytyi.");
      $("sessionEmail").textContent=session.user.email||"";$("password").value="";$("loginPanel").hidden=true;$("app").hidden=false;
    }catch(e){const msg=errText(e);if(client&&session){await client.auth.signOut({scope:"local"}).catch(()=>{});}exit();message("loginError",msg);}
    finally{$("loginButton").disabled=false;$("loginButton").textContent="Kirjaudu sisään →";}
  });
  $("mfaSettings").addEventListener("click",async()=>{
    if(!client||!session||saving||loading)return;
    const b=$("mfaSettings");b.disabled=true;message("pageError","");
    try{const result=await window.SingboxMFA.manage(client);if(result){session=result.session;notify(result.message);}}
    catch(e){message("pageError","Authenticator: "+errText(e));}
    finally{b.disabled=false;}
  });
  $("logoutButton").addEventListener("click",async()=>{if(saving)return;try{if(client)await client.auth.signOut({scope:"local"});}finally{exit();}});
  document.querySelectorAll("[data-page]").forEach(b=>b.addEventListener("click",()=>showPage(b.dataset.page)));
  $("menuToggle").addEventListener("click",()=>{const open=$("app").classList.toggle("menu-open");$("menuToggle").setAttribute("aria-expanded",String(open));});
  $("refreshButton").addEventListener("click",async()=>{if(current==="workforce"){await window.SingboxWorkforce.refresh();return;}if(current==="gift_cards"){await window.SingboxGiftCards.refresh();return;}if(await refresh())notify("Tiedot päivitetty.");});
  $("searchBox").addEventListener("input",renderRows);
  $("filterBox").addEventListener("change",()=>{listFilter=$("filterBox").value;renderRows();});
  $("addButton").addEventListener("click",()=>openEdit(null));
  $("editFields").addEventListener("change",visibility);
  $("closeDialog").addEventListener("click",closeEdit);$("cancelButton").addEventListener("click",closeEdit);
  $("editDialog").addEventListener("cancel",e=>{e.preventDefault();closeEdit();});
  $("editForm").addEventListener("submit",e=>{e.preventDefault();save();});
  $("deleteButton").addEventListener("click",()=>save(true));
  $("pairingClose").addEventListener("click",closePairing);
  $("pairingDone").addEventListener("click",closePairing);
  $("revokeAllButton").addEventListener("click",()=>revokePairings());
  $("copyPairing").addEventListener("click",copyPairing);
  $("pairingDialog").addEventListener("cancel",e=>{e.preventDefault();closePairing();});
})();
