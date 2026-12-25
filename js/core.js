// Calculs purs, sans interface
const Core=(()=>{
const R=6371008.8,rad=Math.PI/180;
const dist=(a,b)=>{const p=(b[1]-a[1])*rad/2,l=(b[0]-a[0])*rad/2,
 h=Math.sin(p)**2+Math.cos(a[1]*rad)*Math.cos(b[1]*rad)*Math.sin(l)**2;return 2*R*Math.asin(Math.min(1,Math.sqrt(h)))};
const lerp=(a,b,t)=>a==null||b==null?null:a+(b-a)*t;
function densify(c,max){const o=[c[0]];for(let i=1;i<c.length;i++){const a=c[i-1],b=c[i],n=Math.ceil(dist(a,b)/max);
 for(let k=1;k<n;k++){const t=k/n;o.push([lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t),b[3]||0])}o.push(b)}return o}
function track(segs){const p=[];let d=0;segs.forEach((s,si)=>s.coords.forEach((c,ci)=>{const l=p[p.length-1];
 if(l){const x=dist([l.x,l.y],c);if(x<.05){if(l.z==null)l.z=c[2];return}d+=x}
 p.push({x:c[0],y:c[1],z:c[2]==null?null:c[2],k:c[3]||0,d,si,ci})}));return p}
function fill(z){const o=z.slice();let last=-1;for(let i=0;i<o.length;i++)if(o[i]!=null){
 if(last<0)for(let k=0;k<i;k++)o[k]=o[i];else for(let k=last+1;k<i;k++)o[k]=o[last]+(o[i]-o[last])*(k-last)/(i-last);last=i}
 if(last<0)return null;for(let k=last+1;k<o.length;k++)o[k]=o[last];return o}
const THRESH=2;
// Cumul de montée et de descente : une variation compte seulement au-delà de THRESH mètres
function cumul(z){let up=0,down=0,lo=z[0],hi=z[0],dir=0;
 for(const v of z){if(dir>=0&&v>hi)hi=v;if(dir<=0&&v<lo)lo=v;
  if(dir===0){if(v-lo>=THRESH){dir=1;hi=v}else if(hi-v>=THRESH){dir=-1;lo=v}else{hi=Math.max(hi,v);lo=Math.min(lo,v)}}
  else if(dir===1&&hi-v>=THRESH){up+=hi-lo;dir=-1;lo=v}
  else if(dir===-1&&v-lo>=THRESH){down+=hi-lo;dir=1;hi=v}}
 if(dir===1)up+=hi-lo;if(dir===-1)down+=hi-lo;return{up,down}}
function analyse(p){const total=p.length?p[p.length-1].d:0,z0=p.length>1&&total>0?fill(p.map(q=>q.z)):null;
 if(!z0)return{total,up:0,down:0,min:null,max:null,z:null};
 const n=Math.max(2,Math.min(6000,Math.ceil(total/10)+1)),step=total/(n-1),raw=new Array(n);let j=0;
 for(let i=0;i<n;i++){const d=i*step;while(j<p.length-2&&p[j+1].d<d)j++;const a=p[j],b=p[j+1],t=b.d>a.d?Math.min(1,Math.max(0,(d-a.d)/(b.d-a.d))):0;raw[i]=z0[j]+(z0[j+1]-z0[j])*t}
 // lissage sur environ 60 m, fenêtre réduite de façon symétrique aux extrémités
 const w=Math.max(0,Math.round(30/step)),cum=[0];raw.forEach((v,i)=>cum.push(cum[i]+v));
 const z=raw.map((_,i)=>{const k=Math.min(w,i,n-1-i);return(cum[i+k+1]-cum[i-k])/(2*k+1)});
 const{up,down}=cumul(z);
 const g=Math.max(1,Math.round(40/step)),grade=z.map((_,i)=>{const a=Math.max(0,i-g),b=Math.min(n-1,i+g);return(z[b]-z[a])/((b-a)*step)*100});
 let min=Infinity,max=-Infinity;for(const v of z){if(v<min)min=v;if(v>max)max=v}
 return{total,up,down,min,max,z,grade,step,n}}
const cls=g=>g<-15?-2:g<-4?-1:g<4?0:g<10?1:g<20?2:3;
const at=(a,d)=>Math.max(0,Math.min(a.n-1,Math.round(d/a.step)));
const esc=s=>s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function gpx(name,p,w=[]){const z=fill(p.map(q=>q.z));return`<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Traceur" xmlns="http://www.topografix.com/GPX/1/1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.topografix.com/GPX/1/1 http://www.topografix.com/GPX/1/1/gpx.xsd">
<metadata><name>${esc(name)}</name><time>${new Date().toISOString()}</time></metadata>
${w.map(q=>`<wpt lat="${q.y.toFixed(6)}" lon="${q.x.toFixed(6)}"><name>${esc(q.name)}</name><sym>${esc(q.sym||'Flag, Blue')}</sym></wpt>\n`).join('')}<trk><name>${esc(name)}</name><type>running</type><trkseg>
${p.map((q,i)=>`<trkpt lat="${q.y.toFixed(6)}" lon="${q.x.toFixed(6)}">${z?`<ele>${z[i].toFixed(1)}</ele>`:''}</trkpt>`).join('\n')}
</trkseg></trk></gpx>
`}
function parse(text){const x=new DOMParser().parseFromString(text,'application/xml');if(x.querySelector('parsererror'))return null;
 const all=t=>[...x.getElementsByTagNameNS('*',t)];let n=all('trkpt');if(!n.length)n=all('rtept');
 const c=[];for(const e of n){const la=parseFloat(e.getAttribute('lat')),lo=parseFloat(e.getAttribute('lon'));if(!isFinite(la)||!isFinite(lo))continue;
  const el=e.getElementsByTagNameNS('*','ele')[0],z=el?parseFloat(el.textContent):NaN,q=[lo,la,isFinite(z)?z:null];
  if(!c.length||dist(c[c.length-1],q)>=4)c.push(q)}
 const nm=all('trk')[0]||all('rte')[0]||all('metadata')[0],t=nm&&nm.getElementsByTagNameNS('*','name')[0];
 return c.length>1?{name:t?t.textContent.trim():'',coords:c}:null}
// Retire les allers-retours inutiles (A, V, A) que crée un point de passage situé hors du chemin
function unspur(c){const o=[],same=(a,b)=>dist(a,b)<1;for(const p of c){if(o.length&&same(o[o.length-1],p))continue;if(o.length>1&&same(o[o.length-2],p)){o.pop();continue}o.push(p)}return o}
// Même chose, mais seulement pour les crochets d'au plus « max » mètres : les vrais allers-retours restent
function nub(c,max){const o=c.slice(),same=(a,b)=>dist(a,b)<1;for(let i=1;i<o.length-1;i++){let s=0,l=0;while(i-s>0&&i+s<o.length-1&&same(o[i-s-1],o[i+s+1])){l+=dist(o[i-s],o[i-s-1]);s++}
 if(s&&l<=max){o.splice(i-s,2*s);i=Math.max(0,i-s-1)}}return o}
// Demi-tours : endroits où l'on revient aussitôt sur ses pas (même rue, à moins de 12 m, sur au moins 25 m)
function turns(c){const p=[],o=[];for(const q of densify(c,5))if(!p.length||dist(p[p.length-1],q)>=4.5)p.push(q);
 for(let i=5;i<p.length-5;i++){if(![2,3,4,5].every(s=>dist(p[i-s],p[i+s])<12))continue;let s=5;while(i-s>0&&i+s<p.length-1&&dist(p[i-s-1],p[i+s+1])<14)s++;
  const l=o[o.length-1],q={x:p[i][0],y:p[i][1],len:s*5,i};if(!l||i-l.i>12)o.push(q);else if(s*5>l.len)o[o.length-1]=q}return o}
// Part du parcours qui repasse au même endroit (0 à 1)
function overlap(c){const d=densify(c,15),seen=new Map(),k=Math.cos(d[0][1]*rad)*111195/25;let n=0;
 d.forEach((p,i)=>{const x=Math.round(p[0]*k),y=Math.round(p[1]*111195/25);let hit=false;for(let a=-1;a<2&&!hit;a++)for(let b=-1;b<2;b++){const f=seen.get((x+a)+','+(y+b));if(f!=null&&i-f>20){hit=true;break}}if(hit)n++;const q=x+','+y;if(!seen.has(q))seen.set(q,i)});return n/d.length}
// Points de passage sur un cercle qui touche le départ, dans la direction voulue
function ring(s,bearing,r,n){const mx=111195*Math.cos(s[1]*rad),cx=Math.sin(bearing)*r,cy=Math.cos(bearing)*r,o=[];
 for(let i=1;i<=n;i++){const t=bearing+Math.PI+2*Math.PI*i/(n+1);o.push([s[0]+(cx+Math.sin(t)*r)/mx,s[1]+(cy+Math.cos(t)*r)/111195])}return o}
// Nature du sol d'après les étiquettes OpenStreetMap : 1 revêtu, 2 chemin, 3 sentier, 0 inconnu
function ground(t){const g=k=>(new RegExp('(?:^| )'+k+'=([^ ]+)').exec(t)||[])[1]||'',h=g('highway'),s=g('surface');
 if(/^(asphalt|paved|concrete|paving_stones|sett|cobblestone|unhewn_cobblestone|bricks?|metal|wood)/.test(s))return 1;
 if(h==='path'||h==='bridleway')return 3;if(h==='steps')return s?3:1;if(h==='track')return g('tracktype')==='grade1'&&!s?1:2;if(s)return h==='footway'&&/^(ground|dirt|earth|grass|rock|mud|sand)/.test(s)?3:2;return h?1:0}
// Reporte le sol de chaque tronçon BRouter sur les points du tracé, selon la distance cumulée
function tag(c,msgs){if(!msgs||msgs.length<2)return c;const H=msgs[0],iD=H.indexOf('Distance'),iT=H.indexOf('WayTags');if(iD<0||iT<0)return c;
 const r=[];let s=0;for(const m of msgs.slice(1)){s+=+m[iD]||0;r.push([s,ground(m[iT]||'')])}let tot=0;const cum=c.map((p,i)=>tot+=i?dist(c[i-1],p):0);let j=0;
 return c.map((p,i)=>{const d=tot?(cum[i]-(i?(cum[i]-cum[i-1])/2:0))/tot*s:0;while(j<r.length-1&&r[j][0]<d)j++;return[p[0],p[1],p[2],r[j][1]]})}
const soils=p=>{const o=[0,0,0,0];for(let i=1;i<p.length;i++)o[p[i].k]+=p[i].d-p[i-1].d;return o};
// Montées d'au moins « min » mètres, en tolérant de petites redescentes
function climbs(a,min=40){const o=[],z=a.z;if(!z)return o;let lo=0,hi=0;const end=()=>{const g=z[hi]-z[lo];if(g>=min){const d=(hi-lo)*a.step;o.push({from:lo*a.step,to:hi*a.step,gain:g,len:d,pct:g/d*100})}};
 for(let i=1;i<z.length;i++){if(z[i]>z[hi])hi=i;if(hi===lo?z[i]<=z[lo]:z[hi]-z[i]>Math.max(min*.3,(z[hi]-z[lo])*.12)){end();lo=hi=i}}end();return o}
// Distance, D+ et D- entre deux points du parcours
function range(a,from,to){const i=at(a,Math.min(from,to)),j=at(a,Math.max(from,to)),c=j>i?cumul(a.z.slice(i,j+1)):{up:0,down:0};return{from:i*a.step,to:j*a.step,len:(j-i)*a.step,...c}}
// Découpe par kilomètre. Le temps compte 1 km de plus par 100 m de D+.
function splits(a,pace){if(!a.z)return[];const o=[],n=Math.ceil(a.total/1000-1e-6);let sum=0;const r=[];for(let k=0;k<n;k++){const s=range(a,k*1000,Math.min(a.total,(k+1)*1000));r.push(s);sum+=s.up}
 const f=sum?a.up/sum:1;let t=0;r.forEach((s,k)=>{const len=Math.min(a.total,(k+1)*1000)-k*1000,sec=pace*(len/1000+s.up*f/100);t+=sec;o.push({km:Math.min(a.total/1000,k+1),up:s.up*f,down:s.down,sec,total:t})});return o}
// Lever et coucher du soleil (algorithme de la NOAA), à une ou deux minutes près
function sun(date,lat,lng){const day=Date.UTC(date.getFullYear(),date.getMonth(),date.getDate()),T=(day/864e5+2440587.5+.5-lng/360-2451545)/36525,m=x=>((x%360)+360)%360,sin=x=>Math.sin(x*rad),cos=x=>Math.cos(x*rad),
 L0=m(280.46646+T*(36000.76983+T*.0003032)),M=357.52911+T*(35999.05029-.0001537*T),e=.016708634-T*(.000042037+.0000001267*T),C=sin(M)*(1.914602-T*(.004817+.000014*T))+sin(2*M)*(.019993-.000101*T)+sin(3*M)*.000289,
 la=L0+C-.00569-.00478*sin(125.04-1934.136*T),ob=23+(26+(21.448-T*(46.815+T*(.00059-T*.001813)))/60)/60+.00256*cos(125.04-1934.136*T),dec=Math.asin(sin(ob)*sin(la))/rad,y=Math.tan(ob*rad/2)**2,
 eq=4/rad*(y*sin(2*L0)-2*e*sin(M)+4*e*y*sin(M)*cos(2*L0)-.5*y*y*sin(4*L0)-1.25*e*e*sin(2*M)),h=(cos(90.833)-sin(lat)*sin(dec))/(cos(lat)*cos(dec));
 if(Math.abs(h)>1)return null;const H=Math.acos(h)/rad*4,noon=720-4*lng-eq;return{rise:new Date(day+(noon-H)*6e4),set:new Date(day+(noon+H)*6e4)}}
// Simplifie une ligne dessinée (Douglas et Peucker), points {x,y} en pixels
function simplify(p,eps){if(p.length<3)return p.slice();const a=p[0],b=p[p.length-1],dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy);let m=0,k=0;
 for(let i=1;i<p.length-1;i++){const d=L?Math.abs(dy*p[i].x-dx*p[i].y+b.x*a.y-b.y*a.x)/L:Math.hypot(p[i].x-a.x,p[i].y-a.y);if(d>m){m=d;k=i}}
 return m>eps?[...simplify(p.slice(0,k+1),eps).slice(0,-1),...simplify(p.slice(k),eps)]:[a,b]}
// Part de la ligne c qui passe déjà sur la ligne base
function shared(base,c){const k=Math.cos(c[0][1]*rad)*111195/25,q=p=>[Math.round(p[0]*k),Math.round(p[1]*111195/25)],S=new Set();for(const p of densify(base,15)){const[x,y]=q(p);for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)S.add((x+a)+','+(y+b))}const d=densify(c,15);return d.filter(p=>S.has(q(p).join())).length/d.length}
return{range,splits,sun,simplify,shared,ground,tag,soils,climbs,unspur,nub,turns,overlap,ring,dist,densify,track,analyse,cls,at,gpx,parse,fill}})();
if(typeof module!=='undefined')module.exports=Core;
