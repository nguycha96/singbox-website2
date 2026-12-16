/* SiNG BOX – Yhteistilan tilaukset + henkilökuntakutsut
 * Lisää nykyisen henkilökuntasivun </body> -tagin edelle:
 * <script src="staff-common.js"></script>
 * Ei korvaa vanhaa huoneiden JavaScriptiä.
 */
(()=>{'use strict';
      const staffConfirmModal = document.getElementById("staffConfirmModal");
const staffConfirmMessage = document.getElementById("staffConfirmMessage");
const staffConfirmOk = document.getElementById("staffConfirmOk");
const staffConfirmCancel = document.getElementById("staffConfirmCancel");

function openStaffConfirm(message, confirmLabel = "OK") {
    // Vain yksi vahvistus kerrallaan, myös avoimen alennusikkunan päällä.
    if (!staffConfirmModal.hidden) return Promise.resolve(false);
    const previousFocus = document.activeElement;
    return new Promise((resolve) => {
        staffConfirmMessage.textContent = message;
        staffConfirmOk.textContent = confirmLabel;

        staffConfirmModal.hidden = false;
        document.body.classList.add("staff-modal-open");

        const close = (result) => {
            staffConfirmModal.hidden = true;
            if (!document.querySelector(".staff-modal-overlay:not([hidden]), .sc-discount-overlay")) {
                document.body.classList.remove("staff-modal-open");
            }

            staffConfirmOk.removeEventListener("click", onOk);
            staffConfirmCancel.removeEventListener("click", onCancel);
            staffConfirmModal.removeEventListener("click", onOverlay);
            document.removeEventListener("keydown", onKeyDown, true);
            if (previousFocus?.isConnected && !previousFocus.disabled) previousFocus.focus();
            resolve(result);
        };

        const onOk = () => close(true);
        const onCancel = () => close(false);

        const onOverlay = (event) => {
            if (event.target === staffConfirmModal) {
                close(false);
            }
        };

        const onKeyDown = (event) => {
            if (event.key === "Escape") {
                event.preventDefault();
                event.stopImmediatePropagation();
                close(false);
            } else if (event.key === "Tab") {
                event.preventDefault();
                event.stopImmediatePropagation();
                (document.activeElement === staffConfirmOk ? staffConfirmCancel : staffConfirmOk).focus();
            }
        };

        staffConfirmOk.addEventListener("click", onOk);
        staffConfirmCancel.addEventListener("click", onCancel);
        staffConfirmModal.addEventListener("click", onOverlay);
        // Capture: Escape kuuluu vain ylimmälle vahvistusikkunalle.
        document.addEventListener("keydown", onKeyDown, true);
        staffConfirmCancel.focus();
    });
}
      window.openStaffConfirm = openStaffConfirm;
const KEY='singbox-staff-device-uuid';
const URL='https://tikatiahzawstvrdqfix.supabase.co';
const PUBKEY='sb_publishable_ZfYe1fy7Dxu59HfTLSQ7Cw_EK0xGl34';
const money=n=>new Intl.NumberFormat('fi-FI',{style:'currency',currency:'EUR'}).format(n||0);
const when=stamp=>new Date(stamp).toLocaleString('fi-FI',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'});
let client,container,feedback,orders,globalCalls,lastLoading=false,latest=[];
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=String(text);return e}
function btn(text,fn){const e=el('button','sc-btn',text);e.type='button';e.addEventListener('click',async()=>{e.disabled=true;try{await fn()}catch(err){showError(err?.message||'Toiminto epäonnistui')}finally{e.disabled=false}});return e}
function msg(text){if(feedback){feedback.textContent=text;feedback.hidden=false}}
function showError(text){msg('Virhe: '+text)}
const css=`
#singboxCommon{font-family:inherit;color:#f4eddc;padding:12px 0 32px}
#singboxCommon .sc-heading{color:#f0dcb5;font-weight:600;font-size:22px;margin:8px 0 12px}
#singboxCommon .sc-quiet{color:#bbc8c0;font-size:14px;margin:4px 0 15px}
#singboxCommon .sc-cards{display:grid;gap:12px;margin:10px 0 22px}
#singboxCommon .sc-card{background:#09271e;border:1px solid #967a43;border-radius:15px;padding:16px}
#singboxCommon .sc-top{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:8px}
#singboxCommon .sc-main{font-size:18px;color:#f0dcb5;font-weight:600}
#singboxCommon .sc-status{font-size:13px;color:#d7a846}
#singboxCommon .sc-row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;border-top:1px solid #536852;padding:12px 0}
#singboxCommon .sc-row div:first-child{flex:1;min-width:150px}
#singboxCommon .sc-detail{color:#bbc8c0;font-size:13px}
#singboxCommon .sc-actions{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 0}
#singboxCommon .sc-btn{padding:10px 14px;border-radius:10px;background:#183f32;color:#f0dcb5;border:1px solid #967a43;min-height:44px;font:inherit;font-size:14px;font-weight:600;cursor:pointer}
#singboxCommon .sc-btn:disabled{opacity:.4;cursor:default}
#singboxCommon .sc-btn.sc-paid{background:#ff2f92;border-color:#ff2f92;color:#fff}
#singboxCommon .sc-alert{padding:12px;border-radius:10px;background:#223c2b;border:1px solid #d7a846;margin:12px 0}
#singboxCommon .sc-discount-note{font-size:13px;color:#ecd5a5;margin:5px 0}
#singboxCommon .sc-btn.sc-discount{border-color:#ff2f92;color:#ffb2d6;background:transparent}
.sc-discount-overlay{position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.8);display:flex;align-items:center;justify-content:center;padding:16px;overflow:auto}
.sc-discount-modal{box-sizing:border-box;width:min(100%,520px);max-height:92vh;overflow:auto;background:#06382b;border:1px solid #d7a846;border-radius:18px;color:#f4eddc;padding:24px;font:inherit}
.sc-discount-modal h3{margin:0 0 12px;font-size:23px;color:#f0dcb5}
.sc-discount-modal label{display:flex;flex-direction:column;gap:5px;margin:12px 0;color:#f4eddc}
.sc-discount-modal input,.sc-discount-modal textarea{box-sizing:border-box;width:100%;font:inherit;font-size:16px;background:#fff;color:#111;border-radius:5px;padding:9px;border:1px solid #bdbdbd}
.sc-discount-modal .sc-modal-actions{display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;margin-top:16px}
.sc-discount-modal button{font:inherit;min-height:42px;border-radius:10px;padding:9px 14px;cursor:pointer;border:1px solid #b39447;background:#0b4432;color:#f4eddc}
.sc-discount-modal button.sc-save{background:#ff008c;color:#fff;border-color:#ff008c;font-weight:700}
.sc-discount-modal button:disabled{opacity:.5;cursor:default}
.sc-discount-modal .sc-discount-existing{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin:8px 0;padding:8px;border:1px solid #536852;border-radius:8px}
.sc-discount-modal .sc-discount-existing button,.sc-discount-modal button.sc-remove{border-color:#ff2f92;color:#ffb2d6}

/* Näkyy sekä Huoneet- että Yhteistila-näkymässä. */
#singboxCommonCallPanel[hidden]{display:none!important}
#singboxCommonCallPanel{padding:0;margin:15px 0 20px;color:#f0dcb5;font-family:inherit}
#singboxCommonCallPanel .sc-call-heading{font-size:18px;font-weight:700;color:#f0dcb5;margin:0 0 12px}
#singboxCommonCallPanel .sc-global-card{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px;padding:16px;margin:10px 0;background:#163628;border:2px solid #d7a846;border-left:5px solid #ff2f92;border-radius:12px}
#singboxCommonCallPanel .sc-global-label{display:block;color:#d7a846;font-size:12px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;margin-bottom:3px}
#singboxCommonCallPanel .sc-global-name{color:#f0dcb5;font-size:21px;font-weight:700}
#singboxCommonCallPanel .sc-global-time{font-size:13px;color:#d3ded7;margin-top:4px}
#singboxCommonCallPanel .sc-global-btn{min-height:44px;padding:11px 16px;border-radius:10px;border:1px solid #d7a846;background:#0d4a35;color:#fff;font:inherit;font-weight:700;cursor:pointer}
#singboxCommonCallPanel .sc-global-btn:disabled{opacity:.55;cursor:wait}
#singboxCommonCallPanel .sc-global-error{background:#34281f;border:1px solid #d7a846;border-radius:10px;padding:14px;color:#f0dcb5}
#singboxCommonCallPanel .sc-global-card{padding:14px 16px;gap:14px}
#singboxCommonCallPanel .sc-global-name{font-family:inherit;font-size:21px;line-height:1.2}
#singboxCommonCallPanel .sc-global-time{font-family:inherit;font-size:13px;line-height:1.35}
#singboxCommonCallPanel .sc-global-btn{font-family:inherit;font-size:14px;line-height:1.3;padding:11px 16px;min-height:44px}
/* Huoneiden ja yhteistilan kutsuille sama tiivis korttikoko ja fontit.
   Olemassa olevia pinkkejä/kultaisia värejä ei muuteta. */
#serviceCallPanel{
 box-sizing:border-box!important;
 width:100%!important;
 max-width:none!important;
 padding:0!important;
 margin:15px 0 20px!important;
}
#serviceCallPanel .service-call-card{
 box-sizing:border-box!important;
 width:100%!important;
 max-width:none!important;
 min-height:0!important;
 height:auto!important;
 display:flex!important;
 flex-wrap:wrap!important;
 justify-content:space-between!important;
 align-items:center!important;
 gap:14px!important;
 padding:14px 16px!important;
 margin:10px 0!important;
 border-radius:12px!important;
}
#serviceCallPanel .service-call-info{
 flex:1 1 180px!important;
 min-width:0!important;
 display:flex!important;
 flex-direction:column!important;
 align-items:flex-start!important;
 gap:3px!important;
 padding:0!important;
 margin:0!important;
}
#serviceCallPanel .service-call-label{
 font-family:inherit!important;
 font-size:12px!important;
 font-weight:700!important;
 letter-spacing:.1em!important;
 line-height:1.35!important;
 margin:0!important;
 padding:0!important;
}
#serviceCallPanel .service-call-title{
 font-family:inherit!important;
 font-size:21px!important;
 font-weight:700!important;
 line-height:1.2!important;
 margin:0!important;
 padding:0!important;
}
#serviceCallPanel .service-call-time{
 display:block!important;
 font-family:inherit!important;
 font-size:13px!important;
 font-weight:400!important;
 line-height:1.35!important;
 margin:0!important;
 padding:0!important;
}
#serviceCallPanel .resolve-service-call{
 box-sizing:border-box!important;
 flex:0 0 auto!important;
 font-family:inherit!important;
 font-size:14px!important;
 font-weight:700!important;
 line-height:1.3!important;
 min-height:44px!important;
 height:auto!important;
 width:auto!important;
 max-width:100%!important;
 padding:11px 16px!important;
 margin:0!important;
 border-radius:10px!important;
}
@media (max-width:520px){
 #serviceCallPanel .resolve-service-call,
 #singboxCommonCallPanel .sc-global-btn{width:100%!important}
}
`;
function init(){
  const parent=document.getElementById('commonView');
  if(!parent||!window.supabase?.createClient){console.warn('SiNG BOX common: commonView tai Supabase puuttuu');return}
  client=window.supabase.createClient(URL,PUBKEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const style=el('style');style.textContent=css;document.head.append(style);
  container=el('section');container.id='singboxCommon';
  const heading=el('h2','sc-heading','Yhteistilan tilaukset');
  feedback=el('div','sc-alert');feedback.hidden=true;
  const p=el('p','sc-quiet','Tämä näkymä päivittyy automaattisesti. Tilaukset maksetaan toistaiseksi lopussa.');
  const b=btn('Päivitä nyt',()=>load(true));
  const oh=el('h3','sc-heading','Avoimet tilaukset');
  orders=el('div','sc-cards');
  // Tilauskortit pysyvät Yhteistila-välilehdellä.
  container.append(heading,p,b,feedback,oh,orders);
  parent.replaceChildren(container);

  // Myyjäkutsut näytetään aina sivun yläosassa, näkymästä riippumatta.
  globalCalls=el('section');
  globalCalls.id='singboxCommonCallPanel';
  globalCalls.setAttribute('aria-label','Yhteistilan myyjäkutsut');
  globalCalls.setAttribute('aria-live','polite');
  globalCalls.hidden=true;
  const intro=document.querySelector('.staff-intro');
  const app=document.getElementById('staffApp');
  if(intro)intro.insertAdjacentElement('afterend',globalCalls);
  else if(app)app.prepend(globalCalls);
  else document.body.prepend(globalCalls);

  document.querySelectorAll('.staff-view-button').forEach(x=>x.addEventListener('click',()=>setTimeout(()=>load(),250)));
  // Hae kutsut aina myös Huoneet-näkymässä.
  setInterval(()=>load(),7000);
  window.addEventListener('focus',()=>load());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()});
  setTimeout(()=>load(),700);
}
async function rpc(name,params){const {data,error}=await client.rpc(name,params);if(error)throw Error(error.message);return data}
async function action(name,params,ok){
  const uuid=localStorage.getItem(KEY);
  if(!uuid){showError('Yhdistä ensin henkilökuntatabletti');return}
  await rpc(name,{p_device_uuid:uuid,...params});msg(ok);await load(true)
}
async function load(force=false){
  const parent=document.getElementById('commonView');
  if(!parent||!container||!globalCalls||lastLoading)return;
  const uuid=localStorage.getItem(KEY);
  if(!uuid){
    globalCalls.hidden=true;
    if(!parent.hidden)orders.replaceChildren(el('p','sc-quiet','Henkilökuntatablettia ei ole yhdistetty.'));
    return;
  }
  lastLoading=true;
  try{
    // Kutsut päivittyvät myös Huoneet-välilehdellä. Alennustiedot
    // haetaan vain, kun Yhteistila on näkyvissä.
    const dashboard=await rpc('staff_common_dashboard',{p_device_uuid:uuid});
    latest=Array.isArray(dashboard?.orders)?dashboard.orders:[];
    showCalls(Array.isArray(dashboard?.calls)?dashboard.calls:[]);
    if(!parent.hidden){
      let previews=null,discounts=null;
      const results=await Promise.allSettled([
        rpc('staff_get_order_discount_totals',{p_device_uuid:uuid}),
        rpc('staff_get_item_discount_details',{p_device_uuid:uuid})
      ]);
      if(results[0].status==='fulfilled'&&Array.isArray(results[0].value))previews=results[0].value;
      else console.error('Yhteistilan maksusummien haku epäonnistui:',results[0].reason);
      if(results[1].status==='fulfilled'&&Array.isArray(results[1].value))discounts=results[1].value;
      else console.error('Yhteistilan tuotealennusten haku epäonnistui:',results[1].reason);
      showOrders(latest,previews,discounts);
      if(force)msg('Yhteistilan tiedot päivitetty.');
    }
  }catch(e){
    console.error('Yhteistilan ilmoitusten haku epäonnistui:',e);
    if(!parent.hidden)showError('Tietojen haku epäonnistui: '+e.message);
    globalCalls.hidden=false;
    globalCalls.replaceChildren(el('div','sc-global-error','Yhteistilan kutsujen päivitys epäonnistui. Tarkista yhteys.'));
  }finally{lastLoading=false}
}

// Sama tietokannan alennusfunktio kuin Huoneet-näkymässä.
// Hintalasku tarkistetaan palvelimella ennen tallennusta.
async function openCommonItemDiscount(item,existing,refresh){
  const uuid=localStorage.getItem(KEY);
  if(!uuid){showError('Yhdistä ensin henkilökuntatabletti');return}
  const quantity=Number(item.delivered)||0;
  const unit=Number(item.price);
  const itemId=Number(item.id);
  if(!Number.isSafeInteger(itemId)||itemId<=0||!Number.isInteger(quantity)||quantity<1||!Number.isFinite(unit)||unit<0){
    showError('Tuotteen tiedot ovat virheelliset.');return;
  }
  const already=existing.reduce((sum,d)=>sum+Number(d.quantity||0),0);
  const available=Math.max(0,quantity-already);
  const overlay=el('div','sc-discount-overlay');
  const modal=el('section','sc-discount-modal');
  modal.setAttribute('role','dialog');
  modal.setAttribute('aria-modal','true');
  modal.setAttribute('aria-label','Tuotealennus');
  const heading=el('h3','',`Tuotealennus · ${item.name||'Tuote'}`);
  const info=el('p','',`Toimitettu ${quantity} kpl · ${money(unit)} / kpl`);
  const form=el('form');
  const countLabel=el('label','',`Alennettavien kappaleiden määrä (vapaana ${available} kpl)`);
  const count=el('input');count.type='number';count.min='1';count.max=String(available);count.step='1';count.value='1';count.required=true;
  const percentLabel=el('label','','Alennus (%)');
  const percent=el('input');percent.type='number';percent.min='0.01';percent.max='100';percent.step='0.01';percent.value='50';percent.required=true;
  const reasonLabel=el('label','','Alennuksen syy (3–500 merkkiä)');
  const reason=el('textarea');reason.rows=2;reason.maxLength=500;reason.required=true;reason.placeholder='Esim. henkilökuntaetu';
  countLabel.append(count);percentLabel.append(percent);reasonLabel.append(reason);
  const preview=el('p','sc-discount-note');
  const status=el('p','sc-discount-note');status.setAttribute('role','status');
  const current=el('div');
  const actions=el('div','sc-modal-actions');
  const closeButton=el('button','','Sulje');closeButton.type='button';
  const save=el('button','sc-save','Tallenna alennus');save.type='submit';
  actions.append(closeButton,save);
  form.append(countLabel,percentLabel,reasonLabel,preview,current,status,actions);
  modal.append(heading,info,form);overlay.append(modal);document.body.append(overlay);
  document.body.classList.add("staff-modal-open");
  const previousFocus=document.activeElement;
  let busy=false;
  const removeButtons=[];
  function lock(value){busy=value;save.disabled=value||available===0;closeButton.disabled=value;removeButtons.forEach(x=>x.disabled=value);count.disabled=percent.disabled=reason.disabled=value}
  function close(){
    if(busy)return;
    document.removeEventListener('keydown',onKeydown);overlay.remove();
    if(!document.querySelector(".staff-modal-overlay:not([hidden]), .sc-discount-overlay"))document.body.classList.remove("staff-modal-open");
    if(previousFocus?.isConnected&&!previousFocus.disabled)previousFocus.focus();
  }
  function onKeydown(e){if(e.key==='Escape')close()}
  document.addEventListener('keydown',onKeydown);
  closeButton.addEventListener('click',close);
  function check(){
    const q=Number(count.value),p=Number(percent.value),r=reason.value.trim();
    return Number.isInteger(q)&&q>0&&q<=available&&Number.isFinite(p)&&p>0&&p<=100&&
      Math.abs(p*100-Math.round(p*100))<0.000001&&r.length>=3&&r.length<=500;
  }
  function renderPreview(){
    const q=Number(count.value),p=Number(percent.value);
    if(!Number.isInteger(q)||q<1||q>available||!Number.isFinite(p)||p<=0||p>100){
      preview.textContent=available===0?'Kaikki toimitetut kappaleet on jo alennettu.':'Tarkista määrä ja alennusprosentti.';return;
    }
    const original=Math.round(unit*100)*q;
    const deduction=Math.round(original*p/100);
    preview.textContent=`${q} kpl: ${money(original/100)} → ${money((original-deduction)/100)}`;
  }
  count.addEventListener('input',renderPreview);percent.addEventListener('input',renderPreview);renderPreview();
  if(existing.length){
    current.append(el('strong','','Voimassa olevat alennukset'));
    for(const d of existing){
      const line=el('div','sc-discount-existing');
      line.append(el('span','',`${d.quantity} kpl · −${staffPercent(d.discount_percent)} % · ${d.reason}`));
      const remove=el('button','','Poista alennus');remove.type='button';removeButtons.push(remove);
      remove.addEventListener('click',async()=>{
        if(busy)return;
        lock(true);
        const confirmed=await openStaffConfirm(`Poistetaanko ${staffPercent(d.discount_percent)} % alennus (${d.quantity} kpl)?`,'Vahvista poisto');
        if(!confirmed){lock(false);remove.focus();return}
        status.textContent='Poistetaan alennusta...';
        try{
          await rpc('staff_remove_item_discount',{p_device_uuid:uuid,p_discount_id:Number(d.discount_id)});
          lock(false);close();msg('Tuotealennus poistettu.');await refresh();
        }catch(e){console.error('Tuotealennuksen poisto epäonnistui:',e);status.textContent='Poisto epäonnistui: '+e.message;lock(false)}
      });
      line.append(remove);current.append(line);
    }
  }
  if(available===0){save.disabled=true;status.textContent='Kaikki toimitetut kappaleet on jo alennettu.'}
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(busy)return;
    if(!check()){status.textContent='Tarkista kappalemäärä, alennusprosentti ja selite (3–500 merkkiä).';return}
    const q=Number(count.value),p=Number(percent.value),r=reason.value.trim();
    // Tallennetaan suoraan tästä painikkeesta ilman päällekkäistä vahvistusikkunaa.
    lock(true);status.textContent='Tallennetaan alennusta...';
    try{
      await rpc('staff_set_item_discount',{
        p_device_uuid:uuid,p_order_item_id:itemId,p_quantity:q,p_discount_percent:p,p_reason:r
      });
      lock(false);close();msg('Tuotealennus tallennettu.');await refresh();
    }catch(err){console.error('Tuotealennuksen tallennus epäonnistui:',err);status.textContent='Tallennus epäonnistui: '+err.message;lock(false)}
  });
  count.focus();
}

