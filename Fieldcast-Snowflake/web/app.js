'use strict';
const byId = id => document.getElementById(id);
const fields = Object.fromEntries(['season','position','player','stat','peer','through'].map(k => [k, byId(k)]));
const names = {
  passing_yards:'Passing yards', passing_tds:'Passing touchdowns', passing_interceptions:'Interceptions',
  attempts:'Pass attempts', completions:'Completions', rushing_yards:'Rushing yards', rushing_tds:'Rushing touchdowns',
  carries:'Carries', receptions:'Receptions', receiving_yards:'Receiving yards', receiving_tds:'Receiving touchdowns',
  targets:'Targets', receiving_first_downs:'Receiving first downs'
};
const titles = {forecasts:'Player forecasts', compare:'Player comparison', picks:'Pick room'};
let catalog, page, revision=0, chosenMethod='', chosenWeek='';
const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = (n, places=2) => n == null ? '—' : Number(n).toLocaleString('en-US',{minimumFractionDigits:places,maximumFractionDigits:places});
const average = nums => nums.length ? nums.reduce((a,b)=>a+b,0)/nums.length : null;
const unit = stat => stat.endsWith('yards') ? 'yards' : names[stat].toLowerCase();
const view = byId('view');
function options(select, entries, preferred) {
  select.replaceChildren(...entries.map(([v,t])=>new Option(t,v)));
  if(entries.some(([v])=>String(v)===String(preferred))) select.value=preferred;
}
function syncFilters() {
  const season=fields.season.value, position=fields.position.value;
  const roster=catalog.rosters[season].filter(p=>p.position===position);
  const showTeam=page==='compare' || (page==='forecasts' && !fields.through.value);
  const players=roster.map(p=>[p.id,p.name+(showTeam?' · '+p.team:'')]);
  const prev=fields.player.value;
  const fallback=roster.find(p=>p.name==='Bo Nix') || [...roster].sort((a,b)=>b.games-a.games)[0];
  options(fields.player,players,players.some(([id])=>id===prev)?prev:fallback?.id);
  options(fields.stat,catalog.statistics[position].map(k=>[k,names[k]]),fields.stat.value);
  const peers=roster.filter(p=>p.id!==fields.player.value);
  const peerDefault=peers.find(p=>p.name==='Matthew Stafford') || [...peers].sort((a,b)=>b.games-a.games)[0];
  options(fields.peer,peers.map(p=>[p.id,p.name+' · '+p.team]),peers.some(p=>p.id===fields.peer.value)?fields.peer.value:peerDefault?.id);
}
async function api(route, p={}, init={}) {
  const res=await fetch('/api/'+route+'?'+new URLSearchParams(p),init);
  const body=await res.json();
  if(!res.ok) throw Error(body.error || 'The request failed.');
  return body;
}
function table(head, rows) {
  return '<div class="table-wrap"><table><thead><tr>'+head.map(h=>'<th scope="col">'+escapeHtml(h)+'</th>').join('')+
    '</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+escapeHtml(cell)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
function metrics(items) {
  return '<div class="metrics">'+items.map(([label,value])=>'<div class="metric"><small>'+escapeHtml(label)+'</small><b>'+escapeHtml(value)+'</b></div>').join('')+'</div>';
}
function empty(text) { return '<p class="empty">'+escapeHtml(text)+'</p>'; }

// Each point is located at its NFL week. Missing appearances leave gaps.
function plot(series, stat, next=null) {
  const W=680,H=195,L=47,R=30,T=19,B=31;
  const observed=series.flatMap(s=>s.games.map(g=>g.stats[stat]));
  if(!observed.length) return '';
  const all=next==null ? observed : [...observed,next];
  const last=Math.max(...series.flatMap(s=>s.games.map(g=>g.week)));
  const end=next==null ? Math.max(2,last) : last+1;
  const lo=Math.min(0,...all),hi=Math.max(...all,1);
  const raw=(hi-lo)/4;
  const mag=Math.pow(10,Math.floor(Math.log10(raw)));
  const step=([1,2,5,10].find(n=>n>=raw/mag)||10)*mag;
  const min=Math.floor(lo/step)*step, max=Math.ceil(hi/step)*step;
  const x=w=>L+(w-1)/(end-1)*(W-L-R);
  const y=v=>T+(max-v)/(max-min)*(H-T-B);
  let content='';
  for(let v=min;v<=max+step/100;v+=step) {
    content+='<path d="M'+L+' '+y(v)+'H'+(W-R)+'" stroke="#dce4db" stroke-dasharray="3 4"/><text x="'+(L-8)+'" y="'+(y(v)+4)+'" text-anchor="end" class="axis">'+fmt(v,Number.isInteger(step)?0:1)+'</text>';
  }
  for(let w=1;w<=end;w++) if(w===1 || (w<=last && w%3===0 && !(next!==null && w===last)) || (next!==null && w===end)) {
    content+='<text x="'+x(w)+'" y="'+(H-5)+'" text-anchor="middle" class="axis">'+(next!==null && w===end?'Next':'W'+w)+'</text>';
  }
  const colors=['#19563e','#b45420'];
  series.forEach((s,j)=>{
    let path='',prev=0,dots='';
    s.games.forEach(g=>{
      const cy=y(g.stats[stat]),cx=x(g.week);
      path+=(path && g.week===prev+1?' L':' M')+cx+' '+cy; prev=g.week;
      dots+='<circle cx="'+cx+'" cy="'+cy+'" r="3.3" fill="'+colors[j]+'"><title>'+escapeHtml(s.name)+' · W'+g.week+' · '+escapeHtml(g.stats[stat])+'</title></circle>';
    });
    content+='<path d="'+path+'" stroke="'+colors[j]+'" fill="none" stroke-width="2.6" stroke-linecap="round"/>'+dots;
  });
  if(next!=null) {
    const prev=series[0].games.at(-1);
    content+='<path d="M'+x(prev.week)+' '+y(prev.stats[stat])+' L'+x(end)+' '+y(next)+'" fill="none" stroke="#b45420" stroke-width="2.5" stroke-dasharray="4 4"/><circle cx="'+x(end)+'" cy="'+y(next)+'" r="5" fill="#b45420"><title>Projection · '+fmt(next)+'</title></circle>';
  }
  return '<svg class="chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+escapeHtml(names[stat])+' by week. Values are also in the game log.">'+content+'</svg>';
}

function forecastPage(data, stat) {
  const games=data.games, values=games.map(g=>g.stats[stat]), last=games.at(-1);
  const current=data.methods.find(m=>m.name===(chosenMethod || data.selected)) || data.methods.find(m=>m.name===data.selected);
  const summary=metrics([['Recorded games',games.length],['Average to date',fmt(average(values))],[last?'Last game · W'+last.week:'Last game',fmt(values.at(-1),0)]]);
  const volume=data.volume;
  const headings=['Week','Team','Opponent',names[stat],...(volume && volume!==stat?[names[volume]]:[])];
  const gameRows=games.map(g=>[g.week,g.team,g.opponent,g.stats[stat],...(volume && volume!==stat?[g.stats[volume]]:[])]);
  const log='<details class="card block"><summary>Weekly game log</summary>'+table(headings, gameRows)+'</details>';
  let model='';
  if(current) {
    const methodOptions=data.methods.map(m=>'<option '+(m.name===current.name?'selected':'')+'>'+escapeHtml(m.name)+'</option>').join('');
    model='<div class="over">Next appearance</div><h2>'+escapeHtml(data.name)+'</h2><div class="big">'+fmt(current.estimate)+'</div><div class="sub">'+escapeHtml(names[stat])+' · '+escapeHtml(data.team)+'</div><label>Forecast method<select id="method">'+methodOptions+'</select></label>';
  } else {
    model='<div class="over">Next appearance</div><h2>'+escapeHtml(data.name)+'</h2><p class="sub">A projection needs six recorded games. There are '+games.length+' in the selected period.</p>';
  }
  view.innerHTML='<div class="hero-grid"><article class="card forecast">'+model+'</article><article class="card"><div class="card-top"><div><div class="over">Game history</div><h2>'+escapeHtml(names[stat])+' by week</h2></div></div>'+
    plot([{name:data.name,games}],stat,current?.estimate??null)+'<div class="legend"><span>Recorded</span>'+(current?'<span class="accent">Next appearance</span>':'')+'</div></article></div>'+summary+
    (current?methodTable(data,current,stat):'')+log;
  if(current) byId('method').onchange=e=>{chosenMethod=e.target.value;forecastPage(data,stat);byId('method').focus();};
}
function methodTable(data,current,stat) {
  const sorted=[...data.methods].sort((a,b)=>(a.mae??Infinity)-(b.mae??Infinity));
  const description=data.tested>=3?'The default has the lowest average miss in this player’s earlier tests.':
    'The default is the six-game average until three test games are available.';
  const rows=sorted.map(m=>'<tr'+(m.name===current.name?' class="selected"':'')+'><td>'+escapeHtml(m.name)+'</td><td class="val">'+fmt(m.estimate)+'</td><td class="val">'+fmt(m.mae)+'</td></tr>').join('');
  const detailRows=data.replays.map(r=>[r.week,fmt(r.estimates[current.name]),r.actual,fmt(Math.abs(r.estimates[current.name]-r.actual))]);
  return '<article class="card"><div class="card-top"><div><div class="over">Backtest</div><h2>Method comparison</h2></div><p>'+data.tested+' test games</p></div>'+
    '<p class="note">Each test predicts a recorded game from earlier games. Average miss is the mean absolute error in '+escapeHtml(unit(stat))+'. '+description+'</p>'+
    '<div class="table-wrap"><table><thead><tr><th>Method</th><th class="val">Next estimate</th><th class="val">Average miss</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
    (data.volume?'<p class="note">Recent workload uses the last three games’ average '+escapeHtml(names[data.volume].toLowerCase())+' and the last six games’ yards per opportunity.</p>':'')+
    (detailRows.length?'<details class="details"><summary>Game-by-game tests · '+escapeHtml(current.name)+'</summary>'+table(['Week','Prediction','Actual','Absolute error'],detailRows)+'</details>':'')+'</article>';
}
function comparePage(a,b,stat) {
  const one=(d,i)=>{
    const six=d.methods.find(m=>m.name==='Six-game average');
    return '<article class="card player-card '+(i?'peer':'')+'"><div class="over">'+escapeHtml(d.team)+' · '+d.games.length+' games</div><h2>'+escapeHtml(d.name)+'</h2><div class="num">'+fmt(six?.estimate)+'</div><p class="explain">Six-game forecast · '+escapeHtml(names[stat])+'</p><p class="note">'+(six?'Average miss '+fmt(six.mae)+' across '+d.tested+' test games.':'Six recorded games are required.')+'</p></article>';
  };
  const weeks=[...new Set([...a.games,...b.games].map(g=>g.week))].sort((x,y)=>x-y);
  const get=(d,w)=>d.games.find(g=>g.week===w)?.stats[stat]??'—';
  view.innerHTML='<div class="two">'+one(a,0)+one(b,1)+'</div><article class="card block"><div class="card-top"><div><div class="over">Head to head</div><h2>'+escapeHtml(names[stat])+' by week</h2></div></div>'+
    plot([a,b],stat)+'<div class="legend"><span>'+escapeHtml(a.name)+'</span><span class="accent">'+escapeHtml(b.name)+'</span></div>'+
    '<details class="details"><summary>Weekly comparison</summary>'+table(['Week',a.name,b.name],weeks.map(w=>[w,get(a,w),get(b,w)]))+'</details></article>';
}
function pickHistory(rows) {
  const wins=rows.filter(p=>p.won).length;
  const rowData=rows.map(p=>{
    const player=catalog.rosters[String(p.season)]?.find(v=>v.id===p.player);
    return [p.season+' · W'+p.week, player?.name || p.player,names[p.stat],p.choice==='higher'?'Higher':'Lower',fmt(p.line,1),p.actual,p.won?'+1':'0'];
  });
  return '<article class="card block"><div class="card-top"><div><div class="over">Scorebook</div><h2>Your pick history</h2></div><p>'+wins+' points · '+rows.length+' picks</p></div>'+
    (rows.length?table(['Game','Player','Stat','Choice','Line','Actual','Points'],rowData):'<p class="note">Your first locked pick will appear here.</p>')+'</article>';
}
function picksPage(challenge,history,p) {
  const athlete=catalog.rosters[p.season].find(x=>x.id===p.player);
  if(!challenge.weeks.length) {
    view.innerHTML=empty('To replay a game, the player needs six earlier recorded games in this season. '+athlete.name+' has '+athlete.games+' recorded games.')+pickHistory(history);
    return;
  }
  const c=challenge, prior=c.prior, actual=c.pick;
  const wins=history.filter(x=>x.won).length;
  const details=table(['Week','Opponent',names[p.stat],...(c.volume?[names[c.volume]]:[])],prior.map(g=>[g.week,g.opponent,g.value,...(c.volume?[g.workload]:[])]));
  const choices='<form id="pick-form"><fieldset><legend>Your pick</legend><label class="choice"><input required type="radio" name="choice" value="higher"> Higher</label><label class="choice"><input required type="radio" name="choice" value="lower"> Lower</label></fieldset><button type="submit" class="primary">Lock pick</button></form>';
  const result=actual?'<div class="result '+(actual.won?'':'miss')+'"><strong>'+escapeHtml(actual.choice==='higher'?'Higher':'Lower')+' locked · '+(actual.won?'Correct (+1)':'Miss (0)')+'</strong><p>Actual '+escapeHtml(names[p.stat].toLowerCase())+': '+actual.actual+'</p></div>':choices;
  view.innerHTML='<div class="pick-grid"><article class="card matchup"><div class="match-meta"><div><div class="over">Historical replay</div><h2>'+escapeHtml(athlete.name)+'</h2></div><label>Game<select id="week" aria-label="Replay week"></select></label></div>'+
    '<p>'+escapeHtml(c.team)+' vs. '+escapeHtml(c.opponent)+' · Week '+c.week+'</p><div><div class="pick-line">'+fmt(c.line,1)+'</div><div class="explain">'+escapeHtml(names[p.stat])+' · practice line</div></div>'+result+'</article>'+
    '<article class="card score"><div class="over">Practice score</div><div class="num">'+wins+(wins===1?' pt':' pts')+'</div><p>'+wins+' correct out of '+history.length+' locked picks.</p><p class="note">One point for a correct pick. Your history is saved for this browser.</p></article></div>'+
    '<article class="card block"><h2>Before kickoff</h2><p class="note">The practice line is the previous six games’ average rounded to the nearest half-integer. The target game is revealed when you lock your pick.</p>'+details+'</article>'+pickHistory(history);
  options(byId('week'),c.weeks.map(w=>[w,'Week '+w]),String(c.week));
  byId('week').onchange=e=>{chosenWeek=e.target.value;render();};
  const form=byId('pick-form');
  if(form) form.onsubmit=async e=>{
    e.preventDefault();
    const direction=new FormData(form).get('choice');
    if(!direction) return;
    const button=form.querySelector('button'); button.disabled=true;
    const request=revision;
    try {
      await api('picks',{}, {method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded','X-Fieldcast':'1'},
        body:new URLSearchParams({...p,week:c.week,choice:direction})});
      if(request===revision) await render();
    } catch(err) {
      if(request===revision) {await render();byId('notice').textContent=err.message;}
    }
  };
}
async function render() {
  const request=++revision;
  const p={season:fields.season.value,player:fields.player.value,stat:fields.stat.value};
  byId('notice').textContent='';view.setAttribute('aria-busy','true');
  view.innerHTML='<p class="empty">Loading player data…</p>';
  try {
    if(page==='forecasts') {
      const data=await api('forecast',fields.through.value?{...p,through:fields.through.value}:p);
      if(request===revision) forecastPage(data,p.stat);
    } else if(page==='compare') {
      if(!fields.peer.value) {if(request===revision) view.innerHTML=empty('Choose a position with two available players.');}
      else {
        const [a,b]=await Promise.all([api('forecast',p),api('forecast',{...p,player:fields.peer.value})]);
        if(request===revision) comparePage(a,b,p.stat);
      }
    } else {
      const [challenge,history]=await Promise.all([api('practice',chosenWeek?{...p,week:chosenWeek}:p),api('picks')]);
      if(request===revision) picksPage(challenge,history,p);
    }
  } catch(err) {
    if(request===revision) {view.replaceChildren();byId('notice').textContent=err.message;}
  } finally {if(request===revision) view.setAttribute('aria-busy','false');}
}
function navigate() {
  const hash=location.hash.slice(1);
  page=Object.hasOwn(titles,hash)?hash:'forecasts';
  for(const key of Object.keys(titles)) {
    const a=byId('nav-'+key);
    if(key===page) a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
  }
  byId('peer-box').hidden=page!=='compare';byId('through-box').hidden=page!=='forecasts';
  byId('title').textContent=titles[page];document.title=titles[page]+' · Fieldcast';
  chosenWeek='';syncFilters();render();
}
async function start() {
  try {
    catalog=await api('catalog');
    options(fields.season,catalog.seasons.map(s=>[s,s]),String(catalog.seasons[0]));
    options(fields.through,[['','Full season'],...Array.from({length:18},(_,i)=>[String(i+1),'Week '+(i+1)])],'');
    syncFilters();
    Object.values(fields).forEach(select=>select.addEventListener('change',()=>{
      if(select!==fields.peer) {chosenWeek='';chosenMethod='';syncFilters();}
      render();
    }));
    addEventListener('hashchange',navigate);navigate();
  } catch(err) {byId('notice').textContent=err.message;view.setAttribute('aria-busy','false');}
}
start();
