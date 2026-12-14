(()=>{
'use strict';
const root=document.querySelector('#journal'),$=s=>root.querySelector(s),all=s=>Array.from(root.querySelectorAll(s));
const date=t=>new Date(t*1000).toLocaleDateString('vi-VN',{timeZone:'UTC'});
const cash=n=>'<b class="'+(n<0?'minus':'plus')+'">'+(n>0?'+':'')+n.toFixed(2)+' $</b>';
let trades={},order=[],current='',signature='';
function choose(id){
 const t=trades[id];
 location.assign($('#unlock').href+'#close='+id+'/'+t.day+'/'+Math.round(t.pnl*100));
}
async function refresh(){
 if(document.hidden)return;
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
 drawCurve()
 }catch{if(!signature)$('#balance').textContent='Chưa tải được PnL'}
}
new ResizeObserver(drawCurve).observe($('#rail'));
document.addEventListener('visibilitychange',refresh);
refresh();setInterval(refresh,300000);
function drawCurve(){
 const plot=$('#jplot'),rail=$('#rail');if(!plot||!rail.clientWidth)return;
 if(!order.length){plot.replaceChildren();return}
 const width=rail.clientWidth,height=rail.clientHeight-3,compact=width<520;
 plot.style.width=width+'px';
 let sum=0;const values=[0,...order.map(id=>(sum+=Math.round(trades[id].pnl*100))/100)];
 const min=Math.min(...values),max=Math.max(...values),unit=Math.max(.01,(max-min)/4);
 const scale=10**Math.floor(Math.log10(unit)),tick=scale*[1,2,2.5,5,10].find(z=>z*scale>=unit);
 const lo=Math.floor(min/tick)*tick,hi=max===min?tick:Math.ceil(max/tick)*tick;
 const left=compact?Math.max(34,8+7*Math.max(String(+lo.toFixed(3)).length,String(+hi.toFixed(3)).length)):58;
 const right=compact?19:29,dx=(width-left-right)/order.length;
 const x=i=>left+dx*i,y=v=>16+(height-(compact?44:54))*(hi-v)/(hi-lo);
 plot.style.setProperty('--hit',Math.min(28,dx)+'px');
 plot.style.setProperty('--dot',Math.max(2,Math.min(10,dx*.55))+'px');
 plot.style.fontSize=compact?'10px':'12px';
 const base=y(0),pts=values.map((v,i)=>x(i)+','+y(v)).join(' ');
 let grid='';
 for(let v=lo;v<=hi+tick/10;v+=tick){
 grid+='<path d="M'+(left-4)+' '+y(v)+'H'+(width-12)+'" stroke="'+(Math.abs(v)<tick/2?'#465778':'#202f47')+'" stroke-dasharray="4 5"/><text x="'+(left-7)+'" y="'+(y(v)+4)+'" text-anchor="end">'+Number(v.toFixed(3))+'</text>'
 }
 const intervalsCount=Math.max(1,Math.min(order.length-1,Math.floor((width-left-right)/(compact?65:105))));
 const labels=new Set(Array.from({length:intervalsCount+1},(_,j)=>Math.round((order.length-1)*j/intervalsCount)));
 const dates=order.map((id,i)=>{
 if(!labels.has(i))return '';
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
 rail.scrollLeft=0
}

})();