// Koko tuotetilauksen alennus: sama turvallinen RPC kuin Huoneet-näkymässä.
// Tallennus suoraan yhdellä painalluksella ilman toista modaalista vahvistusta.
async function openCommonOrderDiscount(order,refresh){
  const uuid=localStorage.getItem(KEY);
  if(!uuid){showError('Yhdistä ensin henkilökuntatabletti');return}
  const orderId=Number(order.order_id);
  const original=Number(order.original_amount);
  if(!Number.isSafeInteger(orderId)||orderId<=0||
     !Number.isFinite(original)||original<=0||order.fully_processed!==true){
    showError('Tilauksen kaikki tuotteet on käsiteltävä ennen alennusta.');return;
  }
  const overlay=el('div','sc-discount-overlay');
  const modal=el('section','sc-discount-modal');
  modal.setAttribute('role','dialog');
  modal.setAttribute('aria-modal','true');
  modal.setAttribute('aria-label','Koko tilauksen alennus');
  const heading=el('h3','',`Koko tilauksen #${orderId} alennus`);
  const info=el('p','',`Alkuperäinen summa ${money(original)}`);
  const form=el('form');
  const percentLabel=el('label','','Alennus (%)');
  const percent=el('input');percent.type='number';percent.min='0';percent.max='100';
  percent.step='0.01';percent.required=true;
  percent.value=String(order.discount_percent??0);
  const reasonLabel=el('label','','Alennuksen syy (pakollinen, jos alennus yli 0 %)');
  const reason=el('textarea');reason.rows=2;reason.maxLength=500;
  reason.placeholder='Esim. ystäväalennus';reason.value=order.discount_reason||'';
  percentLabel.append(percent);reasonLabel.append(reason);
  const preview=el('p','sc-discount-note');
  const status=el('p','sc-discount-note');status.setAttribute('role','status');
  const actions=el('div','sc-modal-actions');
  const closeButton=el('button','','Sulje');closeButton.type='button';
  const save=el('button','sc-save','Tallenna alennus');save.type='submit';
  const remove=el('button','sc-remove','Poista alennus');remove.type='button';
  const hasDiscount=Number(order.discount_percent||0)>0;
  if(hasDiscount)actions.append(remove);
  actions.append(closeButton,save);
  form.append(percentLabel,reasonLabel,preview,status,actions);
  modal.append(heading,info,form);overlay.append(modal);document.body.append(overlay);
  document.body.classList.add("staff-modal-open");
  const previousFocus=document.activeElement;
  let busy=false;
  function lock(value){busy=value;save.disabled=closeButton.disabled=remove.disabled=value;percent.disabled=reason.disabled=value}
  function close(){
    if(busy)return;
    document.removeEventListener('keydown',onKeydown);overlay.remove();
    if(!document.querySelector(".staff-modal-overlay:not([hidden]), .sc-discount-overlay"))document.body.classList.remove("staff-modal-open");
    if(previousFocus?.isConnected&&!previousFocus.disabled)previousFocus.focus();
  }
  function onKeydown(e){if(e.key==='Escape')close()}
  document.addEventListener('keydown',onKeydown);
  closeButton.addEventListener('click',close);
  function validPercent(p){return Number.isFinite(p)&&p>=0&&p<=100&&
    Math.abs(p*100-Math.round(p*100))<0.000001}
  function renderPreview(){
    const p=Number(percent.value);
    if(percent.value.trim()===''||!validPercent(p)){
      preview.textContent='Anna alennus välillä 0–100 % (enintään 2 desimaalia).';return;
    }
    const cents=Math.round(original*100);
    const finalCents=Math.round(cents*(100-p)/100);
    preview.textContent=`${money(original)} → maksettava ${money(finalCents/100)}`;
  }
  percent.addEventListener('input',renderPreview);renderPreview();
  async function saveDiscount(p,r){
    lock(true);status.textContent='Tarkistetaan tilauksen tiedot...';
    try{
      const [all,details]=await Promise.all([
        rpc('staff_get_order_discount_totals',{p_device_uuid:uuid}),
        rpc('staff_get_item_discount_details',{p_device_uuid:uuid})
      ]);
      if(!Array.isArray(all)||!Array.isArray(details))throw Error('Tilauksen tarkistus epäonnistui');
      const fresh=all.find(x=>Number(x.order_id)===orderId);
      if(!fresh||fresh.fully_processed!==true||
         details.some(d=>Number(d.order_id)===orderId)||
         Math.round(Number(fresh.original_amount)*100)!==Math.round(original*100)||
         Number(fresh.discount_percent||0)!==Number(order.discount_percent||0)||
         String(fresh.discount_reason||'')!==String(order.discount_reason||'')){
        throw Error('Tilauksen tiedot ovat muuttuneet. Sulje ikkuna ja päivitä tilaukset.');
      }
      status.textContent='Tallennetaan alennusta...';
      await rpc('staff_set_order_discount',{
        p_device_uuid:uuid,p_order_id:orderId,
        p_discount_percent:p,p_reason:p===0?null:r
      });
      lock(false);close();msg(p===0?'Koko tilauksen alennus poistettu.':'Koko tilauksen alennus tallennettu.');await refresh();
    }catch(err){
      console.error('Koko tilauksen alennuksen tallennus epäonnistui:',err);
      status.textContent='Tallennus epäonnistui: '+err.message;
      lock(false);
    }
  }
  async function confirmRemoval(){
    if(busy)return;
    lock(true);
    const confirmed=await openStaffConfirm(`Poistetaanko koko tilauksen −${staffPercent(order.discount_percent)} % alennus?`,'Vahvista poisto');
    if(!confirmed){lock(false);remove.focus();return}
    await saveDiscount(0,null);
  }
  remove.addEventListener('click',confirmRemoval);
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(busy)return;
    const p=Number(percent.value),r=reason.value.trim();
    if(percent.value.trim()===''||!validPercent(p)){
      status.textContent='Tarkista alennusprosentti (0–100 %).';return;
    }
    if(p>0&&(r.length<3||r.length>500)){
      status.textContent='Kirjoita alennuksen syy (3–500 merkkiä).';return;
    }
    if(p===0&&hasDiscount)await confirmRemoval();
    else await saveDiscount(p,r);
  });
  percent.focus();
}

