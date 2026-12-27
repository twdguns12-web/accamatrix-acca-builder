export const MARKETS = {
 H:'Home win', A:'Away win', HD:'Home or draw', AD:'Away or draw', HA:'Either team wins',
 O15:'Over 1.5 goals', O25:'Over 2.5 goals', O35:'Over 3.5 goals', U25:'Under 2.5 goals', U35:'Under 3.5 goals',
 BTS:'BTTS – Yes', BNO:'BTTS – No', H15:'Home team over 1.5', A15:'Away team over 1.5', FH:'First half over 0.5', SH:'Second half over 0.5'
};
export const defaults={minHistory:10,minVenue:5,minLeague:30,minScore:80,markets:Object.keys(MARKETS)};
export function parseCSV(s){
 let rows=[],r=[],v='',q=false;
 s=s.replace(/^\uFEFF/,'');
 for(let i=0;i<s.length;i++){let c=s[i]; if(c==='"'){if(q&&s[i+1]==='"'){v+='"';i++;}else q=!q;}else if(!q&&c===','){r.push(v);v='';}else if(!q&&(c==='\n'||c==='\r')){if(c==='\r'&&s[i+1]==='\n')i++;r.push(v);if(r.some(z=>z.trim()))rows.push(r);r=[];v='';}else v+=c;}
 if(q)throw Error('Unclosed CSV quote');r.push(v);if(r.some(z=>z.trim()))rows.push(r);
 let headers=rows.shift()?.map(x=>x.trim())||[];return rows.map(a=>Object.fromEntries(headers.map((h,i)=>[h,(a[i]||'').trim()])));
}
export function dateISO(s){
 let a=s.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/),b=s.trim().match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2}|\d{4})$/);
 let d=a?s:b?(b[3].length===2?'20'+b[3]:b[3])+'-'+b[2].padStart(2,'0')+'-'+b[1].padStart(2,'0'):'';
 if(!d||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)return '';return d;
}
const num=s=> /^\d+$/.test(s??'')&&Number(s)<=30?Number(s):null;
export const key=m=>[m.league,m.date,m.home.toLowerCase(),m.away.toLowerCase()].join('|');
export function importCSV(s,kind='history'){
 let out=[],skipped=0,rows=parseCSV(s);
 for(let r of rows){let m={league:r.Div||r.League,date:dateISO(r.Date||''),home:r.HomeTeam,away:r.AwayTeam,h:num(r.FTHG),a:num(r.FTAG),hh:num(r.HTHG),ha:num(r.HTAG)};
 if(!m.league||!m.date||!m.home||!m.away||m.home.toLowerCase()===m.away.toLowerCase()||(kind==='history'&&(m.h===null||m.a===null))){skipped++;continue;}
 if(kind==='fixture'&&(m.h!==null||m.a!==null)){skipped++;continue;}
 if(m.hh===null||m.ha===null||m.hh>m.h||m.ha>m.a){m.hh=null;m.ha=null;}
 out.push(m);
 }return {rows:out,skipped};
}
export function merge(a,b){let map=new Map(a.map(x=>[key(x),x]));for(let x of b)if(!map.has(key(x)))map.set(key(x),x);return [...map.values()].sort((a,b)=>a.date.localeCompare(b.date));}
export function outcome(m,k){let h=m.h,a=m.a,t=h+a;if(h===null||a===null)return null;switch(k){
 case'H':return h>a;case'A':return a>h;case'HD':return h>=a;case'AD':return a>=h;case'HA':return a!==h;
 case'O15':return t>=2;case'O25':return t>=3;case'O35':return t>=4;case'U25':return t<=2;case'U35':return t<=3;case'BTS':return h>0&&a>0;case'BNO':return h===0||a===0;case'H15':return h>=2;case'A15':return a>=2;
 case'FH':return m.hh==null||m.ha==null?null:m.hh+m.ha>=1;case'SH':return m.hh==null||m.ha==null?null:t-m.hh-m.ha>=1;
 }}
