"use strict";
/* Dane demo: fikcyjne konta, ten sam format co prawdziwy eksport */
function demoExport(){
  const year = new Date().getFullYear(), now = new Date(), end = now.getFullYear() === year ? now : new Date(year,11,31);
  const rnd = (a,b) => a + Math.random()*(b-a), ri = (a,b) => Math.floor(rnd(a,b+1)), pickA = a => a[ri(0,a.length-1)];
  const hourW = [5,3,2,1,.5,.3,.5,1.5,2,1.5,1.5,2,3,2.5,2,2,2.5,3,3.5,4.5,6,7.5,8,7], hw = hourW.reduce((a,b)=>a+b);
  const randHour = () => { let r = Math.random()*hw; for (let i=0;i<24;i++) if ((r -= hourW[i]) <= 0) return i; return 22; };
  const ts = (d, h) => new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), h, ri(0,59), ri(0,59))).toISOString().slice(0,19).replace('T',' ');
  const CR = [
    ['kuchnia.u.zosi','Zosia gotuje',14,['ramen w 15 minut #food #przepis #fyp','najlepsze pierogi babci #jedzenie #cooking']],
    ['memy.z.osiedla','Memy z Osiedla',11,['POV: poniedziałek #humor #memy #fyp','kiedy mama woła na obiad #funny #relatable']],
    ['kot.mruczek.official','Mruczek',9,['on znowu to zrobił #cat #kot #catsoftiktok','poranna rutyna kota #koty #funny']],
    ['patryk.lifts','Patryk',7,['plecy w 4 ćwiczeniach #gym #trening','dzień 200 na redukcji #fitness #gymtok']],
    ['ciekawostki.co.dzien','Ciekawostki',6,['czy wiesz, że ośmiornice mają 3 serca? #ciekawostki #nauka','historia, której nie uczą w szkole #historia #learnontiktok']],
    ['olek.gra','Olek Gra',5,['clutch 1v4 #gaming #cs2','nowy sezon wyjaśniony #fortnite #gamer']],
    ['marta.glow','Marta',4,['grwm na wesele #grwm #makeup','skincare za 50 zł #skincare #beauty']],
    ['street.kuchnia','Street Kuchnia',3,['najlepszy burger w mieście? #food #foodtok','tester street foodu #foodie']],
  ];
  const tot = CR.reduce((a,c)=>a+c[2],0) + 30;
  const metaFor = () => { let r = Math.random()*tot; for (const x of CR){ if ((r -= x[2]) <= 0) return {u:x[0], n:x[1], t:pickA(x[3]), th:''}; }
    return {u:'losowy.tworca'+ri(1,400), n:'', t:pickA(['#fyp #viral','nie uwierzysz #funny #fyp','mój pies #dog #dogsoftiktok','outfit na jesień #ootd #fashion','koncert! #music #koncert','skills #football #sport']), th:''}; };
  const watch = [], likes = [], favs = [];
  for (let d = new Date(year,0,1); d <= end; d.setDate(d.getDate()+1)){
    if (Math.random() < .06) continue;
    const season = 1 + .5*Math.sin((d.getMonth()-3)/12*Math.PI*2) + (d.getDay()===0||d.getDay()===6 ? .4 : 0);
    // realistyczne sesje: kilka posiedzeń dziennie, kilkanaście–kilkaset filmów z rzędu
    const sessions = ri(1, 4);
    for (let k = 0; k < sessions; k++){
      let n = Math.round(rnd(8, 45) * season); if (Math.random() < .015) n *= 4;
      let t = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), randHour(), ri(0,59), ri(0,59));
      for (let i = 0; i < n; i++){
        const stamp = new Date(t).toISOString().slice(0,19).replace('T',' '), link = `https://www.tiktokv.com/share/video/${7000000000000000000 + ri(0, 4e14)}/`;
        watch.push({Date:stamp, Link:link});
        if (Math.random() < .09) likes.push({Date:stamp, Link:link});
        if (Math.random() < .008) favs.push({Date:stamp, Link:link});
        // większość filmów przewijana po kilku–kilkunastu sekundach, część oglądana do końca
        t += 1000 * (Math.random() < .75 ? rnd(3, 22) : rnd(25, 95)) + (Math.random() < .02 ? rnd(60, 240) * 1000 : 0);
      }
    }
  }
  const dates = n => Array.from({length:n}, () => ({Date: ts(new Date(year, ri(0,end.getMonth()), ri(1,28)), randHour())}));
  const terms = ['przepis na ramen','outfit inspo','gym motivation','matura 2026','śmieszne koty','skincare routine','fortnite','latte art','pierogi','koty'];
  const comments = ['hahaha to ja 😭😭','POV ja w poniedziałek 💀','najlepsze 🔥🔥','gdzie można to kupić?','nie mogę 😂','to jest tak prawdziwe 😭','czekam na część 2!!','ktoś jeszcze to ogląda w nocy? 😴','legenda 🔥','obsesja 😍'];
  const friends = [['ola.k',520,.58],['kuba_zx',300,.45],['majka.m',210,.4],['bartek99',90,.5]];
  const json = {
    Profile: {"Profile Information": {ProfileMap: {userName:'demo.scroller'}}},
    Activity: {
      "Video Browsing History": {VideoList: watch},
      "Like List": {ItemFavoriteList: likes},
      "Favorite Videos": {FavoriteVideoList: favs},
      "Search History": {SearchList: Array.from({length:420}, () => ({Date: dates(1)[0].Date, SearchTerm: terms[Math.floor(Math.pow(Math.random(),2)*terms.length)]}))},
      "Share History": {ShareHistoryList: dates(160).map(x => ({...x, Method:'chat'}))},
      "Following List": {Following: dates(74).map(x => ({...x, UserName:'konto'+ri(1,999)})).concat(['kuchnia.u.zosi','patryk.lifts'].map(u => ({Date: ts(new Date(year,1,3), 12), UserName:u})))},
      "Follower List": {FansList: dates(31).map(x => ({...x, UserName:'fan'+ri(1,999)}))},
    },
    Comment: {Comments: {CommentsList: dates(140).map(x => ({date:x.Date, comment:pickA(comments)}))}},
    "Direct Messages": {"Chat History": {ChatHistory: Object.fromEntries(friends.map(([f,n,mine]) => [`Chat History with ${f}:`, dates(n).map(x => ({
      ...x, From: Math.random() < mine ? 'demo.scroller' : f,
      Content: Math.random() < .3 ? `https://www.tiktokv.com/share/video/${7000000000000000000 + ri(0,1e9)}/` : pickA(['hahaha 😭','widziałaś to?','💀💀','dobra idę spać','jutro?','😭😭😭','nie no 😂'])}))]))}},
    Video: {Videos: {VideoList: dates(12).map(x => ({...x, Link:'https://www.tiktokv.com/share/video/1234567/', Likes:String(ri(5,900))}))}},
  };
  return {json, metaFor};
}
