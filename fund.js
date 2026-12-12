(()=>{
const plot=$('#plot'),svg=$('#chart'),tip=$('#detail'),status=$('#fund-status');
const green='#50edbc',red='#ff677e',gold='#ffd396';
const num=(v,d=2)=>Number(v).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const usd=(v,d=2)=>(v<0?'−':v>0?'+':'')+'$'+num(Math.abs(v),d);
let data,select,index=0;
function render(){
 if(!data||!plot.clientWidth)return;
 tip.hidden=true;
 const {win,dd,rr,goal,daily,start}=data;
 $('#win').textContent=win==null?'—':num(win)+'%';
 $('#dd').textContent=num(dd)+'%';
 $('#rr').textContent=rr==null?'—':num(rr)+':1';
 $('#rr').previousElementSibling.title='Lãi trung bình chia độ lớn của lỗ trung bình';
 const w=plot.clientWidth,h=plot.clientHeight,m=w<600;
 let sum=0;
 const values=daily.map(v=>(sum+=Math.round(v*100))/100);
 const count=values.length;
 const date=i=>new Date(Date.parse(start+'T00:00:00Z')+86400000*i).toISOString().slice(0,10).split('-').reverse().join('/');
 status.textContent=date(0).slice(0,5)+' – '+date(count-1);
 const top=32,bottom=h-31,left=5,right=w-(m?70:95),max=Math.max(goal,...values),min=Math.min(0,...values);
 const x=i=>left+(right-left)*i/Math.max(count-1,1),y=v=>top+(max-v)*(bottom-top)/(max-min);
 const zero=y(0),end=values.at(-1),color=end>=0?green:red;
 const line=values.map((v,i)=>(i?'L':'M')+x(i)+' '+y(v)).join(' ');
 const text=(a,b,label,fill='currentColor',align='start')=>'<text x="'+a+'" y="'+b+'" fill="'+fill+'" text-anchor="'+align+'">'+label+'</text>';
 let s='<defs>';
 for(const [id,c,a,b] of [['gain',green,top,zero],['loss',red,bottom,zero]]){
  s+='<linearGradient id="'+id+'" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="'+a+'" y2="'+b+'"><stop stop-color="'+c+'" stop-opacity=".55"/><stop offset="1" stop-color="'+c+'" stop-opacity=".04"/></linearGradient>';
  s+='<clipPath id="clip-'+id+'"><rect width="'+w+'" y="'+Math.min(a,b)+'" height="'+Math.abs(b-a)+'"/></clipPath>';
 }
 s+='</defs>';
 const rule=(v,c,style='')=>'<path d="M'+left+' '+y(v)+' H'+right+'" stroke="'+c+'" '+style+'/>';
 const ticks=Math.min(m?4:7,count);
 for(let j=0;j<ticks;j++){
  const i=Math.round(j*(count-1)/Math.max(1,ticks-1));
  s+=text(x(i),h-7,date(i).slice(0,5),'currentColor',j?'middle':'start');
 }
 const step=250*Math.max(1,Math.ceil((max-min)/1500));
 for(let v=Math.floor(min/step)*step;v<=max;v+=step){
  if(v<min||v===goal)continue;
  s+=rule(v,v?'#a7bde52d':'#c7d3eb80');
  if(Math.abs(y(v)-y(end))>21&&Math.abs(y(v)-y(goal))>18)s+=text(right+9,y(v)+4,usd(v,0));
 }
 s+=rule(goal,gold,'stroke-dasharray="6 6"')+text(left,y(goal)-10,'Mục tiêu '+usd(goal,0),gold);
 for(const [id,c] of [['gain',green],['loss',red]]){
  s+='<g clip-path="url(#clip-'+id+')"><path d="'+line+' L'+x(count-1)+' '+zero+' H'+left+' Z" fill="url(#'+id+')"/><path d="'+line+'" fill="none" stroke="'+c+'" stroke-width="2.6" stroke-linejoin="round"/></g>';
 }
 const cy=y(end);
 s+='<circle cx="'+x(count-1)+'" cy="'+cy+'" r="8" fill="'+color+'" opacity=".18"/><circle cx="'+x(count-1)+'" cy="'+cy+'" r="4" fill="'+color+'"/>'+text(right+9,cy+4,usd(end),color);
 svg.innerHTML=s+'<g id="position" visibility="hidden"><path stroke="#dce7ff88" stroke-dasharray="3 4" d="M0 '+top+' V'+bottom+'"/><circle r="5" stroke="#fff" stroke-width="1.5"/></g>';
 const marker=$('#position');
 select=i=>{
  index=Math.min(count-1,Math.max(0,i));
  const v=values[index],px=x(index);
  marker.setAttribute('visibility','visible');
  marker.setAttribute('transform','translate('+px+' 0)');
  marker.lastChild.setAttribute('cy',y(v));
  marker.lastChild.setAttribute('fill',v>=0?green:red);
  tip.hidden=false;
  tip.innerHTML=date(index)+'<b>Trong ngày '+usd(daily[index])+'</b><b>Lũy kế '+usd(v)+'</b>';
  tip.style.left=Math.max(0,Math.min(w-tip.offsetWidth,px>right/2?px-tip.offsetWidth-12:px+12))+'px';
  tip.style.top=Math.max(0,Math.min(h-tip.offsetHeight,y(v)-tip.offsetHeight-10))+'px';
 };
 const point=e=>select(Math.round((e.clientX-plot.getBoundingClientRect().left-left)/(right-left)*(count-1)));
 plot.onpointermove=plot.onpointerdown=point;
 plot.onpointerleave=e=>{if(e.pointerType==='mouse')hide()};
 function hide(){tip.hidden=true;marker.setAttribute('visibility','hidden')}
 plot.onblur=hide;
 plot.onkeydown=e=>{
  if(e.key==='Escape')hide();
  if(['ArrowRight','ArrowLeft'].includes(e.key)){e.stopPropagation();e.preventDefault();select(index+(e.key==='ArrowRight'?1:-1))}
 };
}
// Only animate the first reveal on arrival. Data refreshes use the exact values.
const fundPage=$('#quy');
let counter;
new MutationObserver(()=>{
 cancelAnimationFrame(counter);
 if(reduce||fundPage.inert||!data)return;
 const started=performance.now(),snapshot=data;
 const entries=[['win','%'],['dd','%'],['rr',':1']];
 function frame(now){
  if(snapshot!==data||fundPage.inert)return;
  const t=Math.min(1,(now-started)/780);
  for(const [key,suffix] of entries){
   if(data[key]!=null)$('#'+key).textContent=num(data[key]*(1-(1-t)**3))+suffix;
  }
  if(t<1)counter=requestAnimationFrame(frame);
 }
 counter=requestAnimationFrame(frame);
}).observe(fundPage,{attributeFilter:['inert']});
async function refresh(){
 if(document.hidden)return;
 try{
  const res=await fetch('fund.json',{cache:'no-store'});
  if(!res.ok)throw Error();
  const next=await res.json();
  if(!next.daily?.length||!next.daily.every(Number.isFinite)||!(next.goal>0)||!Number.isFinite(Date.parse(next.start)))throw Error();
  data=next;render();
 }catch{status.textContent=data?'Đang dùng số liệu đã lưu':'Chưa tải được dữ liệu'}
}
new ResizeObserver(render).observe(plot);
document.addEventListener('visibilitychange',refresh);
refresh();setInterval(refresh,300000);
})();