const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
const freq=(arr,k)=>{let vals=arr.map(m=>outcome(m,k)).filter(v=>v!==null);return {n:vals.length,p:vals.length?mean(vals.map(Number)):null};};
function orient(m,team,side){let actual=m.home.toLowerCase()===team.toLowerCase()?'home':'away';return actual===side?m:{...m,h:m.a,a:m.h,hh:m.ha,ha:m.hh};}
const pois=(l,n=20)=>{let p=[Math.exp(-l)];for(let i=1;i<=n;i++)p.push(p[i-1]*l/i);return p;};
export function poisson(h,a,k){if(k==='FH'||k==='SH')return null;let x=pois(h),y=pois(a),p=0,n=0;for(let i=0;i<x.length;i++)for(let j=0;j<y.length;j++){let w=x[i]*y[j];n+=w;if(outcome({h:i,a:j},k))p+=w;}return p/n;}
export class Engine{
 constructor(){this.leagues=new Map();this.teams=new Map();}
 add(m){let l=this.leagues.get(m.league)||[];l.push(m);this.leagues.set(m.league,l);for(let t of [m.home,m.away]){let k=m.league+'|'+t.toLowerCase(),a=this.teams.get(k)||[];a.push(m);this.teams.set(k,a);}}
 analyze(f,c=defaults){let l=this.leagues.get(f.league)||[],get=t=>this.teams.get(f.league+'|'+t.toLowerCase())||[],h=get(f.home),a=get(f.away),hh=h.filter(m=>m.home.toLowerCase()===f.home.toLowerCase()),aa=a.filter(m=>m.away.toLowerCase()===f.away.toLowerCase());
 if(l.length<c.minLeague||h.length<c.minHistory||a.length<c.minHistory||hh.length<c.minVenue||aa.length<c.minVenue)return {reason:'Insufficient league/team/venue history',candidates:[]};
 let L=l.slice(-200),lh=mean(L.map(m=>m.h)),la=mean(L.map(m=>m.a)),hv=hh.slice(-10),av=aa.slice(-10);
 // Shrink venue attack/defence to league rates with five pseudo matches.
 let shrink=(ar,field,base)=>(ar.reduce((s,m)=>s+m[field],0)+5*base)/(ar.length+5);
 let x=Math.min(5,Math.max(.05,shrink(hv,'h',lh)*shrink(av,'h',lh)/Math.max(.1,lh))),y=Math.min(5,Math.max(.05,shrink(av,'a',la)*shrink(hv,'a',la)/Math.max(.1,la)));
 let hist=(k,n)=>[freq(h.slice(-n).map(m=>orient(m,f.home,'home')),k),freq(a.slice(-n).map(m=>orient(m,f.away,'away')),k)];
 let candidates=[];
 for(let k of c.markets){if(!MARKETS[k])continue;
 let [h10,a10]=hist(k,10),[h5,a5]=hist(k,5),[h20,a20]=hist(k,20),vh=freq(hv,k),va=freq(av,k),base=freq(L,k);
 if([h10,a10].some(z=>z.n<c.minHistory)||[vh,va].some(z=>z.n<c.minVenue)||[h5,a5].some(z=>z.n<Math.min(5,c.minHistory))||[h20,a20].some(z=>z.n<c.minHistory)||base.n<c.minLeague)continue;
 let historical=mean([h10.p,a10.p,h20.p,a20.p]),venue=mean([vh.p,va.p]),recent=mean([h5.p,a5.p]),model=poisson(x,y,k);
 // Half-time markets use empirical components only; no invented Poisson timing.
 let parts=[[historical,.30],[venue,.25],[recent,.20],[model,.15],[base.p,.10]].filter(z=>z[0]!==null),score=100*parts.reduce((s,z)=>s+z[0]*z[1],0)/parts.reduce((s,z)=>s+z[1],0);
 candidates.push({market:k,score,model,historical,venue,recent,base:base.p,nHome:h10.n,nAway:a10.n,nVenueHome:vh.n,nVenueAway:va.n,x,y});
 }candidates.sort((a,b)=>b.score-a.score||a.market.localeCompare(b.market));return {candidates,reason:candidates.length?'':'No markets with sufficient complete data'};
 }
}
// Date-only records: never consume same-day match results.
export function rank(history,fixtures,c=defaults){let e=new Engine(),hist=[...history].sort((a,b)=>a.date.localeCompare(b.date)),i=0,out=[];
 for(let f of [...fixtures].sort((a,b)=>a.date.localeCompare(b.date))){while(i<hist.length&&hist[i].date<f.date)e.add(hist[i++]);let result=e.analyze(f,c);let top=result.candidates[0];out.push({fixture:f,...result,top:top&&top.score>=c.minScore?top:null});}return out;}
export function groups(rows){let d=new Map();for(let r of rows){if(!d.has(r.fixture.date))d.set(r.fixture.date,[]);if(r.top)d.get(r.fixture.date).push(r);}return [...d].map(([date,rs])=>{rs.sort((a,b)=>b.top.score-a.top.score||key(a.fixture).localeCompare(key(b.fixture)));let used=new Set(),unique=rs.filter(r=>{let k=key(r.fixture);if(used.has(k))return false;used.add(k);return true;});return {date,singles:unique,double:unique.length>=2?unique.slice(0,2):[],treble:unique.length>=3?unique.slice(0,3):[]};});}
export function backtest(history,from,to,c=defaults){let h=merge([],history),targets=h.filter(m=>m.date>=from&&m.date<=to),rows=rank(h,targets,c),days=groups(rows);return {rows,days};}
export function stats(tickets){let wins=0,loss=0,missing=0;for(let t of tickets){let v=t.map(r=>outcome(r.fixture,r.top.market));if(v.some(x=>x===null))missing++;else if(v.every(Boolean))wins++;else loss++;}let n=wins+loss,z=1.96,p=n?wins/n:0,den=1+z*z/(n||1),center=(p+z*z/(2*(n||1)))/den,half=z*Math.sqrt(p*(1-p)/(n||1)+z*z/(4*(n||1)**2))/den;return {n,wins,loss,missing,rate:n?p:null,lo:n?Math.max(0,center-half):null,hi:n?Math.min(1,center+half):null};}
