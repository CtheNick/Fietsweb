const $=id=>document.getElementById(id);
const map=L.map('map').setView([52.1,5.3],7);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,crossOrigin:true,attribution:'© OpenStreetMap'}).addTo(map);
let pts=[],cum=[],turns=[],line,dot,pos,watch=null,progress=0,said={},off=false,follow=true,lock;
let koers=0,draai=0,vorig=null,terug=null,gezegd=0,kant='';
function kompas(){
  $('noord').setAttribute('transform','rotate('+(-draai)+')');
  const r=pts.length>1&&cum.length===pts.length?bearing(pointAt(progress),pointAt(progress+50)):koers;
  $('rijpijl').setAttribute('transform','rotate('+(r-draai)+')');
}
const richting=h=>{draai+=((h-draai)%360+540)%360-180;$('map').style.transform='rotate('+(-draai)+'deg)';kompas()};
function weg(){if(terug){terug.remove();terug=null}}
function rij(aan){
  $('wrap').classList.toggle('rij',aan);
  if(!aan){$('map').style.transform='';draai=0;kompas();weg()}
  map.dragging[aan?'disable':'enable']();map.invalidateSize();
}
let zoom=+localStorage.getItem('zoom')||17;
map.options.touchZoom='center';
function kies(z){
  zoom=Math.max(10,Math.min(19,z));localStorage.setItem('zoom',zoom);
  if(watch&&pos)map.setView(pos,zoom,{animate:false});else map.setZoom(zoom);
}
$('in').onclick=()=>kies(map.getZoom()+1);
$('uit').onclick=()=>kies(map.getZoom()-1);
map.on('zoomend',()=>{if(watch){zoom=map.getZoom();localStorage.setItem('zoom',zoom)}});
const banner=t=>$('banner').textContent=t;
const store=()=>JSON.parse(localStorage.getItem('routes')||'{}');

$('voice').checked=localStorage.getItem('voice')!=='uit';
function geluid(aan){
  $('voice').checked=aan;$('geluid').textContent=aan?'🔊':'🔇';
  localStorage.setItem('voice',aan?'aan':'uit');
  if(!aan)speechSynthesis.cancel();
}
geluid($('voice').checked);
$('voice').onchange=e=>geluid(e.target.checked);
$('geluid').onclick=()=>{const aan=!$('voice').checked;geluid(aan);if(aan)speak('Geluid aan')};
function speak(t){
  if(!$('voice').checked)return;
  const u=new SpeechSynthesisUtterance(t);u.lang='nl-NL';
  const v=speechSynthesis.getVoices().find(v=>v.lang.replace('_','-')==='nl-NL');
  if(v)u.voice=v;
  speechSynthesis.speak(u);
}

const dist=(a,b)=>L.latLng(a).distanceTo(b);
function pointAt(d){
  const i=cum.findIndex(c=>c>=d);
  if(i<=0)return d<=0?pts[0]:pts[pts.length-1];
  const t=(d-cum[i-1])/Math.max(cum[i]-cum[i-1],.01);
  return [0,1].map(k=>pts[i-1][k]+t*(pts[i][k]-pts[i-1][k]));
}
const bearing=(a,b)=>Math.atan2((b[1]-a[1])*Math.cos(a[0]*Math.PI/180),b[0]-a[0])*180/Math.PI;
function findTurns(){
  const f=[];
  for(let i=1;i<pts.length-1;i++){
    const d=cum[i];
    let a=bearing(pts[i],pointAt(d+25))-bearing(pointAt(d-25),pts[i]);
    a=((a+540)%360)-180;
    if(Math.abs(a)<=40)continue;
    const last=f[f.length-1];
    if(last&&d-last.at<35){if(Math.abs(a)>Math.abs(last.a)){last.at=d;last.a=a}}
    else f.push({at:d,a});
  }
  turns=f.map(({at,a})=>{
    const s=a>0?'rechts':'links',x=Math.abs(a);
    return {at,text:x>150?'keer om':x>110?'scherp naar '+s:x>60?'sla '+s+'af':'houd '+s+' aan'};
  });
}

