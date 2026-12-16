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
  // ISO 8601: viikko alkaa maanantaina, viikko 1 sisältää vuoden
  // ensimmäisen torstain. UTC-laskenta välttää kesäajan vaikutukset.
  function isoWeek(iso){
    const date=new Date(iso+"T00:00:00Z");
    if(Number.isNaN(date.getTime()))return null;
    date.setUTCDate(date.getUTCDate()+4-(date.getUTCDay()||7));
    const year=date.getUTCFullYear(),jan1=new Date(Date.UTC(year,0,1));
    return {year,week:Math.ceil(((date-jan1)/86400000+1)/7)};
  }
  function periodLabel(start,end){
    const dates=formatDate(start)+" – "+formatDate(end),first=isoWeek(start),last=isoWeek(end);
    if(!first||!last)return dates;
    const week=first.year===last.year&&first.week===last.week?String(first.week):first.week+"–"+last.week;
    return dates+" (vko "+week+")";
  }
  // Suomen sunnuntait, kirkolliset juhlapäivät, itsenäisyys- ja vapunpäivä.
  // Vain kalenterimerkintä, ei työehtosopimuksen mukaista palkanlaskentaa.
  const holidayYears=new Map();
  function finnishHoliday(iso){
    const d=new Date(iso+"T00:00:00Z");
    if(Number.isNaN(d.getTime()))return "";
    const y=d.getUTCFullYear();
    if(!holidayYears.has(y)){
      const map=new Map(),add=(date,name)=>map.set(date.toISOString().slice(0,10),name);
      for(const [m,day,name] of [[1,1,"Uudenvuodenpäivä"],[1,6,"Loppiainen"],[5,1,"Vapunpäivä"],[12,6,"Itsenäisyyspäivä"],[12,25,"Joulupäivä"],[12,26,"Tapaninpäivä"]])add(new Date(Date.UTC(y,m-1,day)),name);
      // Gregorian Easter (Meeus/Jones/Butcher).
      const a=y%19,b=Math.floor(y/100),c=y%100,e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-Math.floor(b/4)-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),month=Math.floor((h+l-7*m+114)/31),day=(h+l-7*m+114)%31+1;
      for(const [offset,name] of [[-2,"Pitkäperjantai"],[0,"Pääsiäispäivä"],[1,"2. pääsiäispäivä"],[39,"Helatorstai"],[49,"Helluntai"]])add(new Date(Date.UTC(y,month-1,day+offset)),name);
      for(const [month,day,name] of [[5,20,"Juhannuspäivä"],[9,31,"Pyhäinpäivä"]]){
        const x=new Date(Date.UTC(y,month,day));x.setUTCDate(x.getUTCDate()+(6-x.getUTCDay()+7)%7);add(x,name);
      }
      holidayYears.set(y,map);
    }
    return holidayYears.get(y).get(iso)||(d.getUTCDay()===0?"Sunnuntai":"");
  }
  window.SingboxDateTime=Object.freeze({formatDate,formatDateTime,parseDate,parseTime,parseDateTime,isoWeek,periodLabel,finnishHoliday});
})();
