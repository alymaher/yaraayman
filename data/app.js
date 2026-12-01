// ---------- safety helpers: data/*.json text is escaped before it goes into the page ----------
const esc=v=>String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
// translation text may only use <br> and <span class="grad-text">; everything else is shown as plain text
const safeHtml=v=>esc(v).replace(/&lt;br\s*\/?&gt;/g,'<br>').replace(/&lt;span class=&quot;grad-text&quot;&gt;/g,'<span class="grad-text">').replace(/&lt;\/span&gt;/g,'</span>');
// links from the data files may only be http(s) or relative file links
const safeUrl=u=>{try{const x=new URL(u,location.href);return /^https?:$/.test(x.protocol)?esc(u):'#'}catch(e){return '#'}};
if(location.search.includes('static'))document.body.classList.add('static');
// ---------- theme (same mechanism as the original: data-theme on <html>, saved in localStorage "yaraTheme") ----------
const themeBtn=document.getElementById('theme-toggle');
function applyTheme(t){document.documentElement.setAttribute('data-theme',t);themeBtn.textContent=t==='light'?'☀':'☾';localStorage.setItem('yaraTheme',t)}
applyTheme(localStorage.getItem('yaraTheme')||'light');
themeBtn.onclick=()=>applyTheme(document.documentElement.getAttribute('data-theme')==='light'?'dark':'light');
let I18N,PROJ=[],lang=new URLSearchParams(location.search).get('lang')||localStorage.getItem('yaraLang')||'en';
const get=(o,p)=>p.split('.').reduce((a,k)=>a&&a[k]!==undefined?a[k]:null,o);
const L=f=>f==null?'':(typeof f==='object'?(f[lang]||f.en||''):f);
const E=f=>esc(L(f));
const UI={en:{role:'Social Media Specialist',proj:'Case studies',open:'Download'},ar:{role:'متخصصة سوشيال ميديا',proj:'دراسات حالة',open:'تحميل'}};
function reveal(){const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:0});document.querySelectorAll('.rv:not(.in)').forEach(e=>io.observe(e))}
function render(){
  const d=I18N[lang]||I18N.en,u=UI[lang];
  document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';document.body.classList.toggle('ar',lang==='ar');
  document.getElementById('lang').textContent=lang==='ar'?'EN':'AR';
  document.querySelectorAll('[data-t]').forEach(e=>{const v=get(d,e.dataset.t);if(v!=null)e.innerHTML=safeHtml(v)});
  // headline = her own pull line, last part accented
  const pull=d.about.pull.replace(/<[^>]+>/g,'');const words=pull.split(' ');const k=Math.ceil(words.length*0.45);
  document.getElementById('h1').innerHTML=`<span class="mut">${esc(words.slice(0,k).join(' '))}</span> <span class="acc">${esc(words.slice(k).join(' '))}</span>`;
  document.getElementById('lP').textContent=u.proj;document.getElementById('nh').textContent=lang==='ar'?'الرئيسية':'Home';document.getElementById('role2').textContent=u.role;
  document.getElementById('cP').textContent=PROJ.length;
  
  const sk=d.skillsList.map(s=>`<span>${esc(s)}</span>`).join('');document.getElementById('mq').innerHTML=sk+sk;
  const T=['t1','t2','t3','t4'];
  document.getElementById('cards').innerHTML=PROJ.map((p,i)=>{
    const ms=p.metrics||[];const sp=(p.strategyPoints||[]).slice(0,3).map(x=>`<li>${E(x)}</li>`).join('');
    return `<article class="card ${T[i%4]} rv"><div class="top"><em>${String(i+1).padStart(2,'0')}</em><span>${E(p.mediaLabel)}</span></div>
    <div class="body"><div><h3>${esc(p.name)}</h3><div class="cat">${E(p.category)}</div>
      ${L(p.badgeText)?`<span class="badge ${p.badgeStyle==='diploma'?'diploma':'trial'}">${E(p.badgeText)}</span>`:''}
      <p class="desc">${E(p.description)}</p>
      <div class="chips">${ms.map(m=>`<span><bdi dir="ltr">${esc(m.value)}</bdi> ${E(m.label)}</span>`).join('')}</div>
      ${p.pdfUrl?`<a class="more" href="${safeUrl(p.pdfUrl)}" download>${esc(L(p.pdfLabel).replace(/^[↓\s]+/,''))}</a>`:''}</div>
    <div class="panel"><div class="ui"><div class="uh"><b>${esc(p.name)}</b><span>${E(p.category)}</span></div>
      <div class="nums">${ms.map(m=>`<div><b><bdi dir="ltr">${esc(m.value)}</bdi></b><span>${E(m.label)}</span></div>`).join('')}</div>
      <ul class="chk">${sp}</ul></div></div></div></article>`}).join('');
  reveal();
}
// nav: highlight the link of the section in view
(function(){const links=[...document.querySelectorAll('.pillnav a[href^="#"]')];
const secs=links.map(a=>document.querySelector(a.getAttribute('href'))).map((e,i)=>({a:links[i],e}));
function spy(){let cur=secs[0];secs.forEach(x=>{if(x.e&&x.e.getBoundingClientRect().top<=160)cur=x});links.forEach(a=>a.classList.toggle('on',a===cur.a))}
addEventListener('scroll',spy,{passive:true});addEventListener('load',spy)})();
document.getElementById('lang').onclick=()=>{lang=lang==='ar'?'en':'ar';localStorage.setItem('yaraLang',lang);render()};
Promise.all([fetch('data/i18n.json',{cache:'no-store'}).then(r=>r.json()),fetch('data/projects.json',{cache:'no-store'}).then(r=>r.json())]).then(([a,b])=>{I18N=a;PROJ=b.projects;render()});