function showOrders(list,previews,discounts){
  orders.replaceChildren();
  if(!list.length){orders.append(el('p','sc-quiet','Ei avoimia yhteistilan tilauksia.'));return}
  for(const o of list){
    const card=el('article','sc-card');
    const top=el('div','sc-top');
    top.append(el('strong','sc-main',(o.table_name||'Pöytä')+' · Tilaus #'+o.id),el('span','sc-status',when(o.created_at)+' · '+(o.payment_status==='unpaid'?'Maksamatta':o.payment_status)));
    card.append(top);
    const preview=Array.isArray(previews)?previews.find(x=>Number(x.order_id)===Number(o.id)):null;
    const safe=!!preview&&Array.isArray(discounts)&&Number.isFinite(Number(preview.final_amount))&&Number.isFinite(Number(preview.original_amount));
    let complete=true,deliveredSomething=false;
    const discountPresent=Array.isArray(discounts)&&discounts.some(d=>Number(d.order_id)===Number(o.id));
    for(const i of o.items||[]){
      const row=el('div','sc-row');
      const quantity=Number(i.quantity)||0,del=Number(i.delivered)||0,can=Number(i.cancelled)||0;
      const remaining=Math.max(0,quantity-del-can);
      if(remaining>0)complete=false;
      if(del>0)deliveredSomething=true;
      const info=el('div');info.append(el('div','',i.name||'Tuote'),el('div','sc-detail',`Tilattu ${quantity} · Toimitettu ${del} · Peruutettu ${can} · ${money(i.price)} / kpl`));
      const actions=el('div','sc-actions');
      if(remaining){
        actions.append(btn('Toimita 1',()=>action('staff_common_update_item',{p_item_id:Number(i.id),p_action:'deliver',p_quantity:1},'Tuote toimitettu.')));
        actions.append(btn('Peruuta 1',async()=>{
          const confirmed=await openStaffConfirm('Peruutetaanko yksi kappale?','Vahvista peruutus');
          if(!confirmed)return;
          return action('staff_common_update_item',{p_item_id:Number(i.id),p_action:'cancel',p_quantity:1},'Tuote peruutettu.');
        }));
      }else actions.append(el('span','sc-detail','Käsitelty'));
      if(del>0&&safe&&preview.fully_processed===true&&Number(preview.discount_percent||0)===0){
        const itemDiscounts=discounts.filter(d=>Number(d.order_item_id)===Number(i.id));
        const discountUnits=itemDiscounts.reduce((sum,d)=>sum+Number(d.quantity||0),0);
        const note=el('div','sc-discount-note',discountUnits>0?staffDiscountSummary(itemDiscounts):'Ei tuotealennusta');
        info.append(note);
        actions.append(btn('TUOTEALENNUS',()=>openCommonItemDiscount(i,itemDiscounts,()=>load(true))));
        actions.lastChild.classList.add('sc-discount');
      }
      row.append(info,actions);card.append(row);
    }
    const foot=el('div','sc-top');
    if(safe){
      const value=Number(preview.final_amount);
      foot.append(el('strong','sc-main',(complete?'Maksettavaa ':'Toimitettuja tuotteita ')+money(value)));
      const original=Number(preview.original_amount);
      if(discountPresent||Number(preview.discount_percent||0)>0){
        const description=Number(preview.discount_percent||0)>0
          ? `alennus −${staffPercent(preview.discount_percent)} %`
          : 'tuotealennukset huomioitu';
        foot.append(el('span','sc-discount-note',`Alkuperäinen ${money(original)} · ${description}`));
      }
    }else{
      foot.append(el('strong','sc-main','Maksusummaa ei voitu tarkistaa'));
    }
    const bottom=el('div','sc-actions');
    // Koko tilauksen alennus on mahdollinen vain ilman tuotealennuksia.
    // Myös aiemmin annettua koko tilauksen alennusta voi muuttaa tai poistaa (0 %).
    if(safe&&complete&&deliveredSomething&&preview.fully_processed===true&&
       Number(preview.original_amount)>0&&!discountPresent&&o.payment_status==='unpaid'){
      const hasWholeDiscount=Number(preview.discount_percent||0)>0;
      const orderDiscountButton=btn(
        hasWholeDiscount?`KOKO TILAUKSEN ALENNUS · −${staffPercent(preview.discount_percent)} % · MUOKKAA`:'KOKO TILAUKSEN ALENNUS',
        ()=>openCommonOrderDiscount(preview,()=>load(true))
      );
      orderDiscountButton.classList.add('sc-discount');
      bottom.append(orderDiscountButton);
    }
    const pay=btn('Vahvista maksu lopussa',async()=>{
      // Haetaan ajantasainen palvelimelta laskettu maksusumma myös klikkaushetkellä.
      const uuid=localStorage.getItem(KEY);
      const all=await rpc('staff_get_order_discount_totals',{p_device_uuid:uuid});
      const fresh=all.find(x=>Number(x.order_id)===Number(o.id));
      if(!fresh||fresh.fully_processed!==true||
         Math.round(Number(fresh.final_amount)*100)!==Math.round(Number(preview.final_amount)*100)){
        showError('Maksusumma on muuttunut. Päivitä tilaus ennen maksunvahvistusta.');await load(true);return;
      }
      const confirmed=await openStaffConfirm(`Onko asiakas maksanut ${money(Number(fresh.final_amount))} tästä tilauksesta?`,'Vahvista maksu');
      if(!confirmed)return;
      return action('staff_common_mark_paid',{p_order_id:Number(o.id)},'Maksu vahvistettu.');
    });
    pay.classList.add('sc-paid');pay.disabled=!safe||!complete||!deliveredSomething||preview?.fully_processed!==true;
    bottom.append(pay);
    if(!safe)bottom.append(el('span','sc-detail','Maksusumman tai alennusten hakua ei voitu vahvistaa. Maksu on estetty turvallisuussyistä.'));
    else if(!complete)bottom.append(el('span','sc-detail','Toimita tai peruuta kaikki tuotteet ennen maksun vahvistamista.'));
    else if(!deliveredSomething)bottom.append(el('span','sc-detail','Kaikki tuotteet on peruutettu: maksua ei voi vahvistaa.'));
    card.append(foot,bottom);orders.append(card);
  }
}
function showCalls(list){
  if(!globalCalls)return;
  globalCalls.replaceChildren();
  if(!list.length){
    globalCalls.hidden=true;
    return;
  }
  globalCalls.hidden=false;
  globalCalls.append(el('h2','sc-call-heading',
    list.length===1?'Yhteistilan henkilökuntakutsu':'Yhteistilan henkilökuntakutsut ('+list.length+')'));
  for(const c of list){
    const card=el('article','sc-global-card');
    const info=el('div');
    info.append(el('span','sc-global-label','KUTSU MYYJÄ · YHTEISTILA'));
    info.append(el('strong','sc-global-name',c.table_name||'Pöytä'));
    info.append(el('div','sc-global-time','Kutsuttu '+when(c.created_at)));
    const button=el('button','sc-global-btn','Kuittaa hoidetuksi');
    button.type='button';
    button.addEventListener('click',async()=>{
  const confirmed = await openStaffConfirm(
    'Merkitäänkö henkilökuntakutsu hoidetuksi?',
    'Kuittaa hoidetuksi'
  );

  if(!confirmed)return;

  button.disabled=true;
  button.textContent='Kuitataan...';
      try{
        await action('staff_common_resolve_call',{p_call_id:Number(c.id)},'Myyjäkutsu kuitattu.');
      }catch(err){
        console.error('Myyjäkutsun kuittaus epäonnistui:',err);
        button.disabled=false;
        button.textContent='Yritä uudelleen';
      }
    });
    card.append(info,button);
    globalCalls.append(card);
  }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
