(()=>{
const el=id=>document.getElementById(id),inputs=['ticker','stage','kind','weekly','year'].map(el);
let data,page=0,loaded=0,years='';
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date());
const day=d=>d?d.split('-').reverse().join('/'):'—';
const number=n=>n.toLocaleString('vi-VN',{maximumFractionDigits:5});
const node=(tag,text,cls='')=>{const a=document.createElement(tag);a.textContent=text;a.className=cls;return a};
function link(text,url){
 if(!/^https:\/\/(?:becamex\.com\.vn|owa\.hnx\.vn|vsdc\.vn|fingami\.io\.vn|cafef\.vn|fpt\.com|staticfile\.hsx\.vn|cdn\.24hmoney\.vn)\//.test(url))return node('span',text);
 const a=node('a',text);a.href=url;a.rel='noopener noreferrer';a.target='_blank';a.title='Xem nguồn';return a;
}
function draw(){
 if(!data)return;
 const now=today();
 const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',hourCycle:'h23'}).format(new Date()));
 const earliest=new Date(now+'T00:00:00Z');
 if(hour>=15)earliest.setUTCDate(earliest.getUTCDate()+1);
 while([0,6].includes(earliest.getUTCDay())||earliest.toISOString().slice(5,10)==='01-01')earliest.setUTCDate(earliest.getUTCDate()+1);
 const threshold=earliest.toISOString().slice(0,10);
 const eligible=data.events.filter(r=>{
   if(!r.meeting||r.meeting>now)return false;
   if(r.plan)return r.plan==='Đã duyệt'&&r.url&&r.until>=now.slice(0,7);
   return r.proof&&r.ex>threshold;
 });
 const yr=r=>(r.ex||r.until).slice(0,4);
 const options=[...new Set(eligible.map(yr))].sort();
 if(years!==options.join()){
   const select=el('year'),lastChoice=select.value;
   select.replaceChildren(node('option','Mọi năm'));select.firstChild.value='';
   for(const year of options){const opt=node('option','Năm '+year);opt.value=year;select.append(opt)}
   const next=String(Number(now.slice(0,4))+1);
   select.value=!years&&now.slice(5,7)==='12'&&options.includes(next)?next:options.includes(lastChoice)?lastChoice:'';
   years=options.join();
 }
 const [q,stage,kind,trend,year]=inputs.map(a=>a.value.trim());
 const state=r=>r.plan?'Chờ chốt ngày':r.estimated?'Ngày ước tính':'Đã chốt lịch';
 const rank=r=>r.plan?0:1;
 const week=r=>{let t=data.weekly[r.code];return t&&(Date.parse(now)-Date.parse(t.week))<13*86400000?t:null};
 const rows=eligible.filter(r=>(!year||yr(r)===year)&&r.code.includes(q.toUpperCase())&&(!stage||state(r)===stage)&&(!kind||r[kind]||(kind==='cash'?r.cashPct:r.ratio))&&(!trend||week(r)?.state===trend))
 .sort((a,b)=>rank(a)-rank(b)||(a.ex||a.until).localeCompare(b.ex||b.until)||a.code.localeCompare(b.code));
 const size=innerWidth<740?3:innerHeight<750?4:5,total=Math.ceil(rows.length/size);
 page=Math.max(0,Math.min(page,total-1));
 const box=el('st-data'),table=node('table',''),head=table.createTHead().insertRow(),body=table.createTBody();
 const labels=['Mã','ĐHĐCĐ thông qua','Tiền mặt','Chia CP','Thời gian dự kiến','Trạng thái','Xu hướng W1'];
 labels.forEach(s=>head.append(node('th',s)));
 rows.slice(page*size,page*size+size).forEach(r=>{
  const tr=body.insertRow(),w=week(r),status=state(r);
  function cell(main,sub,cls=''){
   const c=tr.insertCell();c.dataset.label=labels[c.cellIndex];c.className=cls;
   c.append(typeof main==='string'?node('span',main):main);if(sub)c.append(node('small',sub));return c;
  }
  cell(link(r.code+' ↗',r.url));
  cell(link(day(r.meeting),r.proof||r.url));
  cell(r.cash?number(r.cash/100)+'%':r.cashPct?number(r.cashPct)+'%':'—',r.cash?number(r.cash)+' đ/CP':'');
  cell(r.shares?number(r.shares)+'%':r.ratio||'—');
  cell(r.period||day(r.ex)+(r.estimated?'*':'')+' · GDKHQ',r.pay?'Trả '+day(r.pay):r.trade?'Giao dịch '+day(r.trade):r.record?'ĐKCC '+day(r.record):'Dự kiến');
  cell(status,'',r.plan?'gold':'up');
  cell(w?({'Tăng':'↗ ','Giảm':'↘ ','Đi ngang':'→ '}[w.state]+w.state):'—','',w?.state==='Tăng'?'up':w?.state==='Giảm'?'down':'');
 });
 box.replaceChildren(rows.length?table:node('p',eligible.length?'Không có đợt sắp tới phù hợp với bộ lọc.':'Chưa tìm thấy nghị quyết ĐHĐCĐ cho các đợt cổ tức sắp tới.'));
 el('st-prev').disabled=!page;el('st-next').disabled=page+1>=total;
 el('st-count').textContent=total?(page+1)+' / '+total:'0 / 0';
 const stale=Date.now()-Date.parse(data.updated)>36*3600000;
 const last=Object.values(data.weekly).map(t=>t.week).sort().pop();
 el('st-time').textContent=rows.length+' sự kiện · '+(stale?'Dữ liệu cũ · ':'Cập nhật ')+day(data.updated.slice(0,10))+' '+data.updated.slice(11,16)+(last?' · W1 đến '+day(last):'')+(rows.some(r=>r.estimated)?' · * Ngày ước tính':'');
 el('st-time').classList.toggle('gold',stale);
}
async function load(){
 loaded=Date.now();
 for(const path of ['stocks.json','https://raw.githubusercontent.com/vutrutrading/vutrutrading.github.io/main/stocks.json']){
  try{
   const res=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(10000)});
   if(!res.ok)continue;
   const d=await res.json();if(!Array.isArray(d.events)||!d.weekly)continue;
   if(!data||d.updated>=data.updated){data=d;draw()}
   if(Date.now()-Date.parse(data.updated)<3*3600000)break;
  }catch{}
 }
 if(!data)el('st-data').replaceChildren(node('p','Chưa tải được lịch.'),link('Xem lịch tại VSDC ↗','https://vsdc.vn/vi/'));
 loaded=Date.now();
}
inputs.forEach(a=>a.oninput=()=>{page=0;draw()});
el('st-reset').onclick=()=>{inputs.forEach(a=>a.value='');page=0;draw()};
el('st-prev').onclick=()=>{page--;draw()};
el('st-next').onclick=()=>{page++;draw()};
window.addEventListener('resize',draw);
function refresh(){if(!el('chung-khoan').inert&&!document.hidden){draw();if(Date.now()-loaded>900000)load()}}
new MutationObserver(refresh).observe(el('chung-khoan'),{attributes:true,attributeFilter:['inert']});
document.addEventListener('visibilitychange',refresh);setInterval(refresh,60000);refresh();
})();