function show(name){
  stop();$('om').checked=false;naam=name;beurt++;
  pts=store()[name];
  cum=[0];for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+dist(pts[i-1],pts[i]));
  findTurns();
  if(line)line.remove();
  line=L.polyline(pts,{color:'#1455d9',weight:7}).addTo(map);
  map.fitBounds(line.getBounds());progress=0;kompas();
  banner(name+', '+(cum[cum.length-1]/1000).toFixed(1)+' km');
  $('panel').style.display='none';
}
let naam='',beurt=0;
function zet(p){
  pts=p;cum=[0];for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+dist(pts[i-1],pts[i]));
  findTurns();line.setLatLngs(pts);
  progress=0;said={};off=false;weg();
  if(watch&&pos)update(pos);
  kompas();
}
$('om').onchange=async e=>{
  if(!pts.length){e.target.checked=false;banner('Kies eerst een route');return}
  const nu=++beurt,heen=store()[naam];
  if(!e.target.checked){zet(heen);banner('Oorspronkelijke richting');return}
  zet(heen.slice().reverse());
  banner('Route opnieuw berekenen…');
  // Tussenpunten van de omgekeerde route, zodat BRouter dezelfde streek volgt.
  const n=Math.max(1,Math.min(60,Math.ceil(cum[cum.length-1]/500)));
  const via=Array.from({length:n+1},(_,i)=>pointAt(cum[cum.length-1]*i/n));
  const q=new URLSearchParams({lonlats:via.map(p=>p[1].toFixed(6)+','+p[0].toFixed(6)).join('|'),profile:'trekking',alternativeidx:'0',format:'gpx'});
  try{
    const r=await fetch('https://brouter.de/brouter?'+q);
    if(!r.ok)throw 0;
    const x=new DOMParser().parseFromString(await r.text(),'application/xml');
    const p=Array.from(x.getElementsByTagName('trkpt'),t=>[+t.getAttribute('lat'),+t.getAttribute('lon')]);
    if(p.length<2)throw 0;
    if(nu!==beurt)return;
    zet(p);banner('Route herberekend, '+(cum[cum.length-1]/1000).toFixed(1)+' km');
    speak('Route herberekend');
  }catch(err){
    if(nu===beurt){banner('Niet herberekend: let op eenrichtingsverkeer');speak('Herberekenen is niet gelukt')}
  }
};
function list(){
  $('list').innerHTML='';
  Object.keys(store()).forEach(n=>{
    const row=document.createElement('div'),a=document.createElement('button'),x=document.createElement('button');
    a.textContent=n;a.onclick=()=>show(n);
    x.textContent='Wis';x.style.flex='0 0 70px';x.style.background='#555';
    let sure=false;
    x.onclick=()=>{
      if(!sure){sure=true;x.textContent='Zeker?';return}
      const s=store();delete s[n];localStorage.setItem('routes',JSON.stringify(s));list();
    };
    row.append(a,x);$('list').append(row);
  });
}
function add(text,name){
  const xml=new DOMParser().parseFromString(text,'application/xml');
  let n=xml.getElementsByTagName('trkpt');
  if(!n.length)n=xml.getElementsByTagName('rtept');
  const p=Array.from(n,q=>[+q.getAttribute('lat'),+q.getAttribute('lon')]);
  if(p.length<2){alert('Geen route gevonden.');return}
  const s=store();s[name]=p;
  try{localStorage.setItem('routes',JSON.stringify(s))}catch(err){alert('Geen ruimte meer. Wis eerst een route.')}
  list();
}
$('file').onchange=async e=>{
  const f=e.target.files[0];if(!f)return;
  add(await f.text(),f.name.replace(/\.gpx$/i,''));
  e.target.value='';
};
$('haal').onclick=async()=>{
  const v=$('url').value.trim(),q=new URLSearchParams(v.slice(v.indexOf('#')+1));
  const lonlats=q.get('lonlats');
  if(!lonlats||!lonlats.includes(';')){alert('Plak het hele adres van een route met start en einde.');return}
  const p=new URLSearchParams({lonlats:lonlats.replace(/;/g,'|'),profile:q.get('profile')||'trekking',alternativeidx:q.get('alternativeidx')||'0',format:'gpx'});
  if(q.get('nogos'))p.set('nogos',q.get('nogos').replace(/;/g,'|'));
  try{
    const r=await fetch('https://brouter.de/brouter?'+p);
    if(!r.ok)throw 0;
    add(await r.text(),'BRouter '+new Date().toLocaleString('nl-NL'));
    $('url').value='';
  }catch(e){alert('Ophalen mislukt. Controleer je internet en het adres.')}
};

