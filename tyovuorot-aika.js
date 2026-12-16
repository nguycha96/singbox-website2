(() => {
  "use strict";
  // Näyttö ja syöttö ovat aina suomalaisia selaimen kielestä riippumatta.
  // Palvelimen kanssa käytetään edelleen ISO-päivämääriä ja 24 h -kellonaikaa.
  const pad=n=>String(n).padStart(2,"0");
  const formatDate=iso=>iso?String(iso).split("-").reverse().join("."):"";
  const formatDateTime=iso=>iso?formatDate(iso.slice(0,10))+" "+iso.slice(11,16):"";
  function parseDate(value){
    const m=/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(String(value).trim());
    if(!m)return null;
    const [,d,mn,y]=m,day=Number(d),month=Number(mn),year=Number(y);
    if(year<1000||year>9999||month<1||month>12||day<1||day>31)return null;
    const iso=y+"-"+pad(month)+"-"+pad(day),check=new Date(iso+"T00:00:00Z");
    return !Number.isNaN(check.getTime())&&check.toISOString().slice(0,10)===iso?iso:null;
  }
  function parseTime(value){
    const s=String(value).trim();
    // Piste ja 3–4 numeron syöttö toimivat myös puhelimen numeronäppäimistöllä.
    const m=/^(\d{1,2})[:.](\d{2})$/.exec(s)||/^(\d{1,2})(\d{2})$/.exec(s);
    if(!m||Number(m[1])>23||Number(m[2])>59)return null;
    return pad(Number(m[1]))+":"+m[2];
  }
  function parseDateTime(value){
    const m=/^(\d{1,2}\.\d{1,2}\.\d{4})\s+(.+)$/.exec(String(value).trim());
    if(!m)return null;
    const d=parseDate(m[1]),t=parseTime(m[2]);
    return d&&t?d+"T"+t:null;
  }
  window.SingboxDateTime=Object.freeze({formatDate,formatDateTime,parseDate,parseTime,parseDateTime});
})();
