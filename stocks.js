(()=>{
const el=id=>document.getElementById(id),inputs=['ticker','stage','kind','weekly'].map(el);
let data,page=0,loaded=0;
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
 const [q,stage,kind,trend]=inputs.map(a=>a.value.trim()),now=today();
 const state=r=>r.plan||(r.estimated&&r.record>=now?'Dự kiến':r.ex>now?'Đã có lịch':r.pay||r.trade?((r.pay||r.trade)>now?'Chờ trả':'Đã đến ngày trả'):'Đã qua GDKHQ');
 const rank=r=>r.ex>now?0:r.plan?1:2;
 const week=r=>{let t=data.weekly[r.code];return t&&(Date.parse(now)-Date.parse(t.week))<13*86400000?t:null};
 const rows=data.events.filter(r=>r.code.includes(q.toUpperCase())&&(!stage||(stage==='open'?r.ex>now&&!r.estimated:state(r)===stage))&&(!kind||r[kind]||(kind==='cash'?r.cashPct:r.ratio))&&(!trend||week(r)?.state===trend))
 .sort((a,b)=>rank(a)-rank(b)||(rank(a)===2?-1:1)*(a.ex||'').localeCompare(b.ex||'')||a.code.localeCompare(b.code));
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
  cell(r.proof?link(day(r.meeting),r.proof):day(r.meeting));
  cell(r.cash?number(r.cash/100)+'%':r.cashPct?number(r.cashPct)+'%':'—',r.cash?number(r.cash)+' đ/CP':'');
  cell(r.shares?number(r.shares)+'%':r.ratio||'—');
  cell(r.period||day(r.ex)+(r.estimated?'*':'')+' · GDKHQ',r.pay?'Trả '+day(r.pay):r.trade?'Giao dịch '+day(r.trade):r.record?'ĐKCC '+day(r.record):'Dự kiến');
  cell(status,'',rank(r)<2?'gold':'');
  cell(w?({'Tăng':'↗ ','Giảm':'↘ ','Đi ngang':'→ '}[w.state]+w.state):'—','',w?.state==='Tăng'?'up':w?.state==='Giảm'?'down':'');
 });
 box.replaceChildren(rows.length?table:node('p','Không có sự kiện phù hợp. Thử đổi mã hoặc bộ lọc.'));
 el('st-prev').disabled=!page;el('st-next').disabled=page+1>=total;
 el('st-count').textContent=total?(page+1)+' / '+total:'0 / 0';
 const stale=Date.now()-Date.parse(data.updated)>36*3600000;
 const last=Object.values(data.weekly).map(t=>t.week).sort().pop();
 el('st-time').textContent=rows.length+' sự kiện · '+(stale?'Dữ liệu cũ · ':'Cập nhật ')+day(data.updated.slice(0,10))+' '+data.updated.slice(11,16)+(last?' · W1 đến '+day(last):'')+' · * Ước tính';
 el('st-time').classList.toggle('gold',stale);
}
async function load(){
 for(const path of ['stocks.json','https://raw.githubusercontent.com/vutrutrading/vutrutrading.github.io/main/stocks.json']){
  try{
   const res=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(10000)});
   if(!res.ok)continue;
   const d=await res.json();if(!d.events?.length||!d.weekly)continue;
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
function refresh(){if(!el('stocks').hidden&&!document.hidden&&Date.now()-loaded>900000)load()}
new MutationObserver(refresh).observe(el('stocks'),{attributes:true,attributeFilter:['hidden']});
document.addEventListener('visibilitychange',refresh);setInterval(refresh,900000);refresh();
})();