function nearest(p,from,to){
  let best={off:Infinity,at:progress};
  const k=111320,kx=k*Math.cos(p[0]*Math.PI/180);
  for(let i=1;i<pts.length;i++){
    if(cum[i]<from||cum[i-1]>to)continue;
    const ax=(pts[i-1][1]-p[1])*kx,ay=(pts[i-1][0]-p[0])*k;
    const dx=(pts[i][1]-p[1])*kx-ax,dy=(pts[i][0]-p[0])*k-ay;
    const t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/Math.max(dx*dx+dy*dy,.01)));
    const o=Math.hypot(ax+t*dx,ay+t*dy);
    if(o<best.off)best={off:o,at:cum[i-1]+t*(cum[i]-cum[i-1])};
  }
  return best;
}
function update(p){
  const total=cum[cum.length-1];
  let h=nearest(p,progress-50,progress+300);
  if(h.off>40)h=nearest(p,progress,total);
  if(h.off>40){
    const doel=pointAt(h.at),rel=((bearing(p,doel)-koers)%360+540)%360-180;
    const k=Math.abs(rel)<35?'rechtdoor':Math.abs(rel)>145?'achter je, keer om':rel>0?(rel<100?'naar rechts':'schuin rechts achter je'):(rel>-100?'naar links':'schuin links achter je');
    const m=Math.round(h.off/10)*10;
    banner(m+' m van de route. Terug: '+k);
    weg();terug=L.polyline([p,doel],{color:'#ff7a00',weight:6,dashArray:'8 10'}).addTo(map);
    const nu=Date.now();
    if(!off||nu-gezegd>20000||(k!==kant&&nu-gezegd>8000)){
      speak('Je bent '+m+' meter van de route. De route is '+k);gezegd=nu;kant=k;
    }
    off=true;return;
  }
  if(off){weg();speak('Je bent weer op de route')}
  off=false;progress=h.at;
  if(total-progress<25){speak('Bestemming bereikt');stop();banner('Bestemming bereikt');return}
  const i=turns.findIndex(t=>t.at>progress-5);
  if(i<0){banner('Volg de route, nog '+Math.round(total-progress)+' m');return}
  const t=turns[i],d=Math.max(0,t.at-progress);
  const msg='Over '+Math.floor(d/10)*10+' m '+t.text;
  banner(msg);
  if(d<30){if(!said[i+'b']){said[i+'a']=said[i+'b']=true;speak('Nu '+t.text)}}
  else if(d<180&&!said[i+'a']){said[i+'a']=true;speak(msg)}
}

const uur=t=>new Date(t).toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'});
let gem=15/3.6,laatste=null,gezien=0;
function snelheid(g){
  let v=g.coords.speed;
  const p=[g.coords.latitude,g.coords.longitude],t=g.timestamp;
  if((v===null||v<0)&&laatste&&t>laatste.t)v=dist(laatste.p,p)/((t-laatste.t)/1000);
  laatste={p,t};gezien=Date.now();
  v=g.coords.accuracy<40&&v>0.5?v:0;
  if(watch&&v>1.5)gem=.95*gem+.05*v;
  $('snel').textContent=Math.round(v*3.6);
}
setInterval(()=>{
  $('tijd').textContent=uur(Date.now());
  if(Date.now()-gezien>6000)$('snel').textContent='0';
  $('eta').textContent=watch&&cum.length?uur(Date.now()+(cum[cum.length-1]-progress)/gem*1000):'--:--';
},1000);
navigator.geolocation.watchPosition(g=>{
  snelheid(g);
  pos=[g.coords.latitude,g.coords.longitude];
  if(!dot)dot=L.circleMarker(pos,{radius:10,color:'#fff',weight:3,fillColor:'#b00020',fillOpacity:1}).addTo(map);
  dot.setLatLng(pos);
  if(!watch&&g.coords.speed>1&&g.coords.heading>=0){koers=g.coords.heading;kompas()}
  if(watch&&g.coords.accuracy<40){
    const h=g.coords.heading;
    if(h!==null&&!isNaN(h)&&g.coords.speed>1){koers=h;vorig=pos}
    else if(!vorig)vorig=pos;
    else if(dist(vorig,pos)>8){koers=bearing(vorig,pos);vorig=pos}
    richting(koers);map.setView(pos,zoom,{animate:false});update(pos);kompas()
  }
},()=>banner('Sta locatie toe in Instellingen'),{enableHighAccuracy:true});

async function awake(){try{lock=await navigator.wakeLock.request('screen')}catch(e){}}
document.addEventListener('visibilitychange',()=>{if(watch&&!document.hidden)awake()});
function stop(){watch=null;rij(false);$('go').textContent='Start';if(lock){lock.release();lock=null}}
$('go').onclick=()=>{
  if(watch){stop();return}
  if(!pts.length){banner('Kies eerst een route');return}
  watch=true;progress=0;said={};off=false;follow=true;
  $('go').textContent='Stop';vorig=null;rij(true);koers=bearing(pts[0],pointAt(25));richting(koers);speak('Navigatie gestart');awake();
  if(pos){map.setView(pos,zoom);update(pos)}
};
map.on('dragstart',()=>follow=false);
$('me').onclick=()=>{if(pos)map.setView(pos,zoom)};
$('routes').onclick=()=>{list();$('panel').style.display='block'};
$('close').onclick=()=>$('panel').style.display='none';
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
