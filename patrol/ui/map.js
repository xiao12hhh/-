const $=id=>document.getElementById(id);
const svg=d3.select('svg'), map=svg.append('g'), colors=['#087668','#ba510e','#5446bb'];
const zoom=d3.zoom().scaleExtent([1,6]).on('zoom',e=>map.attr('transform',e.transform));
svg.call(zoom);
$('reset').onclick=()=>svg.call(zoom.transform,d3.zoomIdentity);
let selected=0, fleet=[], layer, xy, busy=false, pending=null;
const tracks=new Map(), line=d3.line();
function base(c){
  const rings=c.campus.zones.flatMap(z=>z.rings);
  const [l,r]=d3.extent(rings.flat(),p=>p[0]),[t,b]=d3.extent(rings.flat(),p=>p[1]);
  const k=Math.min(735/(r-l),456/(b-t));
  xy=([x,z])=>[400+k*(x-(l+r)/2),260+k*(z-(t+b)/2)];
  function shape(points,fill,stroke,w){
    map.append('path').attr('d',line(points.map(xy))+(fill==='none'?'':'Z'))
      .attr('fill',fill).attr('stroke',stroke).attr('stroke-width',w);
  }
  rings.forEach(r=>shape(r,'#e3efea','#aac7bd',1.4));
  for(const f of c.features.filter(f=>f.in_campus)){
    const g=f.geometry;
    if(g.type==='LineString')shape(g.coordinates,'none','white',4);
    if(g.type==='Polygon')shape(g.coordinates[0],f.kind==='building'?'#c1d2d4':'#bfdcc5','#fff',1);
  }
  layer=map.append('g');
}
function render(){
  const active=fleet[selected];
  $('status').textContent='仿真在线 · '+fleet.filter(r=>r.status==='巡检中').length+' 台巡检中 · '+new Date().toLocaleTimeString();
  const groups=layer.selectAll('g').data(fleet,r=>r.id).join('g');
  const keys=fleet.flatMap(r=>r.queue.map(p=>JSON.stringify([p.x,p.z,p.name])));
  $('audit').textContent=keys.length+' 个任务 · '+new Set(keys).size+' 个不同站点';
  groups.each(function(r,i){
    const g=d3.select(this),color=colors[i],pos=xy([r.x,r.z]);
    const trail=tracks.get(r.id)||[];
    if(String(trail.at(-1))!==String(pos))trail.push(pos);
    if(trail.length>900)trail.shift();
    tracks.set(r.id,trail);
    g.selectAll('*').remove();
    g.attr('opacity',i===selected?1:.74);
    for(const [pts,dash] of [[trail,null],[[pos,...r.path.map(xy)],'5 4']]){
      if(pts.length>1)g.append('path').attr('d',line(pts)).attr('fill','none').attr('stroke',color).attr('stroke-width',2.6).attr('stroke-dasharray',dash);
    }
    r.queue.forEach((p,j)=>{
      const [x,y]=xy([p.x,p.z]);
      g.append('circle').attr('cx',x).attr('cy',y).attr('r',4).attr('fill',color).attr('stroke','white').append('title').text(p.name);
      if(i===selected)g.append('text').attr('x',x+6).attr('y',y-6).attr('font-size',12).attr('fill',color).text((j+1)+' '+p.name);
    });
    const marker=g.append('g').attr('transform','translate('+pos+')');
    marker.append('circle').attr('r',12).attr('fill',color).attr('stroke','white').attr('stroke-width',3);
    marker.append('circle').attr('r',4).attr('fill','white');
    marker.append('title').text(r.id);
  });
  groups.filter((r,i)=>i===selected).raise();

  const cards=d3.select('#fleet').selectAll('button').data(fleet).join('button')
    .attr('aria-pressed',(r,i)=>i===selected).style('--ink',(r,i)=>colors[i])
    .on('click',(_,r)=>{selected=fleet.indexOf(r);render()});
  cards.each(function(r){
    const card=d3.select(this);card.text('');
    card.append('strong').text(r.id+' · '+(r.navigation_blocked && r.status==='巡检中' ? (r.plan_stats?.reason==='budget_exceeded'?'规划中':'路径受阻') : r.status));
    card.append('div').text('目标 '+(r.queue[r.queue_index]?.name||'默认路线')+'　电量 '+Math.round(r.battery)+'%');
  });
  $('hint').textContent=active.id+' · 深色标记当前目标';
  d3.select('#queue').selectAll('span').data(active.queue).join('span').attr('class',(p,i)=>i===active.queue_index?'active':'').text((p,i)=>(i+1)+' '+p.name);
  $('go').disabled=fleet.every(r=>r.status!=='待命');
  $('pause').disabled=fleet.every(r=>r.status==='待命');
}
async function refresh(action){
  if(busy){if(action)pending=action;return;}
  busy=true;
  try{
    if(!layer)base(await d3.json('/data/campus-local.json'));
    if(action)await d3.json('/course/control/'+action,{method:'POST'});
    fleet=await d3.json('/api/robots',{signal:AbortSignal.timeout(6000)});
    render();
  }catch(e){$('status').textContent='连接异常，正在重试 · '+e.message}
  finally{busy=false;if(pending){const next=pending;pending=null;refresh(next)}}
}
$('go').onclick=()=>refresh('start');
$('pause').onclick=()=>refresh('pause');
refresh();setInterval(()=>refresh(),800);
