'use strict';
const $=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s));
const date=t=>new Date(t*1000).toLocaleDateString('vi-VN',{timeZone:'UTC'});
const cash=n=>'<b class="'+(n<0?'minus':'plus')+'">'+(n>0?'+':'')+n.toFixed(2)+' $</b>';
let trades={},order=[],current='',signature='';
function choose(id){
 current=id;markPoint();$('#hint').hidden=true;
 $('#target').textContent=id?'Ghi chú lệnh ngày '+date(trades[id].end):'Tổng quan và lý do vào lệnh';
 $('#local').href='http://127.0.0.1:17849/journal.html'+(id?'#close='+id+'/'+trades[id].day+'/'+Math.round(trades[id].pnl*100):'');
 if(!$('#gate').open)$('#gate').showModal()
}
$('#unlock').onclick=()=>choose('');
$('#gate').onclose=()=>{current='';markPoint()};
async function refresh(){
 if(document.hidden||$('#gate').open)return;
 try{
 const response=await fetch('fund.json',{cache:'no-store'});
 if(!response.ok)throw Error();
 const {curve}=await response.json();
 if(!Array.isArray(curve)||curve.some(([d,v])=>!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||!Number.isFinite(v)))throw Error();
 if(JSON.stringify(curve)===signature)return;
 signature=JSON.stringify(curve);trades={};order=[];let last=0;
 for(const [day,v] of curve){
 const id=String(order.length+1);order.push(id);
 trades[id]={day,end:Date.parse(day)/1000,pnl:(Math.round(v*100)-last)/100};last=Math.round(v*100)
 }
 $('#balance').innerHTML=cash(last/100);
 $('#range').textContent=order.length?date(trades[1].end)+' — '+date(trades[order.length].end):'Chưa có lệnh đóng';
 drawCurve();$('#rail').scrollLeft=$('#rail').scrollWidth
 }catch{if(!signature)$('#balance').textContent='Chưa tải được PnL'}
}
new ResizeObserver(drawCurve).observe($('#rail'));
document.addEventListener('visibilitychange',refresh);
refresh();setInterval(refresh,300000);
function drawCurve(){
 const plot=$('#plot'),rail=$('#rail');if(!plot||!rail.clientWidth)return;
 const width=Math.max(rail.clientWidth,order.length*32+70),height=rail.clientHeight-9;
 plot.style.width=width+'px';
 let sum=0;const values=[0,...order.map(id=>(sum+=Math.round(trades[id].pnl*100))/100)];
 const min=Math.min(...values),max=Math.max(...values),unit=Math.max(.01,(max-min)/4);
 const scale=10**Math.floor(Math.log10(unit)),tick=scale*[1,2,2.5,5,10].find(z=>z*scale>=unit);
 const lo=Math.floor(min/tick)*tick,hi=max===min?tick:Math.ceil(max/tick)*tick;
 const x=i=>58+(width-87)*i/order.length,y=v=>14+(height-54)*(hi-v)/(hi-lo);
 const base=y(0),pts=values.map((v,i)=>x(i)+','+y(v)).join(' ');
 let grid='';
 for(let v=lo;v<=hi+tick/10;v+=tick){
 grid+='<path d="M52 '+y(v)+'H'+(width-12)+'" stroke="'+(Math.abs(v)<tick/2?'#465778':'#202f47')+'" stroke-dasharray="4 5"/><text x="44" y="'+(y(v)+4)+'" text-anchor="end">'+Number(v.toFixed(3))+'</text>'
 }
 const dates=order.map((id,i)=>{
 const step=Math.max(1,Math.ceil(order.length*105/(width-87)));
 if(i!==order.length-1&&(i%step||order.length-1-i<step))return '';
 const d=new Date(trades[id].end*1000).toISOString();return '<text x="'+x(i+1)+'" y="'+(height-9)+'" text-anchor="middle">'+d.slice(8,10)+'/'+d.slice(5,7)+'</text>'
 }).join('');
 const grad=(id,c)=>'<linearGradient id="'+id+'" x1="0" x2="0" y1="'+(id==='up'?'0%':'100%')+'" y2="'+(id==='up'?'100%':'0%')+'"><stop stop-color="'+c+'" stop-opacity=".23"/><stop offset="1" stop-color="'+c+'" stop-opacity=".02"/></linearGradient>';
 const region=(id,top,h,c)=>'<clipPath id="'+id+'clip"><rect y="'+top+'" width="'+width+'" height="'+h+'"/></clipPath><g clip-path="url(#'+id+'clip)"><polygon points="'+pts+' '+x(order.length)+','+base+'" fill="url(#'+id+')"/><polyline points="'+pts+'" fill="none" stroke="'+c+'" stroke-width="2.4" stroke-linejoin="round"/></g>';
 plot.innerHTML='<svg width="'+width+'" height="'+height+'" aria-hidden="true"><defs>'+grad('up','#4de1ba')+grad('down','#ff7789')+'</defs>'+grid+dates+region('up',0,base,'#53dcb9')+region('down',base,height-base,'#ff8293')+'</svg>'+order.map((id,i)=>{
 const t=trades[id];return '<button class="point '+(t.pnl>0?'win':t.pnl<0?'loss':'flat')+'" data-id="'+id+'" aria-label="'+date(t.end)+' · '+values[i+1].toFixed(2)+' USD'+'" aria-pressed="'+(id===current)+'" style="left:'+x(i+1)+'px;top:'+y(values[i+1])+'px"></button>'
 }).join('');
 all('.point').forEach((b,i)=>{
 const id=b.dataset.id,t=trades[id];
 b.onclick=()=>choose(id);
 b.onkeydown=e=>{const d={ArrowRight:1,ArrowLeft:-1}[e.key];if(d&&order[i+d]){e.preventDefault();all('.point')[i+d].focus()}};
 b.onfocus=b.onmouseenter=()=>{const tip=$('#hint'),r=b.getBoundingClientRect();tip.innerHTML=date(t.end)+' · '+cash(values[i+1]);tip.hidden=false;tip.style.left=Math.max(6,Math.min(innerWidth-tip.offsetWidth-6,r.left-tip.offsetWidth/2))+'px';tip.style.top=Math.max(5,r.top-tip.offsetHeight-4)+'px'};
 b.onblur=b.onmouseleave=()=>$('#hint')?.setAttribute('hidden','')
 });
 rail.onscroll=()=>$('#hint').hidden=true;markPoint()
}
function markPoint(){
 all('.point').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.id===current)));
 const rail=$('#rail'),p=$('.point[aria-pressed=true]');if(!p)return;
 if(p.offsetLeft<rail.scrollLeft+20||p.offsetLeft>rail.scrollLeft+rail.clientWidth-20)rail.scrollLeft=p.offsetLeft-rail.clientWidth/2
}
