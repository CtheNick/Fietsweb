const $=id=>document.getElementById(id);
const map=L.map('map').setView([52.1,5.3],7);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,crossOrigin:true,attribution:'© OpenStreetMap'}).addTo(map);
let pts=[],cum=[],turns=[],line,dot,pos,watch=null,progress=0,said={},off=false,follow=true,lock;
const banner=t=>$('banner').textContent=t;
const store=()=>JSON.parse(localStorage.getItem('routes')||'{}');

$('voice').checked=localStorage.getItem('voice')!=='uit';
$('voice').onchange=e=>{localStorage.setItem('voice',e.target.checked?'aan':'uit');if(!e.target.checked)speechSynthesis.cancel()};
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
  stop();
  pts=store()[name];
  cum=[0];for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+dist(pts[i-1],pts[i]));
  findTurns();
  if(line)line.remove();
  line=L.polyline(pts,{color:'#1455d9',weight:7}).addTo(map);
  map.fitBounds(line.getBounds());
  banner(name+', '+(cum[cum.length-1]/1000).toFixed(1)+' km');
  $('panel').style.display='none';
}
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
$('file').onchange=async e=>{
  const f=e.target.files[0];if(!f)return;
  const xml=new DOMParser().parseFromString(await f.text(),'application/xml');
  let n=xml.getElementsByTagName('trkpt');
  if(!n.length)n=xml.getElementsByTagName('rtept');
  const p=Array.from(n,q=>[+q.getAttribute('lat'),+q.getAttribute('lon')]);
  e.target.value='';
  if(p.length<2){alert('Geen route gevonden in dit bestand.');return}
  const s=store();s[f.name.replace(/\.gpx$/i,'')]=p;
  try{localStorage.setItem('routes',JSON.stringify(s))}catch(err){alert('Geen ruimte meer. Wis eerst een route.')}
  list();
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
  if(h.off>50)h=nearest(p,progress,total);
  if(h.off>50){
    banner('Van de route: '+Math.round(h.off)+' m');
    if(!off)speak('Je bent van de route af');
    off=true;return;
  }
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

navigator.geolocation.watchPosition(g=>{
  pos=[g.coords.latitude,g.coords.longitude];
  if(!dot)dot=L.circleMarker(pos,{radius:10,color:'#fff',weight:3,fillColor:'#b00020',fillOpacity:1}).addTo(map);
  dot.setLatLng(pos);
  if(watch&&g.coords.accuracy<40){if(follow)map.setView(pos,17);update(pos)}
},()=>banner('Sta locatie toe in Instellingen'),{enableHighAccuracy:true});

async function awake(){try{lock=await navigator.wakeLock.request('screen')}catch(e){}}
document.addEventListener('visibilitychange',()=>{if(watch&&!document.hidden)awake()});
function stop(){watch=null;$('go').textContent='Start';if(lock){lock.release();lock=null}}
$('go').onclick=()=>{
  if(watch){stop();return}
  if(!pts.length){banner('Kies eerst een route');return}
  watch=true;progress=0;said={};off=false;follow=true;
  $('go').textContent='Stop';speak('Navigatie gestart');awake();
  if(pos){map.setView(pos,17);update(pos)}
};
map.on('dragstart',()=>follow=false);
$('me').onclick=()=>{follow=true;if(pos)map.setView(pos,17)};
$('routes').onclick=()=>{list();$('panel').style.display='block'};
$('close').onclick=()=>$('panel').style.display='none';
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
