(() => {
  "use strict";
  // Optional TOTP pilot. Server-side AAL enforcement is deliberately not enabled yet.
  const node = (tag, cls, label) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (label !== undefined) n.textContent = label;
    return n;
  };
  const button = (label, cls = "sb-mfa-secondary") => {
    const b = node("button", cls, label); b.type = "button"; return b;
  };
  const checked = async promise => {
    const { data, error } = await promise;
    if (error) throw error;
    return data;
  };
  const assurance = client => checked(client.auth.mfa.getAuthenticatorAssuranceLevel());
  const factors = client => checked(client.auth.mfa.listFactors());
  const verified = data => (data.totp || []).filter(f => f.status === "verified");
  const currentSession = async client => {
    const s = (await checked(client.auth.getSession()))?.session;
    if (!s) throw Error("Istunto on päättynyt. Kirjaudu uudelleen.");
    return s;
  };
  const getAal2Session = async client => {
    const s = await currentSession(client);
    if ((await assurance(client)).currentLevel !== "aal2") throw Error("Vahvistusta ei voitu varmistaa. Yritä uudelleen.");
    return s;
  };
  function modal(title, build) {
    return new Promise((resolve, reject) => {
      const dialog = node("dialog", "sb-mfa");
      const heading = node("h2", "", title);
      heading.id = "sb-mfa-dialog-title";
      dialog.setAttribute("aria-labelledby", heading.id);
      const body = node("div", "sb-mfa-body");
      dialog.append(heading, body);
      let ended = false, busy = false;
      const finish = value => {
        if (ended) return;
        ended = true;
        dialog.close(); dialog.remove(); resolve(value);
      };
      dialog.addEventListener("cancel", e => { e.preventDefault(); if (!busy) finish(null); });
      dialog.addEventListener("close", () => { if (!ended) finish(null); });
      try {
        build(body, finish, value => { busy = value; });
        document.body.append(dialog);
        dialog.showModal();
      } catch (e) { dialog.remove(); reject(e); }
    });
  }
  function promptChoice(title, description, choices, actions) {
    return modal(title, (body, finish) => {
      body.append(node("p", "", description));
      let select;
      if (choices?.length) {
        const label = node("label", "", "Tunnistin");
        select = node("select"); select.id = "sb-mfa-choice"; label.htmlFor = select.id;
        choices.forEach((f,i) => { const o = node("option", "", f.friendly_name || "Tunnistin " + (i+1)); o.value = f.id; select.append(o); });
        select.value = choices[0].id;
        body.append(label, select);
      }
      const buttons = node("div", "sb-mfa-actions");
      const close = button("Sulje"); close.onclick = () => finish(null); buttons.append(close);
      actions.forEach(a => {
        const b = button(a.label, a.kind || "sb-mfa-primary");
        b.onclick = () => finish({ action:a.action, factorId:select?.value });
        buttons.append(b);
      });
      body.append(buttons);
    });
  }
  function codePrompt(client, available, enrollment) {
    const title = enrollment ? "Ota Authenticator käyttöön" : "Vahvista kirjautuminen";
    return modal(title, (body, finish, setBusy) => {
      body.append(node("p", "", enrollment
        ? "Avaa Authenticator-sovellus ja lisää uusi tili skannaamalla QR-koodi. Syötä sitten sovelluksen näyttämä kuusinumeroinen koodi."
        : "Avaa Authenticator-sovellus ja syötä SiNG BOX -tilin kuusinumeroinen koodi."));
      if (enrollment) {
        const qr = enrollment.totp?.qr_code || "";
        const img = node("img", "sb-mfa-qr"); img.alt = "Authenticatorin käyttöönoton QR-koodi";
        // Only render server-generated SVG as an image, never as inline HTML or remote URL.
        if (/^data:image\/svg\+xml[;,]/i.test(qr) || /^data:image\/png[;,]/i.test(qr)) img.src = qr;
        else if (/^\s*<svg[\s>]/i.test(qr)) img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(qr);
        if (img.getAttribute("src")) body.append(img);
        const manual = node("details", "sb-mfa-manual");
        manual.append(node("summary", "", "Syötä avain käsin"), node("p", "", "Valitse aikaperusteinen tili (TOTP). Tilin nimi: SiNG BOX."), node("code", "", enrollment.totp?.secret || ""));
        body.append(manual, node("p","sb-mfa-note","Pidä QR-koodi ja avain yksityisinä. Vahvistaminen voi kirjata saman tunnuksen muut istunnot ulos."));
      }
      const form = node("form", "sb-mfa-form");
      let select;
      if (available.length > 1) {
        const label = node("label", "", "Authenticator-tunnistin");
        select = node("select"); select.id = "sb-mfa-factor"; label.htmlFor = select.id;
        available.forEach((f,i) => { const o = node("option", "", f.friendly_name || "Tunnistin " + (i+1)); o.value = f.id; select.append(o); });
        select.value = available[0].id;
        form.append(label, select);
      }
      const label = node("label", "", "Kertakoodi");
      const input = node("input", "sb-mfa-code"); input.id = "sb-mfa-code"; label.htmlFor = input.id;
      input.type = "text"; input.inputMode = "numeric"; input.autocomplete = "one-time-code"; input.maxLength = 6; input.required = true; input.pattern = "[0-9]{6}"; input.placeholder = "000000";
      input.addEventListener("input", () => { input.value = input.value.replace(/[^0-9]/g, "").slice(0,6); });
      const error = node("p", "sb-mfa-error"); error.setAttribute("role", "alert"); error.hidden = true;
      const actions = node("div", "sb-mfa-actions");
      const cancel = button("Peruuta"); cancel.onclick = () => finish(null);
      const submit = button("Vahvista", "sb-mfa-primary"); submit.type = "submit";
      actions.append(cancel, submit); form.append(label, input, error, actions); body.append(form);
      form.onsubmit = async e => {
        e.preventDefault();
        if (submit.disabled || !/^[0-9]{6}$/.test(input.value)) return;
        const code = input.value;
        input.value = ""; error.hidden = true; submit.disabled = cancel.disabled = input.disabled = true; if(select) select.disabled = true;
        setBusy(true); submit.textContent = "Vahvistetaan…";
        try {
          await checked(client.auth.mfa.challengeAndVerify({ factorId: select?.value || available[0].id, code }));
          finish(await getAal2Session(client));
        } catch (e) {
          error.textContent = "Vahvistus ei onnistunut. Tarkista sovelluksen uusin koodi ja yritä uudelleen.";
          error.hidden = false;
        } finally {
          setBusy(false); submit.disabled = cancel.disabled = input.disabled = false; if(select) select.disabled = false;
          submit.textContent = "Vahvista"; if(form.isConnected) input.focus();
        }
      };
    });
  }
  async function ensure(client, session) {
    if (!session) throw Error("Kirjautuminen ei onnistunut.");
    try {
      const level = await assurance(client);
      if (level.currentLevel === "aal2" || level.nextLevel !== "aal2") return session;
      const options = verified(await factors(client));
      if (!options.length) throw Error("Authenticator-tunnistinta ei löytynyt.");
      const result = await codePrompt(client, options, null);
      if (!result) throw Error("Tunnistautuminen peruutettiin.");
      return result;
    } catch (e) {
      await client.auth.signOut({scope:"local"}).catch(() => {});
      throw e;
    }
  }
  async function cleanupUnverified(client, id) {
    if (!id) return;
    try {
      const current = await factors(client);
      // A response may be lost after successful verification; never remove a verified factor.
      if ((current.all || []).some(f => f.id === id && f.status === "unverified")) {
        await checked(client.auth.mfa.unenroll({factorId:id}));
      }
    } catch (_) { /* A cancelled unverified factor does not activate MFA. */ }
  }
  async function manage(client) {
    const existing = verified(await factors(client));
    const choice = await promptChoice("Tietoturva", existing.length
      ? "Authenticator on käytössä. Voit lisätä varatunnistimen tai poistaa valitun tunnistimen."
      : "Kokeile kaksivaiheista tunnistautumista omalla tililläsi. Se pyytää jatkossa kertakoodin hallintapaneeliin ja myyntiraportteihin kirjautuessa. Vahvistaminen voi kirjata muut istunnot ulos. Säilytä pääsy Authenticatoriin.",
      existing, existing.length
        ? [{ action:"remove", label:"Poista valittu", kind:"sb-mfa-danger" }, {action:"add", label:"Lisää varatunnistin"}]
        : [{action:"add", label:"Ota käyttöön"}]);
    if (!choice) return null;
    if (choice.action === "remove") {
      const confirmation = await promptChoice("Poista tunnistin?", "Valitun tunnistimen poistaminen estää sen koodien käytön. Viimeisen tunnistimen poistaminen palauttaa tässä kokeilussa salasanakirjautumisen.", [], [{action:"confirm",label:"Poista tunnistin",kind:"sb-mfa-danger"}]);
      if (!confirmation) return null;
      await getAal2Session(client);
      await checked(client.auth.mfa.unenroll({factorId:choice.factorId}));
      const newSession = (await checked(client.auth.refreshSession()))?.session;
      if (!newSession) throw Error("Tunnistin poistettiin. Kirjaudu uudelleen.");
      return { session:newSession, message:"Tunnistin poistettu." };
    }
    const enrollment = await checked(client.auth.mfa.enroll({factorType:"totp", issuer:"SiNG BOX", friendlyName:"SiNG BOX "+ new Date().toISOString().slice(0,19).replace("T"," ") + " UTC"}));
    let result;
    try { result = await codePrompt(client, [enrollment], enrollment); }
    finally { if (!result) await cleanupUnverified(client, enrollment.id); }
    return result ? { session:result, message:"Authenticator vahvistettu! Voit nyt kokeilla kirjautumista uudessa ikkunassa." } : null;
  }
  window.SingboxMFA = Object.freeze({ ensure, manage });
})();