/* SIE Sprint. Runs as a web page, an installed web app, or inside a Capacitor iOS/Android shell. */
(function(){
"use strict";
const VERSION="1.0";
const S=window.SECTIONS,T=window.TOPICS,G=window.GLOSSARY;
const topicOf=id=>T.find(t=>t.id===id);
const secOf=id=>S.find(s=>s.id===id);
const Q=window.QUESTIONS.map((r,i)=>({id:i,t:r[0],sec:topicOf(r[0]).sec,q:r[1],opts:r[2],why:r[3]}));
const $=(s,r)=>(r||document).querySelector(s);
const $$=(s,r)=>Array.from((r||document).querySelectorAll(s));
const app=$("#app");
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const pct=(a,b)=>b?Math.round(a/b*100):0;

/* ---------- native bridge (Capacitor), safe no-ops on the web ---------- */
const Cap=window.Capacitor;
const isNative=!!(Cap&&Cap.isNativePlatform&&Cap.isNativePlatform());
const native=(plugin,method,opts)=>isNative&&Cap.nativePromise?Cap.nativePromise(plugin,method,opts||{}).catch(()=>null):Promise.resolve(null);
function haptic(kind){if(!isNative||!store.settings.haptics)return;if(kind==="ok")native("Haptics","notification",{type:"SUCCESS"});else if(kind==="no")native("Haptics","notification",{type:"ERROR"});else native("Haptics","impact",{style:"LIGHT"})}
async function setReminder(hhmm){
 if(!isNative)return false;
 await native("LocalNotifications","cancel",{notifications:[{id:1}]});
 if(!hhmm)return true;
 const p=await native("LocalNotifications","requestPermissions");
 if(!p||p.display!=="granted")return false;
 const [h,m]=hhmm.split(":").map(Number);
 await native("LocalNotifications","schedule",{notifications:[{id:1,title:"SIE Sprint",body:"Ten questions keeps your streak alive. It takes about ten minutes.",schedule:{on:{hour:h,minute:m},allowWhileIdle:true}}]});
 return true;
}

/* ---------- storage ---------- */
const KEY="siesprint-v1";
const defaults=()=>({v:1,q:{},read:{},cards:{},mocks:[],days:{},reviewed:0,examDate:"",onboarded:false,settings:{theme:"system",size:"m",haptics:true,remind:""},ts:0});
let store=defaults();
try{const s=JSON.parse(localStorage.getItem(KEY)||"null");if(s&&s.v===1){store=Object.assign(defaults(),s);store.settings=Object.assign(defaults().settings,s.settings||{});if(!s.onboarded&&Object.keys(s.q||{}).length)store.onboarded=true}}catch(e){}
function save(){store.ts=Date.now();const json=JSON.stringify(store);try{localStorage.setItem(KEY,json)}catch(e){}if(isNative)native("Preferences","set",{key:KEY,value:json})}
async function nativeLoad(){if(!isNative)return;const r=await native("Preferences","get",{key:KEY});if(r&&r.value){try{const s=JSON.parse(r.value);if(s&&s.v===1&&(s.ts||0)>(store.ts||0)){store=Object.assign(defaults(),s);store.settings=Object.assign(defaults().settings,s.settings||{});applySettings();render()}}catch(e){}}}
const dayKey=d=>{d=d||new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
function markDay(){store.days[dayKey()]=1}
function streak(){let n=0,d=new Date();if(!store.days[dayKey(d)])d.setDate(d.getDate()-1);while(store.days[dayKey(d)]){n++;d.setDate(d.getDate()-1)}return n}
function daysToExam(){if(!store.examDate)return null;const [y,m,dd]=store.examDate.split("-").map(Number);const ex=new Date(y,m-1,dd),now=new Date();now.setHours(0,0,0,0);return Math.round((ex-now)/864e5)}

/* ---------- glossary linking ---------- */
const NOLINK=new Set("firm firms agent principal long short write writes writing covered naked offer rep reps statements index basis material zero zeros common complaint complaints conflicts entertainment outstanding inverted assigned assigns called stop rights share shares stock stocks security securities bond bonds fund funds option options investor investors rates trust trusts estate settle settles institution institutions recommend recommending recommendation recommendations suitable unsuitable liquid accredited municipal agency exchange exchanges equity equities split splits long-term short-term ask bp go".split(" "));
const LMAP=new Map(),alts=[];
G.forEach((g,i)=>{const names=(/[()]/.test(g[0])&&!/^\d/.test(g[0])?[]:[g[0]]).concat(g[1]||[]);
 names.forEach(n=>{const low=n.toLowerCase();if(NOLINK.has(low)||LMAP.has(low))return;
  const letters=n.replace(/[^A-Za-z]/g,"");const cs=letters.length>=2&&letters===letters.toUpperCase();
  LMAP.set(low,{i,cs,n});alts.push({n,cs})})});
alts.sort((a,b)=>b.n.length-a.n.length);
const reEsc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
const LRE=new RegExp("(?<![A-Za-z0-9])("+alts.map(a=>reEsc(a.n)+(a.cs||!/[a-z]$/i.test(a.n)?"":"s?")).join("|")+")(?![A-Za-z0-9])","gi");
function lookup(w){const low=w.toLowerCase();let e=LMAP.get(low);if(!e&&/s$/.test(low))e=LMAP.get(low.slice(0,-1));if(!e)return null;if(e.cs&&w!==e.n&&w!==e.n+"s")return null;return e}
function linkify(text,seen,exclude){
 text=String(text);let out="",last=0,m;LRE.lastIndex=0;
 while((m=LRE.exec(text))){const w=m[0],e=lookup(w);
  if(!e||e.i===exclude||(seen&&seen.has(e.i)))continue;
  out+=esc(text.slice(last,m.index))+'<span class="term" role="button" tabindex="0" data-g="'+e.i+'">'+esc(w)+"</span>";
  last=m.index+w.length;if(seen)seen.add(e.i)}
 return out+esc(text.slice(last));
}
function termsIn(text){const ids=new Set();let m;LRE.lastIndex=0;while((m=LRE.exec(text))){const e=lookup(m[0]);if(e)ids.add(e.i)}return ids}
const topicText=t=>[t.title,t.big,...t.pts.map(p=>p[1]+" "+p[2]),t.ex,t.trap].join(" ");

/* ---------- progress ---------- */
const stat=id=>store.q[id];
const mastered=id=>{const s=stat(id);return !!(s&&s.last&&!s.guess)};
const isWeak=id=>{const s=stat(id);return !!(s&&(!s.last||s.guess))};
const weakIds=()=>Q.filter(q=>isWeak(q.id)).map(q=>q.id);
function topicProg(tid){const qs=Q.filter(q=>q.t===tid);return {n:qs.length,m:qs.filter(q=>mastered(q.id)).length,tried:qs.filter(q=>stat(q.id)).length}}
function secProg(sid){const qs=Q.filter(q=>q.sec===sid);let a=0,sc=0;qs.forEach(q=>{const s=stat(q.id);if(s){a++;sc+=s.last?(s.guess?.5:1):0}});return {n:qs.length,a,acc:a?sc/a:0,m:qs.filter(q=>mastered(q.id)).length}}
function readiness(){let w=0,est=0,answered=0;S.forEach(s=>{const p=secProg(s.id);answered+=p.a;if(p.a){w+=s.weight;est+=s.weight*p.acc}});return {answered,est:w?Math.round(est/w*100):null}}
const fmtH=m=>m>=60?Math.floor(m/60)+"h"+(m%60>=5?" "+Math.round(m%60)+"m":""):Math.max(0,Math.round(m))+"m";
function plan(){
 const tried=Q.filter(q=>stat(q.id)).length,ans=Object.keys(store.q).length,wk=weakIds().length;
 const P=[
  {key:"Learn",name:"Learn every lesson",note:T.length+" lessons, looking up words you don't know",mins:Math.round(T.reduce((a,t)=>a+t.mins,0)*1.3),done:T.filter(t=>store.read[t.id]).length/T.length,href:"#learn"},
  {key:"Practice",name:"Practice every topic",note:Q.length+" questions with explanations",mins:Q.length,done:tried/Q.length,href:"#practice"},
  {key:"Fix",name:"Fix your weak spots",note:"Redo every miss and guess until it sticks",mins:120,done:ans?Math.max(0,(ans-wk)/ans)*Math.min(1,tried/Q.length):0,href:"#practice"},
  {key:"Mocks",name:"Two full mock exams",note:"105 minutes each, plus reviewing misses",mins:300,done:Math.min(1,store.mocks.length/2),href:"#practice"},
  {key:"Review",name:"Final review",note:"Every must-know point, the night before",mins:60,done:store.reviewed?1:0,href:"#review"}];
 const total=P.reduce((a,p)=>a+p.mins,0),left=P.reduce((a,p)=>a+p.mins*(1-p.done),0);
 const cur=Math.max(0,P.findIndex(p=>p.done<1));
 return {P,total,left:Math.round(left),cur:P.every(p=>p.done>=1)?5:cur};
}
function nextAction(){
 const pending=T.find(t=>store.read[t.id]&&topicProg(t.id).tried===0);
 if(pending)return {label:"Practice "+pending.title,quiz:"t:"+pending.id};
 const unread=T.find(t=>!store.read[t.id]);
 if(unread)return {label:(Object.keys(store.read).length?"Next lesson":"Start lesson 1"),sub:unread.title,href:"#lesson-"+unread.id};
 if(Q.some(q=>!stat(q.id)))return {label:"Quick 10",sub:"New questions",quiz:"quick"};
 if(weakIds().length)return {label:"Fix weak spots",sub:weakIds().length+" to clear",quiz:"weak"};
 if(store.mocks.length<2)return {label:"Take a mock exam",sub:"75 questions, timed",quiz:"mock"};
 if(!store.reviewed)return {label:"Final review",href:"#review"};
 return {label:"Another mock",quiz:"mock"};
}

/* ---------- icons ---------- */
const sv=p=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+p+"</svg>";
const IC={
 bolt:sv('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'),
 warn:sv('<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>'),
 clock:sv('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
 list:sv('<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>'),
 cards:sv('<rect x="3" y="6" width="14" height="14" rx="2"/><path d="M7 3h12a2 2 0 0 1 2 2v12"/>'),
 shuffle:sv('<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>'),
 gear:sv('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
 chat:sv('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.8A8 8 0 1 1 21 12z"/>'),
 chev:'<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>',
 back:sv('<path d="m15 18-6-6 6-6"/>').replace('stroke-width="2"','stroke-width="2.4"'),
 flame:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2c1 3.5 5 5.6 5 10.5A5 5 0 0 1 7 12.6c0-2 .9-3.4 2.1-4.6.2 1.6 1 2.6 2 3C11 8.3 11.3 5 12 2z"/></svg>',
 book:sv('<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/>'),
 target:sv('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>'),
 aa:sv('<path d="M4 19 9 5l5 14"/><path d="M6 14h6"/>'),
 wifi:sv('<path d="M2 2l20 20"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M5 12.9a10 10 0 0 1 5.2-2.8"/><path d="M12 20h.01"/>'),
 send:sv('<path d="M5 12h14M13 6l6 6-6 6"/>'),
 shield:sv('<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/>'),
 cal:sv('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
 bell:sv('<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>'),
 info:sv('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'),
 trash:sv('<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>')
};
const LOGO='<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#2D5BFF"/><path d="M7 21.5 13 15l4 4 8-9" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 10h5v5" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const LVL={must:"Tested often",learn:"Good to know",low:"Skim"};
const row=(o)=>`<${o.href?'a href="'+o.href+'"':"button"} class="ri" ${o.attr||""}>${o.ic?`<span class="ic">${o.ic}</span>`:""}${o.num||""}<span class="tx"><b>${o.b}</b>${o.s?`<small>${o.s}</small>`:""}</span>${o.end!=null?`<span class="end">${o.end}</span>`:""}${o.nochev?"":IC.chev}</${o.href?"a":"button"}>`;

/* ---------- settings ---------- */
let themeSet=false;
function applySettings(){const r=document.documentElement,s=store.settings;
 if(s.theme==="light"||s.theme==="dark"){r.setAttribute("data-theme",s.theme);themeSet=true}else if(themeSet){r.removeAttribute("data-theme");themeSet=false}
 if(s.size==="m")r.removeAttribute("data-size");else r.setAttribute("data-size",s.size)}

/* ---------- router ---------- */
let run=null,timer=null,flash=null,wordsFilter="",onbStep=0;
function setNav(tab,hide){$("#nav").classList.toggle("hide",!!hide);$$("#nav a").forEach(a=>{if(a.dataset.tab===tab)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current")})}
function go(h){if(location.hash==="#"+h)render();else location.hash=h}
function render(){
 clearInterval(timer);closeSheet();
 const h=(location.hash||"#home").slice(1);
 if(!store.onboarded&&h!=="privacy")return welcomeView();
 if(h.startsWith("lesson-")&&topicOf(h.slice(7)))return lessonView(h.slice(7));
 const V={quiz:()=>run?quizView():practiceView(),results:()=>run&&run.done?resultsView():practiceView(),review:reviewView,flash:flashView,learn:learnView,practice:practiceView,words:wordsView,ask:askView,settings:settingsView,privacy:privacyView};
 return (V[h]||homeView)();
}
window.addEventListener("hashchange",()=>{render();window.scrollTo(0,0)});

/* ---------- onboarding ---------- */
function welcomeView(){
 setNav("home",true);
 const steps=isNative?3:2,dots=`<div class="dots">${Array.from({length:steps},(_,k)=>`<i class="${k===onbStep?"on":""}"></i>`).join("")}</div>`;
 if(onbStep===0){app.innerHTML=`<div class="onb"><div class="mark">${LOGO}</div><h1>Pass the SIE without the textbook.</h1><p class="muted" style="font-size:1.08rem;margin:0">Free prep built from FINRA's exam outline, written for people starting from zero.</p>
  <ul><li><span class="ic">${IC.book}</span><span><b>${T.length} short lessons</b><br><span class="muted small">Only what the exam covers, in plain English.</span></span></li>
  <li><span class="ic">${IC.aa}</span><span><b>Tap any underlined word</b><br><span class="muted small">Get a simple definition without leaving the page.</span></span></li>
  <li><span class="ic">${IC.target}</span><span><b>${Q.length} practice questions and timed mock exams</b><br><span class="muted small">Written to match the real exam's style.</span></span></li>
  <li><span class="ic">${IC.shield}</span><span><b>Free, offline, no account</b><br><span class="muted small">Your progress stays on your phone.</span></span></li></ul>
  ${dots}<button class="btn block" data-onb="next">Get started</button></div>`;return}
 if(onbStep===1){app.innerHTML=`<div class="onb"><h1>When's your exam?</h1><p class="muted" style="margin:0">The full plan takes about ${Math.round(plan().total/60)} hours. Add your date and you'll get a daily target.</p>
  <input class="field" style="font-size:1.1rem;padding:14px;min-height:54px;background:var(--surface)" type="date" id="onbdate" aria-label="Exam date" value="${esc(store.examDate)}">
  ${dots}<button class="btn block" data-onb="date">Continue</button><button class="btn ghost block" data-onb="skipdate">I haven't booked it yet</button></div>`;return}
 app.innerHTML=`<div class="onb"><h1>Want a daily nudge?</h1><p class="muted" style="margin:0">A short reminder at the same time each day. You can change it anytime in Settings.</p>
  <input class="field" style="font-size:1.1rem;padding:14px;min-height:54px;background:var(--surface)" type="time" id="onbtime" value="19:00" aria-label="Reminder time">
  ${dots}<button class="btn block" data-onb="remind">Remind me</button><button class="btn ghost block" data-onb="done">Not now</button></div>`;
}
async function onbAction(a){
 if(a==="next"){onbStep=1;return welcomeView()}
 if(a==="date"){const v=$("#onbdate").value;store.examDate=v||"";save()}
 if(a==="date"||a==="skipdate"){if(isNative){onbStep=2;return welcomeView()}a="done"}
 if(a==="remind"){const t=$("#onbtime").value||"19:00";const ok=await setReminder(t);if(ok)store.settings.remind=t}
 store.onboarded=true;save();onbStep=0;go("home");
}

/* ---------- today ---------- */
function ringSVG(v,size){const r=40,c=2*Math.PI*r,f=v==null?0:Math.max(0,Math.min(100,v));
 return `<svg viewBox="0 0 92 92" aria-hidden="true"><circle cx="46" cy="46" r="${r}" fill="none" stroke="var(--surface2)" stroke-width="9"/><circle cx="46" cy="46" r="${r}" fill="none" stroke="${f>=70?"var(--good)":"var(--brand)"}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${c*f/100} ${c}"/><circle cx="46" cy="46" r="${r+7}" fill="none" stroke="var(--mute)" stroke-width="2" stroke-dasharray="2 ${2*Math.PI*(r+7)}" stroke-dashoffset="${-2*Math.PI*(r+7)*.7}"/></svg>`}
function homeView(){
 setNav("home");
 const pl=plan(),r=readiness(),wk=weakIds().length,st=streak(),dte=daysToExam(),na=nextAction();
 const doneFrac=(pl.total-pl.left)/pl.total;
 let big,lab;
 if(dte!=null&&dte>0){lab="Exam in";big=`${dte}<small>${dte===1?"day":"days"}</small>`}
 else if(dte===0){lab="Exam day";big="Today<small>you've got this</small>"}
 else{lab="Plan left";big=`${Math.round(pl.left/60*10)/10}<small>of ~${Math.round(pl.total/60)} hours</small>`}
 const perDay=dte&&dte>0?Math.max(15,Math.ceil(pl.left/dte/5)*5):null;
 const todayLine=dte!=null&&dte<0?`<b>Exam date has passed</b>Update it in Settings`:perDay?`<b>About ${fmtH(perDay)} today</b>${store.days[dayKey()]?"You've studied today":"to stay on pace"}`:`<b>${fmtH(pl.left)} of studying left</b><a href="#settings" style="color:var(--hero-mute)">Add your exam date</a>`;
 app.innerHTML=`<div class="bar-top"><div class="brand">${LOGO}SIE Sprint</div><a class="round" href="#settings" aria-label="Settings">${IC.gear}</a></div>
 <section class="hero" style="margin-top:8px"><div class="row"><div><div class="lab">${lab}</div><div class="big">${big}</div></div>${st?`<span class="streak">${IC.flame}${st}-day streak</span>`:""}</div>
  <div class="track" aria-label="Study plan progress"><div class="lane"><i style="width:${Math.round(doneFrac*100)}%"></i></div><ol>${pl.P.map((p,k)=>`<li class="${p.done>=1?"done":""} ${k===pl.cur?"cur":""}">${p.key}</li>`).join("")}</ol></div>
  <div class="today"><div class="t">${todayLine}</div></div>
  ${(()=>{const inner=`<span style="display:grid;text-align:left;min-width:0"><span>${esc(na.label)}</span>${na.sub?`<small style="font-weight:500;opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(na.sub)}</small>`:""}</span><span style="margin-left:auto">${IC.chev.replace('class="chev"','style="width:18px;height:18px"')}</span>`;return na.quiz?`<button class="btn block" style="margin-top:14px;justify-content:flex-start" data-quiz="${na.quiz}">${inner}</button>`:`<a class="btn block" style="margin-top:14px;justify-content:flex-start" href="${na.href}">${inner}</a>`})()}</section>
 <div class="ghead"><b>Where you stand</b><span>Pass line 70%</span></div>
 <div class="group standing"><div class="ring">${ringSVG(r.answered>=15?r.est:0)}<div class="v"><div>${r.answered>=15?r.est+"%":"–"}<small>estimate</small></div></div></div>
  <div class="secbars">${r.answered<15?`<p class="small muted" style="margin:0">Answer ${15-r.answered} more question${15-r.answered===1?"":"s"} to see your estimated score. Guesses count as half right.</p>`:S.map(s=>{const p=secProg(s.id);return `<div class="r"><span>${s.short}</span><div class="meter"><i style="width:${Math.round(p.acc*100)}%;background:var(${p.a?p.acc>=.7?"--good":"--brand":"--surface2"})"></i></div><span>${p.a?Math.round(p.acc*100)+"%":"–"}</span></div>`}).join("")}</div></div>
 <div class="ghead"><b>Practice</b></div>
 <div class="group">${row({ic:IC.bolt,b:"Quick 10",s:"New questions first, plus a few weak ones",attr:'data-quiz="quick"'})}${row({ic:IC.warn,b:"Weak spots",s:wk?"Misses and guesses to clear":"Nothing to fix yet",end:wk||"",attr:'data-quiz="weak" '+(wk?"":"disabled")})}${row({ic:IC.clock,b:"Full mock exam",s:"75 questions, 1 hour 45 minutes",end:store.mocks.length?store.mocks[store.mocks.length-1].score+"%":"",attr:'data-quiz="mock"'})}${row({ic:IC.cards,b:"Flashcards",s:"Key terms, weakest first",attr:'data-flash="all"'})}${row({ic:IC.list,b:"Final review",s:"Every must-know point on one page",href:"#review"})}</div>
 <div class="ghead"><b>Study plan</b><span>about ${Math.round(pl.total/60)} hours</span></div>
 <div class="group">${pl.P.map((p,k)=>`<a class="ri" href="${p.href}"><span class="num ${p.done>=1?"done":k===pl.cur?"read":""}">${p.done>=1?"✓":k+1}</span><span class="tx"><b>${p.name}</b><small>${p.note}</small><span class="meter" style="margin-top:7px;display:block"><i style="width:${Math.round(p.done*100)}%;${p.done>=1?"background:var(--good)":""}"></i></span></span><span class="end">${fmtH(p.mins)}</span></a>`).join("")}</div>
 <footer class="legal">Unofficial study tool. Not affiliated with or endorsed by FINRA. Lessons and questions are original, based on FINRA's public SIE content outline.</footer>`;
}

/* ---------- learn ---------- */
function learnView(){
 setNav("learn");
 const pl=plan();
 app.innerHTML=`<h1 class="title" style="margin-top:14px">Learn</h1><p class="muted" style="margin:0 6px">${T.length} lessons in exam order. About ${Math.round(pl.P[0].mins/60)} hours of reading, step one of the ${Math.round(pl.total/60)}-hour plan. Practice each topic right after you read it.</p>
 <div class="group" style="margin-top:16px">${row({ic:IC.list,b:"Final review",s:"Every must-know point and exam trap",href:"#review"})}</div>
 ${S.map(s=>`<div class="ghead"><b>${esc(s.name)}</b><span>${s.weight}% of exam</span></div><div class="group">${T.filter(t=>t.sec===s.id).map((t,i)=>{const p=topicProg(t.id),done=p.n&&p.m/p.n>=.8,rd=store.read[t.id];
  return row({href:"#lesson-"+t.id,num:`<span class="num ${done?"done":rd?"read":""}">${done?"✓":i+1}</span>`,b:esc(t.title),s:`${t.mins} min · ${p.m} of ${p.n} mastered`})}).join("")}</div>`).join("")}`;
}
function lessonView(id){
 setNav("learn");
 const t=topicOf(id),s=secOf(t.sec),i=T.indexOf(t),prev=T[i-1],next=T[i+1],seen=new Set();
 const bigH=linkify(t.big,seen);
 const ptsH=t.pts.map(p=>`<li><span class="lvl ${p[0]}">${LVL[p[0]]}</span><span class="h">${linkify(p[1],seen)}</span><span>${linkify(p[2],seen)}</span></li>`).join("");
 const exH=linkify(t.ex,seen),trapH=linkify(t.trap,seen);
 const words=[...termsIn(topicText(t))].slice(0,14),nq=Q.filter(q=>q.t===t.id).length;
 if(!store.read[t.id]){store.read[t.id]=Date.now();markDay();save()}
 app.innerHTML=`<div class="bar-top"><a class="back" href="#learn">${IC.back}Learn</a><button class="round" data-ask="lesson:${t.id}" aria-label="Ask about this lesson">${IC.chat}</button></div>
 <p class="muted small" style="margin:6px 2px 4px">${esc(s.name)} · ${t.mins} min read</p><h1 style="margin:0 2px 16px">${esc(t.title)}</h1>
 <div class="stack"><div class="plain"><span class="lab">In plain English</span><p>${bigH}</p></div>
 ${words.length?`<details class="words"><summary>Words to know first <span class="muted small" style="margin-left:auto;margin-right:10px">${words.length}</span></summary><p class="muted small" style="margin:10px 0">Tap one to see what it means, or drill them all as flashcards before you read.</p><div class="chips">${words.map(j=>`<button class="chip" data-g="${j}">${esc(G[j][0])}</button>`).join("")}</div><button class="btn soft block" style="margin-top:12px" data-flash="${t.id}">${IC.cards}Flashcards for this lesson</button></details>`:""}
 <ul class="pts">${ptsH}</ul>
 <div class="note ex"><span class="lab">Example</span>${exH}</div>
 <div class="note trap"><span class="lab">Watch out</span>${trapH}</div>
 <button class="btn block" data-quiz="t:${t.id}">Practice this topic · ${nq} questions</button>
 <div class="pair">${prev?`<a class="btn ghost" href="#lesson-${prev.id}">‹ ${esc(prev.title)}</a>`:"<span></span>"}${next?`<a class="btn ghost" href="#lesson-${next.id}">${esc(next.title)} ›</a>`:"<span></span>"}</div></div>`;
}
function reviewView(){
 setNav("learn");store.reviewed=store.reviewed||Date.now();markDay();save();
 app.innerHTML=`<div class="bar-top"><a class="back" href="#learn">${IC.back}Learn</a></div><h1 class="title">Final review</h1>
 <p class="muted" style="margin:0 2px">Every point marked "Tested often", plus each lesson's trap. Read it the night before and the morning of your exam.</p>
 ${S.map(s=>`<div class="ghead"><b>${esc(s.name)}</b><span>${s.weight}%</span></div><div class="pts">${T.filter(t=>t.sec===s.id).map(t=>`<li><a href="#lesson-${t.id}" style="color:inherit;text-decoration:none"><span class="h">${esc(t.title)} ›</span></a><ul style="margin:6px 0 0;padding-left:18px">${t.pts.filter(p=>p[0]==="must").map(p=>`<li style="margin-bottom:6px;padding:0"><b>${esc(p[1])}</b> <span class="muted small">${esc(p[2])}</span></li>`).join("")}</ul><p class="small" style="margin:8px 0 0;color:var(--guess);font-weight:600">Watch out: ${esc(t.trap)}</p></li>`).join("")}</div>`).join("")}`;
}

/* ---------- practice ---------- */
function practiceView(){
 setNav("practice");
 const wk=weakIds().length,mocks=store.mocks.slice(-5).reverse();
 app.innerHTML=`<h1 class="title" style="margin-top:14px">Practice</h1>
 ${run&&!run.done?`<div class="group">${row({ic:IC.clock,b:"Resume your "+(run.mock?"mock exam":"quiz"),s:"Question "+(run.i+1)+" of "+run.pool.length,href:"#quiz"})}</div>`:""}
 <div class="group" style="margin-top:12px">${row({ic:IC.bolt,b:"Quick 10",s:"New questions first, plus a few weak ones",attr:'data-quiz="quick"'})}${row({ic:IC.warn,b:"Weak spots",s:"Every miss and guess, until you clear it",end:wk||"",attr:'data-quiz="weak" '+(wk?"":"disabled")})}${row({ic:IC.shuffle,b:"Mixed 25",s:"Weighted like the real exam",attr:'data-quiz="mixed"'})}${row({ic:IC.clock,b:"Full mock exam",s:"75 questions, 1 hour 45 minutes",attr:'data-quiz="mock"'})}</div>
 ${mocks.length?`<div class="ghead"><b>Mock history</b><span>70% to pass</span></div><div class="group">${mocks.map(m=>`<div class="ri" style="cursor:default"><span class="tx"><b>${new Date(m.d).toLocaleDateString(undefined,{month:"short",day:"numeric"})}</b></span><span class="end" style="color:var(${m.score>=70?"--good":"--bad"});font-weight:700">${m.score}%</span></div>`).join("")}</div>`:""}
 ${S.map(s=>{const p=secProg(s.id);return `<div class="ghead"><b>${esc(s.name)}</b><span>${p.m}/${p.n}</span></div><div class="group">${T.filter(t=>t.sec===s.id).map(t=>{const tp=topicProg(t.id);return row({b:esc(t.title),end:tp.m+"/"+tp.n,attr:'data-quiz="t:'+t.id+'"'})}).join("")}${row({b:"<span style='color:var(--brand)'>20 random from this section</span>",attr:'data-quiz="s:'+s.id+'"'})}</div>`}).join("")}`;
}
function buildPool(mode){
 let pool;const seenM=store.mockSeen||{};
 if(mode==="weak")pool=shuffle(Q.filter(q=>isWeak(q.id))).slice(0,30);
 else if(mode==="quick"){const un=shuffle(Q.filter(q=>!stat(q.id))),wk=shuffle(Q.filter(q=>isWeak(q.id)));pool=wk.slice(0,3).concat(un).slice(0,10);if(pool.length<10)pool=pool.concat(shuffle(Q.filter(q=>!pool.includes(q)))).slice(0,10)}
 else if(mode==="mixed"){pool=[];S.forEach(s=>pool.push(...shuffle(Q.filter(q=>q.sec===s.id)).slice(0,Math.round(25*s.weight/100))))}
 else if(mode==="mock"){pool=[];S.forEach(s=>{const qs=Q.filter(q=>q.sec===s.id);pool.push(...shuffle(qs.filter(q=>!seenM[q.id])).concat(shuffle(qs.filter(q=>seenM[q.id]))).slice(0,s.qs))})}
 else if(mode.startsWith("t:"))pool=Q.filter(q=>q.t===mode.slice(2));
 else if(mode.startsWith("s:"))pool=shuffle(Q.filter(q=>q.sec===mode.slice(2))).slice(0,20);
 else pool=[];
 return shuffle(pool).map(q=>({id:q.id,o:shuffle(q.opts.map((t,k)=>({t,c:k===0})))}));
}
function startQuiz(mode){
 const pool=buildPool(mode);if(!pool.length)return;
 run={mode,mock:mode==="mock",pool,i:0,ans:{},guess:{},flag:{},checked:{},done:false,end:mode==="mock"?Date.now()+105*60000:0};
 haptic();go("quiz");
}
function quizLabel(){const m=run.mode;return run.mock?"Mock exam":m.startsWith("t:")?topicOf(m.slice(2)).title:m==="weak"?"Weak spots":m==="quick"?"Quick 10":m==="mixed"?"Mixed 25":(secOf(m.slice(2))||{}).name||"Practice"}
function quizView(){
 setNav("practice",true);
 const it=run.pool[run.i],q=Q[it.id],checked=!!run.checked[run.i],pick=run.ans[run.i],guess=!!run.guess[run.i],seen=new Set();
 let fb="";
 if(checked){const ok=!!(it.o[pick]&&it.o[pick].c);
  fb=`<div class="why"><div class="v ${ok?"ok":"no"}">${ok?"Correct":"Not quite"}${guess?'<span class="tag-g">marked as a guess</span>':""}</div>${ok?"":`<p style="margin:4px 0 6px"><b>Answer:</b> ${esc(it.o.find(o=>o.c).t)}</p>`}<div>${linkify(q.why,seen)}</div>
  <div class="links"><button class="chip" data-ask="q:${q.id}:${pick}">${IC.chat}Explain this</button><a class="chip" href="#lesson-${q.t}">${IC.book}${esc(topicOf(q.t).title)}</a></div></div>`}
 const stemH=linkify(q.q,seen),last=run.i===run.pool.length-1;
 app.innerHTML=`<div class="qtop"><button class="back" data-exit="1">${IC.back}${run.mock?"Exit":"Done"}</button><div class="prog"><i style="width:${pct(run.i+(checked?1:0),run.pool.length)}%"></i></div>${run.mock?'<span class="clock" id="clock"></span>':`<span class="muted small">${run.i+1}/${run.pool.length}</span>`}</div>
 <div class="qmeta"><span>${esc(quizLabel())}${run.mock?" · "+(run.i+1)+" of "+run.pool.length:""}</span><span>${esc(secOf(q.sec).short)}</span></div>
 <div class="stem">${stemH}</div>
 <div role="radiogroup" aria-label="Answer choices">${it.o.map((o,k)=>{let c="opt";if(checked){if(o.c)c+=" ok";else if(k===pick)c+=" no"}else if(k===pick)c+=" sel";return `<button class="${c}" role="radio" aria-checked="${k===pick}" data-pick="${k}" ${checked?"disabled":""}><span class="k">${"ABCD"[k]}</span><span>${esc(o.t)}</span></button>`}).join("")}</div>
 <div class="qtools"><button class="guess" data-guess="1" aria-pressed="${guess}" ${checked?"disabled":""}><span class="switch" aria-hidden="true"></span>I'm guessing</button>${run.mock?`<button class="chip flag" data-flag="1" aria-pressed="${!!run.flag[run.i]}">${run.flag[run.i]?"Flagged":"Flag for review"}</button>`:""}</div>
 ${fb}
 <div style="display:flex;gap:8px">${run.mock&&run.i>0?'<button class="btn ghost" data-prev="1">Back</button>':""}<button class="btn" style="flex:1" id="go" ${pick==null&&!run.mock?"disabled":""}>${run.mock?(last?"Review and submit":"Next"):checked?(last?"See results":"Next question"):"Check answer"}</button></div>
 ${run.mock?`<details class="words" style="margin-top:14px" ${last?"open":""}><summary>All questions <span class="muted small" style="margin-left:auto;margin-right:10px">${Object.keys(run.ans).length} answered · ${Object.values(run.flag).filter(Boolean).length} flagged</span></summary><div class="gridnav">${run.pool.map((_,k)=>`<button data-jump="${k}" class="${run.ans[k]!=null?"ans":""} ${run.flag[k]?"fl":""} ${k===run.i?"cur":""}" aria-label="Question ${k+1}">${k+1}</button>`).join("")}</div><div id="submitzone" style="margin-top:14px"><button class="btn block" data-submit="1">Submit exam</button></div></details>`:""}`;
 if(run.mock){tick();timer=setInterval(tick,1000)}
 snap();
}
function tick(){if(!run||!run.mock)return;const el=$("#clock"),left=Math.max(0,run.end-Date.now());if(el){const m=Math.floor(left/60000),s=Math.floor(left%60000/1000);el.textContent=m+":"+String(s).padStart(2,"0");el.style.color=left<300000?"var(--bad)":""}if(left===0){clearInterval(timer);finishQuiz()}}
function record(k){const it=run.pool[k],ok=!!(it.o[run.ans[k]]&&it.o[run.ans[k]].c),s=store.q[it.id]||{n:0,c:0};s.n++;if(ok)s.c++;s.last=ok?1:0;s.guess=!!run.guess[k];s.at=Date.now();store.q[it.id]=s;markDay();return ok}
function goNext(){
 if(run.mock){if(run.i<run.pool.length-1){run.i++;quizView();window.scrollTo(0,0)}else{const d=$("details.words");if(d){d.open=true;d.scrollIntoView({behavior:"smooth"})}}return}
 if(!run.checked[run.i]){if(run.ans[run.i]==null)return;run.checked[run.i]=true;const ok=record(run.i);save();haptic(ok?"ok":"no");quizView();return}
 if(run.i<run.pool.length-1){run.i++;quizView();window.scrollTo(0,0)}else finishQuiz();
}
function finishQuiz(){
 clearInterval(timer);
 if(run.mock){run.pool.forEach((it,k)=>{if(run.ans[k]!=null)record(k)});store.mockSeen=store.mockSeen||{};run.pool.forEach(it=>store.mockSeen[it.id]=1)}
 run.done=true;
 const n=run.pool.length,right=run.pool.filter((it,k)=>it.o[run.ans[k]]&&it.o[run.ans[k]].c).length;run.score=pct(right,n);
 if(run.mock){const by={};S.forEach(s=>by[s.id]=[0,0]);run.pool.forEach((it,k)=>{const sc=Q[it.id].sec;by[sc][1]++;if(it.o[run.ans[k]]&&it.o[run.ans[k]].c)by[sc][0]++});store.mocks.push({d:Date.now(),score:run.score,sec:by})}
 save();haptic(run.score>=70?"ok":"tap");go("results");
}
function resultsView(){
 setNav("practice");
 const n=run.pool.length,right=run.pool.filter((it,k)=>it.o[run.ans[k]]&&it.o[run.ans[k]].c).length,guessed=Object.values(run.guess).filter(Boolean).length;
 const miss=run.pool.map((it,k)=>({it,k,q:Q[it.id],ok:!!(it.o[run.ans[k]]&&it.o[run.ans[k]].c)})).filter(x=>!x.ok||run.guess[x.k]);
 const byT={};miss.forEach(x=>{byT[x.q.t]=(byT[x.q.t]||0)+1});
 const secRows=S.map(s=>{const its=run.pool.map((it,k)=>({it,k})).filter(x=>Q[x.it.id].sec===s.id);return {s,r:its.filter(x=>x.it.o[run.ans[x.k]]&&x.it.o[run.ans[x.k]].c).length,n:its.length}}).filter(x=>x.n);
 const pass=run.score>=70;
 app.innerHTML=`<div class="bar-top"><a class="back" href="#practice">${IC.back}Practice</a></div>
 <section class="hero" style="margin-top:6px"><div class="lab">${run.mock?"Mock exam":esc(quizLabel())}</div><div class="score" style="margin:8px 0 6px;color:${pass?"#3DD598":"#FF8A85"}">${run.score}%</div><p style="margin:0;color:var(--hero-mute)">${right} of ${n} right. ${pass?"That clears the 70% pass line.":"The pass line is 70%."}${guessed?` ${guessed} guess${guessed>1?"es":""} stay in your weak spots either way.`:""}</p></section>
 ${secRows.length>1?`<div class="ghead"><b>By section</b></div><div class="group" style="padding:14px 16px"><div class="secbars">${secRows.map(x=>`<div class="r"><span>${x.s.short}</span><div class="meter"><i style="width:${pct(x.r,x.n)}%;background:var(${pct(x.r,x.n)>=70?"--good":"--bad"})"></i></div><span>${x.r}/${x.n}</span></div>`).join("")}</div></div>`:""}
 ${Object.keys(byT).length?`<div class="ghead"><b>Reread these</b></div><div class="group">${Object.entries(byT).sort((a,b)=>b[1]-a[1]).map(([t,c])=>row({href:"#lesson-"+t,b:esc(topicOf(t).title),end:c+(c>1?" questions":" question")})).join("")}</div>`:""}
 <div style="display:flex;gap:8px;margin-top:16px"><button class="btn" style="flex:1" data-quiz="weak" ${weakIds().length?"":"disabled"}>Drill weak spots</button><a class="btn ghost" href="#home">Done</a></div>
 ${miss.length?`<div class="ghead"><b>Missed and guessed</b><span>${miss.length}</span></div><div class="pts">${miss.map(x=>{const s=new Set(),y=x.it.o[run.ans[x.k]];return `<li class="miss"><b>${linkify(x.q.q,s)}</b>${x.ok?'<p class="c">✓ Right, but you guessed.</p>':`<p class="y">✗ You chose: ${y?esc(y.t):"no answer"}</p><p class="c">✓ ${esc(x.it.o.find(o=>o.c).t)}</p>`}<p class="small muted" style="margin:0">${linkify(x.q.why,s)}</p></li>`}).join("")}</div>`:""}`;
}

/* ---------- words and flashcards ---------- */
function wordsView(){
 setNav("words");
 app.innerHTML=`<div class="bar-top" style="margin-top:6px"><h1>Words</h1><button class="btn soft" style="min-height:40px;padding:8px 14px" data-flash="all">${IC.cards}Flashcards</button></div>
 <p class="muted" style="margin:6px 2px 12px">${G.length} terms in plain English. Every underlined word in the app opens one of these.</p>
 <input class="search" id="wq" type="search" placeholder="Search, like yield or margin" aria-label="Search terms" value="${esc(wordsFilter)}" autocomplete="off">
 <div id="wl"></div>`;
 const draw=()=>{const f=$("#wq").value.trim().toLowerCase();wordsFilter=f;
  const list=G.map((g,i)=>({g,i})).filter(x=>!f||x.g[0].toLowerCase().includes(f)||(x.g[1]||[]).some(a=>a.toLowerCase().includes(f))||(f.length>3&&x.g[2].toLowerCase().includes(f))).sort((a,b)=>a.g[0].localeCompare(b.g[0]));
  if(!list.length){$("#wl").innerHTML='<p class="muted" style="margin:16px 4px">No match. Try a shorter word, or ask in the Ask tab.</p>';return}
  const groups={};list.forEach(x=>{const c=x.g[0][0].toUpperCase(),k=/[A-Z]/.test(c)?c:"#";(groups[k]=groups[k]||[]).push(x)});
  $("#wl").innerHTML=Object.keys(groups).sort().map(k=>`${f?"":`<div class="ghead"><b>${k}</b></div>`}<div class="group" ${f?'style="margin-top:12px"':""}>${groups[k].map(x=>`<button class="ri" data-g="${x.i}"><span class="tx"><b>${esc(x.g[0])}</b><small style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(x.g[2])}</small></span>${IC.chev}</button>`).join("")}</div>`).join("")};
 $("#wq").addEventListener("input",draw);draw();
}
function startFlash(scope){
 let ids=scope==="all"?G.map((_,i)=>i):[...termsIn(topicText(topicOf(scope)))];
 const box=i=>store.cards[i]||0;
 ids=shuffle(ids).sort((a,b)=>box(a)-box(b)).slice(0,scope==="all"?25:ids.length);
 flash={scope,ids,i:0,flip:false,known:0};go("flash");
}
function flashView(){
 setNav("words");
 if(!flash){go("words");return}
 const backHref=topicOf(flash.scope)?"#lesson-"+flash.scope:"#words";
 if(flash.i>=flash.ids.length){app.innerHTML=`<div class="bar-top"><a class="back" href="${backHref}">${IC.back}Back</a></div><section class="hero" style="margin-top:8px"><div class="lab">Deck done</div><div class="score" style="margin:8px 0">${flash.known}/${flash.ids.length}</div><p style="margin:0;color:var(--hero-mute)">Cards you marked "Again" come back first next time.</p></section><div style="display:flex;gap:8px;margin-top:14px"><button class="btn" style="flex:1" data-flash="${flash.scope}">Another round</button><a class="btn ghost" href="${backHref}">Done</a></div>`;return}
 const i=flash.ids[flash.i],g=G[i],seen=new Set();
 app.innerHTML=`<div class="bar-top"><a class="back" href="${backHref}">${IC.back}Back</a><span class="muted small">${flash.i+1} of ${flash.ids.length}</span></div>
 <div class="flash ${flash.flip?"flip":""}" id="fc" role="button" tabindex="0" aria-label="Flip card"><div class="in"><div class="face front"><span class="small" style="color:var(--hero-mute)">What does it mean?</span><h2>${esc(g[0])}</h2><span class="small" style="color:var(--hero-mute)">Tap to flip</span></div>
 <div class="face back"><b style="font-family:var(--display);font-size:1.2rem">${esc(g[0])}</b><p class="def" style="margin:0">${linkify(g[2],seen,i)}</p>${g[3]?`<p class="small muted" style="margin:0">${esc(g[3])}</p>`:""}</div></div></div>
 <div class="pair" style="margin-top:14px"><button class="btn ghost" data-fc="again">Again</button><button class="btn" data-fc="got">Got it</button></div>`;
 const flip=()=>{flash.flip=!flash.flip;$("#fc").classList.toggle("flip",flash.flip);haptic()};
 $("#fc").addEventListener("click",e=>{if(!e.target.closest(".term"))flip()});
 $("#fc").addEventListener("keydown",e=>{if(e.key===" "||e.key==="Enter"){e.preventDefault();flip()}});
}

/* ---------- ask: answers from the app, plus Claude when running inside Claude ---------- */
const STOP=new Set("a an the is are was what whats what's how why does do did i me my you your to of in on for and or it its this that these those be can could should would will with about mean means meaning explain difference between vs versus when which who whom there their they them if so not no yes please tell give some any more less than also just like get got have has had am".split(" "));
const toks=s=>s.toLowerCase().replace(/[^a-z0-9%$.\- ]/g," ").split(/\s+/).filter(w=>w&&!STOP.has(w)&&w.length>1);
function searchApp(query){
 const qt=toks(query),ql=" "+query.toLowerCase()+" ",hitG=[];
 G.forEach((g,i)=>{let sc=0;[g[0],...(g[1]||[])].forEach(n=>{const nl=n.toLowerCase();if(nl.length>1&&new RegExp("(^|[^a-z0-9])"+reEsc(nl)+"s?([^a-z0-9]|$)").test(ql))sc=Math.max(sc,20+nl.length)});
  const tw=toks(g[0]);qt.forEach(w=>{if(tw.includes(w))sc+=6;else if(g[2].toLowerCase().includes(w))sc+=1});if(sc>=6)hitG.push({i,sc})});
 qt.forEach(w=>{const name=SEARCH_ALIAS[w];if(name){const i=G.findIndex(g=>g[0]===name);if(i>=0){const h=hitG.find(x=>x.i===i);if(h)h.sc+=22;else hitG.push({i,sc:28})}}});
 hitG.sort((a,b)=>b.sc-a.sc);
 const topG=hitG.filter(x=>x.sc>=Math.max(6,(hitG[0]?hitG[0].sc:0)*.5)).slice(0,3),gN=topG.map(x=>G[x.i][0].toLowerCase());
 const hitP=[];T.forEach(t=>t.pts.forEach(p=>{const h=p[1].toLowerCase(),b=p[2].toLowerCase();let sc=0;qt.forEach(w=>{if(h.includes(w))sc+=3;else if(b.includes(w))sc+=1});gN.forEach(n=>{if(h.includes(n))sc+=5;else if(b.includes(n))sc+=2});if(sc>=4)hitP.push({t,p,sc})}));
 hitP.sort((a,b)=>b.sc-a.sc);
 return {g:topG.map(x=>x.i),p:hitP.filter(x=>x.sc>=(hitP[0]?hitP[0].sc:0)*.6).slice(0,3)};
}
const SEARCH_ALIAS={call:"Call option",calls:"Call option",put:"Put option",puts:"Put option",option:"Option",options:"Option",stock:"Stock",stocks:"Stock",share:"Stock",shares:"Stock",bond:"Bond",bonds:"Bond",fund:"Mutual fund",funds:"Mutual fund",equity:"Stock",security:"Security",securities:"Security",long:"Holder",short:"Short sale",naked:"Uncovered",covered:"Covered call",ask:"Ask",offer:"Ask",index:"Benchmark",basis:"Cost basis",principal:"Principal",agent:"Broker",trust:"Trust",split:"Stock split",rights:"Right",rates:"Interest rate"};
let sampleFn=null;
const aiOn=()=>!!sampleFn;
const TUTOR="You are the tutor inside SIE Sprint, a free study app for the FINRA SIE exam. The student has no finance background and often gets stuck on jargon. Answer in plain English with short sentences. Define every financial term the first time you use it, in everyday words. Give one concrete example with simple numbers when it helps. Say how the idea tends to be tested, and say so if a detail is rarely tested on the SIE. Keep answers under about 170 words unless asked to go deeper. Teach concepts only; never claim to know what is on a specific exam form or reproduce real exam questions. If unsure of a rule, say so. If the question is unrelated to securities or the SIE, say you can only help with SIE study. Plain text only, no markdown symbols.";
async function aiAsk(history,ctx,onText){
 const msgs=history.map((m,k)=>k===0?{role:"user",content:TUTOR+(ctx?"\n\nWhat the student is looking at in the app:\n"+ctx:"")+"\n\nStudent: "+m.content}:m);
 const r=await sampleFn(msgs,{cache:false,onText:({text})=>onText(text)});return r.text;
}
const threads={};
function ctxFor(key){
 if(!key)return {key:"general",label:"Anything on the SIE",text:"",chips:["Stock vs. bond?","How do bond yields work?","What is margin?","Calls vs. puts?"]};
 const [kind,a,b]=key.split(":");
 if(kind==="lesson"){const t=topicOf(a);return {key,label:t.title,text:"Lesson: "+topicText(t),words:termsIn(topicText(t)),chips:["Define the hard words","Explain it more simply","Another example","What's most likely tested?"]}}
 if(kind==="q"){const q=Q[+a],it=run&&run.pool.find(x=>x.id===+a),opts=it?it.o.map(o=>o.t):q.opts,picked=it&&b!=null&&it.o[+b]?it.o[+b].t:"";
  return {key,label:"This question",text:"Practice question: "+q.q+" Choices: "+opts.join(" | ")+". Correct answer: "+q.opts[0]+"."+(picked?" The student chose: "+picked+".":"")+" App explanation: "+q.why,words:termsIn(q.q+" "+q.why+" "+q.opts.join(" ")),chips:["Define the hard words","Why is my answer wrong?","Explain it more simply","Why are the others wrong?"]}}
 if(kind==="g"){const g=G[+a];return {key,label:g[0],text:"Glossary term: "+g[0]+". Definition: "+g[2]+(g[3]?" Example: "+g[3]:""),words:termsIn(g[2]),chips:["Define the hard words","Give me an example","How is this tested?"]}}
 return ctxFor(null);
}
function askHTML(ctx,page){
 return `<div class="stack">${page?"":`<div><span class="muted small">Ask about</span><h2 style="margin-top:2px">${esc(ctx.label)}</h2></div>`}
 <div class="chips">${ctx.chips.map(c=>`<button class="chip" data-chip="${esc(c)}">${esc(c)}</button>`).join("")}</div>
 <div class="chat" id="askout"></div>
 <form class="askbar" id="askform"><textarea id="askin" rows="1" placeholder="Ask anything about the SIE" aria-label="Your question"></textarea><button class="btn" type="submit" aria-label="Send">${IC.send}</button></form></div>`;
}
function wireAsk(root,ctx){
 const out=$("#askout",root),th=threads[ctx.key]=threads[ctx.key]||{hist:[],html:""};out.innerHTML=th.html;
 const inp=$("#askin",root);
 const send=async text=>{text=text.trim();if(!text||th.busy)return;inp.value="";
  const isWords=/define|hard words|simpl|plain/i.test(text)&&ctx.words&&ctx.words.size;let local="";
  if(isWords){const ids=[...ctx.words].slice(0,10);local=`<div class="found"><span class="lab">The words in this, explained</span>${ids.map(i=>`<div class="d"><b><span class="term" role="button" tabindex="0" data-g="${i}">${esc(G[i][0])}</span></b><p>${esc(G[i][2])}</p></div>`).join("")}</div>`}
  else{const r=searchApp(text+" "+(ctx.key.startsWith("g:")?ctx.label:""));
   local=(r.g.length||r.p.length)?`<div class="found"><span class="lab">From your lessons</span>${r.g.map(i=>`<div class="d"><b><span class="term" role="button" tabindex="0" data-g="${i}">${esc(G[i][0])}</span></b><p>${esc(G[i][2])}</p></div>`).join("")}${r.p.map(x=>`<div class="d"><b>${esc(x.p[1])}</b><p>${esc(x.p[2])}</p><a class="small" href="#lesson-${x.t.id}" style="font-weight:600">Open "${esc(x.t.title)}" ›</a></div>`).join("")}</div>`:aiOn()?"":`<div class="found"><p style="margin:0">Nothing in the lessons matches that yet. Try one key word, like <i>yield</i>, <i>margin</i> or <i>put</i>, or browse Words.</p></div>`}
  th.html+=`<div class="bub u">${esc(text)}</div>`+local;out.innerHTML=th.html;haptic();
  if(aiOn()){th.busy=true;const b=document.createElement("div");b.className="bub a";b.textContent="Thinking…";out.appendChild(b);b.scrollIntoView({block:"nearest"});
   th.hist.push({role:"user",content:text});
   try{const txt=await aiAsk(th.hist.slice(),ctx.text,t=>{b.textContent=t});b.textContent=txt;th.hist.push({role:"assistant",content:txt});th.html+=`<div class="bub a">${esc(txt)}</div>`}
   catch(e){th.hist.pop();b.textContent=e&&e.code==="rate_limited"?"Lots of questions at once. Wait a minute, then ask again.":"Couldn't get a written explanation just now. The answers from your lessons above still apply.";th.html+=`<div class="bub a">${esc(b.textContent)}</div>`}
   th.busy=false}
  else if(out.lastElementChild)out.lastElementChild.scrollIntoView({block:"nearest"});
 };
 $("#askform",root).addEventListener("submit",e=>{e.preventDefault();send(inp.value)});
 inp.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();send(inp.value)}});
 $$("[data-chip]",root).forEach(c=>c.addEventListener("click",()=>send(c.dataset.chip)));
}
function askView(){setNav("ask");const ctx=ctxFor(null);app.innerHTML=`<h1 class="title" style="margin-top:14px">Ask</h1><p class="muted" style="margin:-6px 2px 14px">Type a word or a question. Answers come from the lessons and glossary, and work offline.</p>`+askHTML(ctx,true);wireAsk(app,ctx)}
function openAsk(key){const ctx=ctxFor(key);const inSheet=$("#sheet").classList.contains("on");openSheet({html:askHTML(ctx),ask:ctx},!inSheet)}

/* ---------- settings and privacy ---------- */
function settingsView(){
 setNav("home");const s=store.settings,dte=daysToExam();
 const seg=(name,opts,val)=>`<div class="seg" role="group">${opts.map(([v,l])=>`<button data-set="${name}" data-val="${v}" aria-pressed="${val===v}">${l}</button>`).join("")}</div>`;
 app.innerHTML=`<div class="bar-top"><a class="back" href="#home">${IC.back}Today</a></div><h1 class="title">Settings</h1>
 <div class="ghead"><b>Your exam</b></div><div class="group"><label class="ri" style="cursor:default"><span class="ic">${IC.cal}</span><span class="tx"><b>Exam date</b><small>${dte!=null&&dte>=0?dte+" days away":"Used for your daily target"}</small></span><input class="field" type="date" id="exdate" value="${esc(store.examDate)}" aria-label="Exam date"></label></div>
 ${isNative?`<div class="ghead"><b>Reminders</b></div><div class="group"><div class="ri" style="cursor:default"><span class="ic">${IC.bell}</span><span class="tx"><b>Daily reminder</b><small id="remnote">${s.remind?"Every day at "+s.remind:"Off"}</small></span><button class="switch" role="switch" aria-checked="${!!s.remind}" data-remind="1" aria-label="Daily reminder"></button></div>${s.remind?`<label class="ri" style="cursor:default"><span class="tx"><b>Time</b></span><input class="field" type="time" id="remtime" value="${esc(s.remind)}" aria-label="Reminder time"></label>`:""}</div>`:""}
 <div class="ghead"><b>Display</b></div><div class="group" style="padding:14px 16px;display:grid;gap:14px"><div><div class="small muted" style="margin-bottom:6px">Appearance</div>${seg("theme",[["system","Automatic"],["light","Light"],["dark","Dark"]],s.theme)}</div><div><div class="small muted" style="margin-bottom:6px">Text size</div>${seg("size",[["m","Standard"],["l","Large"],["xl","Larger"]],s.size)}</div>
 ${isNative?`<div style="display:flex;justify-content:space-between;align-items:center"><span>Haptic feedback</span><button class="switch" role="switch" aria-checked="${s.haptics}" data-hap="1" aria-label="Haptic feedback"></button></div>`:""}</div>
 <div class="ghead"><b>About</b></div><div class="group">${row({ic:IC.shield,b:"Privacy",s:"No account, no tracking. Your data stays here.",href:"#privacy"})}${row({ic:IC.info,b:"How to use SIE Sprint",attr:'data-howto="1"'})}<div class="ri" style="cursor:default"><span class="tx"><b>Version</b></span><span class="end">${VERSION}</span></div></div>
 <div class="ghead"><b>Data</b></div><div class="group" id="resetzone">${row({ic:IC.trash,b:"<span style='color:var(--bad)'>Reset all progress</span>",s:"Clears answers, lessons read, flashcards and mocks",attr:'data-reset="1"',nochev:true})}</div>
 <footer class="legal">SIE Sprint is an unofficial study tool, not affiliated with or endorsed by FINRA. "SIE" is a FINRA trademark. Lessons and questions are original, written from FINRA's public SIE content outline (October 2025), and are not real exam questions. Rules change; when in doubt, FINRA's own materials win.</footer>`;
 $("#exdate").addEventListener("change",e=>{store.examDate=e.target.value||"";save();settingsView()});
 const rt=$("#remtime");if(rt)rt.addEventListener("change",async e=>{const ok=await setReminder(e.target.value);if(ok){store.settings.remind=e.target.value;save()}settingsView()});
}
const HOWTO=`<h2 class="sh-title">How to use SIE Sprint</h2><div class="prose"><p>Plan on about 20 hours spread over two or three weeks. Reading the lessons is only about 6 of those hours; practice and mock exams are where the points come from.</p>
<ol style="padding-left:20px;margin:0"><li style="margin-bottom:8px">Read one lesson, then practice that topic right away.</li><li style="margin-bottom:8px">Tap every underlined word you don't know. That's what it's there for.</li><li style="margin-bottom:8px">Turn on "I'm guessing" whenever you aren't sure. Guesses go to your weak spots even when you get them right.</li><li style="margin-bottom:8px">Clear your weak spots every day.</li><li style="margin-bottom:8px">Take a full mock once about half the lessons are done, and again in your last week. Aim for 75% or better.</li><li>Read the Final review the night before and the morning of your exam.</li></ol>
<h2>The exam</h2><p>75 scored questions plus a few unscored ones, 1 hour 45 minutes, 70% to pass. Results stay valid for 4 years. Check finra.org for current fees, scheduling and retake rules, and take FINRA's free practice test before exam day.</p></div>`;
function privacyView(){
 setNav("home",!store.onboarded);
 app.innerHTML=`<div class="bar-top"><a class="back" href="${store.onboarded?"#settings":"#home"}">${IC.back}${store.onboarded?"Settings":"Back"}</a></div><h1 class="title">Privacy</h1><div class="prose group" style="padding:4px 18px 18px">
 <h2>The short version</h2><p>SIE Sprint doesn't collect any personal data. There's no account, no ads, no analytics and no tracking.</p>
 <h2>What's stored</h2><p>Your answers, lessons read, flashcard progress, exam date and settings are saved only on your device. Deleting the app, or using Reset all progress in Settings, erases them.</p>
 <h2>Reminders</h2><p>If you turn on a daily reminder, it's scheduled on your device. Nothing is sent to a server.</p>
 <h2>Ask</h2><p>In the app, Ask searches the lessons and glossary on your device. If you open SIE Sprint inside the Claude app, Ask can also send your question to Claude under your own Claude account, and Anthropic's privacy policy applies to that.</p>
 <h2>Children</h2><p>SIE Sprint isn't directed at children and collects no data from anyone.</p>
 <h2>Changes</h2><p>If this policy ever changes, the new version will appear here in the app.</p></div>`;
}

/* ---------- sheet ---------- */
const stackS=[];
function openSheet(entry,fresh){if(fresh)stackS.length=0;stackS.push(typeof entry==="string"?{html:entry}:entry);showSheet()}
function showSheet(){const top=stackS[stackS.length-1];$("#sheet-body").innerHTML=top.html;if(top.ask)wireAsk($("#sheet-body"),top.ask);$("#sheet-back").hidden=stackS.length<2;$("#sheet").classList.add("on");$("#sheet").setAttribute("aria-hidden","false");$("#scrim").classList.add("on");$("#sheet-body").scrollTop=0}
function closeSheet(){stackS.length=0;$("#sheet").classList.remove("on");$("#sheet").setAttribute("aria-hidden","true");$("#scrim").classList.remove("on")}
function defineHTML(i){const g=G[i],seen=new Set(),d=linkify(g[2],seen,i),ex=g[3]?linkify(g[3],seen,i):"";
 return `<h2 class="sh-title">${esc(g[0])}</h2><p class="def">${d}</p>${ex?`<div class="defex"><span class="lab">Example</span>${ex}</div>`:""}
 ${seen.size?`<div class="sh-sub">Words used above</div><div class="chips">${[...seen].map(j=>`<button class="chip" data-g="${j}">${esc(G[j][0])}</button>`).join("")}</div>`:""}
 <div style="margin-top:18px"><button class="btn soft" data-ask="g:${i}">${IC.chat}Still confused? Ask</button></div>`}
$("#sheet-close").addEventListener("click",closeSheet);
$("#scrim").addEventListener("click",closeSheet);
$("#sheet-back").addEventListener("click",()=>{stackS.pop();showSheet()});

/* ---------- events ---------- */
document.addEventListener("click",async e=>{
 const el=e.target.closest("button,[data-g],a.ri");if(!el)return;const d=el.dataset;
 if(d.g!==undefined){e.preventDefault();haptic();openSheet(defineHTML(+d.g),!el.closest("#sheet"));return}
 if(d.onb){onbAction(d.onb);return}
 if(d.ask){openAsk(d.ask);return}
 if(d.howto){openSheet(HOWTO,true);return}
 if(d.quiz){startQuiz(d.quiz);return}
 if(d.flash){startFlash(d.flash);return}
 if(d.fc&&flash){const id=flash.ids[flash.i];if(d.fc==="got"){store.cards[id]=Math.min(4,(store.cards[id]||0)+1);flash.known++}else store.cards[id]=0;markDay();save();flash.i++;flash.flip=false;flashView();return}
 if(d.set){store.settings[d.set]=d.val;save();applySettings();haptic();settingsView();return}
 if(d.hap){store.settings.haptics=!store.settings.haptics;save();haptic();settingsView();return}
 if(d.remind){if(store.settings.remind){await setReminder("");store.settings.remind=""}else{const ok=await setReminder("19:00");if(ok)store.settings.remind="19:00";else{const n=$("#remnote");if(n)n.textContent="Allow notifications for SIE Sprint in your phone's Settings first."; return}}save();settingsView();return}
 if(d.reset){$("#resetzone").innerHTML='<div style="padding:14px 16px"><p style="margin:0 0 10px">This erases every answer, lesson, flashcard and mock score. It can\'t be undone.</p><div style="display:flex;gap:8px"><button class="btn danger" data-reset2="1">Erase everything</button><button class="btn ghost" data-reset0="1">Cancel</button></div></div>';return}
 if(d.reset2){const keep={settings:store.settings,examDate:store.examDate,onboarded:true};store=Object.assign(defaults(),keep);run=null;flash=null;save();go("home");return}
 if(d.reset0){settingsView();return}
 if(!run)return;
 if(d.pick!==undefined&&!run.checked[run.i]){run.ans[run.i]=+d.pick;haptic();quizView();return}
 if(d.guess){run.guess[run.i]=!run.guess[run.i];haptic();quizView();return}
 if(d.flag){run.flag[run.i]=!run.flag[run.i];haptic();quizView();return}
 if(el.id==="go"){goNext();return}
 if(d.prev){run.i=Math.max(0,run.i-1);quizView();return}
 if(d.jump!==undefined){run.i=+d.jump;quizView();window.scrollTo(0,0);return}
 if(d.submit){const un=run.pool.length-Object.keys(run.ans).length;$("#submitzone").innerHTML=`<p class="small" style="margin:0 0 10px">${un?un+" unanswered question"+(un>1?"s count":" counts")+" as wrong. ":""}Submit now?</p><div style="display:flex;gap:8px"><button class="btn" data-submit2="1">Submit</button><button class="btn ghost" data-submit0="1">Keep going</button></div>`;return}
 if(d.submit2){finishQuiz();return}
 if(d.submit0){quizView();return}
 if(d.exit){if(run.mock&&!run.done){if($("#exitc"))return;$(".qtop").insertAdjacentHTML("afterend",'<div class="group" id="exitc" style="padding:14px 16px;margin-bottom:12px"><p style="margin:0 0 10px">Leave the mock? Your answers are kept and you can resume from Practice, but the clock keeps running.</p><div style="display:flex;gap:8px"><button class="btn" data-exit2="1">Leave</button><button class="btn ghost" data-exit0="1">Stay</button></div></div>');return}
  if(Object.keys(run.checked).length)finishQuiz();else{run=null;go("practice")}return}
 if(d.exit2){go("practice");return}
 if(d.exit0){quizView();return}
});
document.addEventListener("keydown",e=>{
 if((e.key==="Enter"||e.key===" ")&&e.target.matches&&e.target.matches(".term[role=button]")){e.preventDefault();e.target.click();return}
 if(e.key==="Escape"&&$("#sheet").classList.contains("on")){closeSheet();return}
 if(!run||run.done||location.hash!=="#quiz"||$("#sheet").classList.contains("on"))return;
 if(/input|textarea/i.test(document.activeElement&&document.activeElement.tagName))return;
 const k=e.key.toLowerCase(),map={a:0,b:1,c:2,d:3,"1":0,"2":1,"3":2,"4":3};
 if(k in map&&!run.checked[run.i]){run.ans[run.i]=map[k];quizView()}
 else if(k==="g"&&!run.checked[run.i]){run.guess[run.i]=!run.guess[run.i];quizView()}
 else if(k==="enter"){e.preventDefault();goNext()}
});

/* ---------- boot ---------- */
function snap(){try{const h=window.claude&&window.claude.hot;if(h&&h.snapshot)h.snapshot(()=>({h:location.hash,run,flash}))}catch(e){}}
function start(data){data=data||{};if(data.run)run=data.run;if(data.flash)flash=data.flash;applySettings();if(data.h&&location.hash!==data.h){location.hash=data.h;return}render();if(isNative)setTimeout(()=>native("SplashScreen","hide"),150)}
snap();
try{const h=window.claude&&window.claude.hot;if(h&&h.ready)h.ready(start);else start(h&&h.data)}catch(e){start({})}
nativeLoad();
try{if(!isNative&&"serviceWorker" in navigator&&location.protocol==="https:"&&window.top===window)navigator.serviceWorker.register("sw.js").catch(()=>{})}catch(e){}
(async()=>{try{if(window.claude&&window.claude.use){const s=await window.claude.use("sample");if(s){sampleFn=s;if(location.hash==="#ask")askView()}}}catch(e){sampleFn=null}})();
})();
