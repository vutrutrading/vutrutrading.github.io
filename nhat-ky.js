'use strict';
const $=s=>document.querySelector(s), all=s=>Array.from(document.querySelectorAll(s)), app=$('#app'),pop=$('#pop');
let meta,trades={},current='',dirty=false,view='library',last='',syncing=false,filter={},editing=null,notice,timeout,session=0;
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const date=t=>new Date(t*1000).toLocaleString('vi-VN',{timeZone:'UTC',dateStyle:'short',timeStyle:'short'});
const cash=n=>'<b class="'+(n>0?'plus':n<0?'minus':'')+'">'+(n>0?'+':'')+n.toFixed(2)+' $</b>';
const button=(id,label,cl='')=>'<button type="button" class="'+cl+'" id="'+id+'">'+label+'</button>';
const on=(id,fn)=>{const el=$('#'+id);if(el)el.onclick=fn};
function msg(s){const tip=$('#toast');(pop.open?pop:document.body).append(tip);tip.textContent=s;tip.hidden=false;clearTimeout(notice);notice=setTimeout(()=>tip.hidden=true,5000)}
function modal(html,wide=false){document.body.append($('#toast'));pop.className=wide?'wide':'';pop.innerHTML='<div class="row"><span class="eyebrow">Vũ Trụ Trading</span>'+button('closePop','Đóng ×')+'</div>'+html;on('closePop',()=>pop.close());if(!pop.open)pop.showModal()}
pop.onclose=()=>{document.body.append($('#toast'));pop.innerHTML=''};
async function api(action,data={}){
 const r=await fetch('https://vutrutrading-nhatky.kh-ng-gian-l-9481.chatgpt.site/api/'+action,{method:'POST',headers:action==='login'?{'Content-Type':'text/plain'}:{'Content-Type':'application/json','X-Journal-Session':unlocked},body:JSON.stringify(data)});
 if(r.status===401){location.reload();throw Error('Phiên đã khóa.')}
 if(!r.ok)throw Error((await r.json()).error||'Không thể kết nối nhật ký.');
 return action==='backup'?r.blob():r.json()
}
window.onunhandledrejection=e=>msg(e.reason.message||'Không lưu được thay đổi.');
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=''}};
let lastActivity=0;
function resetTimer(){lastActivity=Date.now();clearTimeout(timeout);timeout=setTimeout(()=>lock(true),29*60000)}
for(const event of ['keydown','pointerdown','wheel'])document.addEventListener(event,()=>{
 if(meta&&Date.now()-lastActivity>60000){resetTimer();api('touch').catch(()=>{})}
},{passive:true});
document.addEventListener('paste',e=>{
 if(!editing||pop.open)return;
 const f=e.clipboardData?.files?.[0];if(!f?.type.startsWith('image/'))return;
 e.preventDefault();
 attachFile(f)
});
async function lock(auto=false){if(!auto&&dirty&&!confirm('Khóa và bỏ phần chưa lưu?'))return;dirty=false;session++;try{await api('logout')}finally{unlocked='';cacheKey=null;location.reload()}}
on('lock',()=>lock());let unlocked='';
function pendingCurve(form,curve){
 if(!Array.isArray(curve)||!curve.length||!curve.every(row=>Array.isArray(row)&&/^\d{4}-\d{2}-\d{2}$/.test(row[0])&&Number.isFinite(Date.parse(row[0]))&&Number.isSafeInteger(Math.round(row[1]*100))))return;
 const rows={},ids=[];
 let prev=0;
 curve.forEach(([day,total],i)=>{
  const id=String(i+1),v=Math.round(total*100);
  rows[id]={symbol:'Lệnh '+id,side:'',end:Date.parse(day)/1000,pnl:(v-prev)/100,day};
  ids.push(id);prev=v
 });
 form.hidden=true;
 const pane=document.createElement('section');pane.className='open';
 pane.innerHTML='<div class="deskhead"><h1>Nhật ký giao dịch</h1><small role="status">Đang mở ghi chú riêng…</small></div><div class="curve"><div class="bar"><div class="wrap"><strong>PnL tích lũy</strong>'+cash(prev/100)+'<small>'+ids.length+' lệnh</small></div></div><div id="rail"><div id="plot"></div></div><div id="hint" hidden></div></div><p id="pendingPick" class="muted" aria-live="polite">Bạn có thể chọn lệnh ngay trên biểu đồ.</p>';
 form.after(pane);
 const pick=id=>{
  const t=rows[id];
  history.replaceState(null,'',location.pathname+location.search+'#close='+id+'/'+t.day+'/'+Math.round(t.pnl*100));
  $('#pendingPick').textContent='Đã chọn lệnh '+id+' · '+t.day.split('-').reverse().join('/')+' · '+t.pnl.toFixed(2)+' USD';
  for(const b of pane.querySelectorAll('.point'))b.setAttribute('aria-pressed',String(b.dataset.id===id))
 };
 const draw=()=>{if(pane.isConnected)renderCurve(rows,ids,pick,location.hash.split('/')[0].slice(7))};
 draw();observer=new ResizeObserver(draw);observer.observe($('#rail'));
 return ()=>{observer?.disconnect();pane.remove();form.hidden=false}
}
async function start(){
 const curve=fetch('./fund.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(v=>v?.curve).catch(()=>null);

 app.innerHTML='<form class="login panel"><div class="eyebrow">Vũ Trụ Trading</div><h1>Nhật ký</h1><p class="muted">Mở khóa để xem và ghi lại từng giao dịch.</p><label for="pass">Mật khẩu nhật ký</label><input id="pass" type="password" required autocomplete="current-password" autofocus><button class="primary">Mở khóa</button></form>';
 $('form').onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,submit=form.querySelector('button');if(submit.disabled)return;
 let active=true,undo;
 const timer=setTimeout(async()=>{const rows=await curve;if(active&&form.isConnected)undo=pendingCurve(form,rows)},120);
 submit.disabled=true;submit.textContent='Đang mở nhật ký…';submit.setAttribute('aria-busy','true');
 try{const data=await openPrivate($('#pass').value,performance.now());active=false;$('#pass').value='';enter(data)}catch(err){undo?.();unlocked='';$('#pass')?.focus();msg(err.message)}finally{active=false;clearTimeout(timer);submit.disabled=false;submit.textContent='Mở khóa';submit.removeAttribute('aria-busy')}}
}
let device='',cacheKey=null,pictures=null,entryTiming='',cacheSerial=0;
try{
 device=localStorage.getItem('vtt-device')||crypto.randomUUID();
 localStorage.setItem('vtt-device',device)
}catch{device=''}
const dbReady=new Promise(resolve=>{
 if(!device)return resolve(null);
 const req=indexedDB.open('vtt-private-v1',1);
 req.onupgradeneeded=()=>req.result.createObjectStore('encrypted');
 req.onerror=req.onblocked=()=>resolve(null);
 req.onsuccess=()=>resolve(req.result)
}).catch(()=>null);
async function record(id,value){
 const db=await dbReady;if(!db)return null;
 return new Promise((resolve,reject)=>{
 const tx=db.transaction('encrypted',value===undefined?'readonly':'readwrite');
 const table=tx.objectStore('encrypted');
 const request=value===undefined?table.get(id):table.put(value,id);
 tx.oncomplete=()=>resolve(request.result);
 tx.onabort=tx.onerror=()=>reject(Error('cache'))
 })
}
const utf=new TextEncoder();
async function setKey(base64){
 if(!base64)return null;
 return crypto.subtle.importKey('raw',Uint8Array.from(atob(base64),v=>v.charCodeAt(0)),'AES-GCM',false,['encrypt','decrypt'])
}
async function seal(id,value){
 const key=cacheKey;if(!key)return;
 const n=id==='overview'?++cacheSerial:0;
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const plain=utf.encode(JSON.stringify({saved:Date.now(),value}));
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf.encode(id)},key,plain);
 if(n&&n!==cacheSerial)return;
 await record(id,{cipher,iv})
}
async function unseal(id,row){
 if(!cacheKey||!row)return null;
 const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:row.iv,additionalData:utf.encode(id)},cacheKey,row.cipher);
 const item=JSON.parse(new TextDecoder().decode(raw));
 return Date.now()-item.saved<7*86400000?item.value:null
}
function cacheOverview(){
 const light={};
 for(const [id,{chart,...trade}] of Object.entries(trades))light[id]=trade;
 return seal('overview',{meta,trades:light,pictures}).catch(()=>{})
}
async function photos(id){
 const version=pictures?.[id];
 if(pictures&&!version)return {};
 if(!version||!cacheKey)return api('images',{id});
 const cached=await record(version).then(row=>unseal(version,row)).catch(()=>null);
 if(cached)return cached;
 const images=await api('images',{id,version});
 seal(version,images).catch(()=>{});
 return images
}
function statusText(value){
 last=value;const el=$('#state');if(el){el.textContent=value;el.title=entryTiming}
}
async function openPrivate(password,started){
 const row=await Promise.race([record('overview').catch(()=>null),new Promise(r=>setTimeout(()=>r(null),80))]);
 const data=await api('login',{unlock:password,device,overview:!row});
 unlocked=data.token;
 cacheKey=await setKey(data.cacheKey).catch(()=>null);
 const prior=await unseal('overview',row).catch(()=>null);
 const hit=!!(prior?.meta?.notes&&prior?.trades);
 const r=hit?prior:data.meta?data:await api('overview');
 if(!r.meta||!r.trades)throw Error('Chưa đọc được nhật ký.');
 return {r,hit,started}
}
function enter({r,hit,started}){
 meta=r.meta;trades=r.trades;pictures=r.pictures||null;
 document.body.classList.add('open');resetTimer();
 last=hit?'Đang kiểm tra cập nhật…':'Đã tải dữ liệu trực tuyến';
 home();
 entryTiming=(hit?'Bản mã hóa':'Trực tuyến')+' · '+((performance.now()-started)/1000).toFixed(2)+' giây';
 statusText(last);
 if(hit)sync(true).catch(()=>statusText('Đang dùng bản đã lưu · Chưa đồng bộ'));
 else cacheOverview()
}

async function sync(refresh=false){
 if(syncing||saving||dirty)return;syncing=true;
 try{
 const r=await api('overview');
 if(!unlocked||r.meta.revision<meta.revision)return;
 const changed=r.meta.revision!==meta.revision||Object.keys(r.trades).length!==Object.keys(trades).length||Object.keys(r.trades).some(id=>trades[id]?.pnl!==r.trades[id].pnl||trades[id]?.end!==r.trades[id].end);
 if(dirty||saving||pop.open||current==='quiz'){
  if(changed)statusText('Có cập nhật mới · Hãy đồng bộ sau khi chỉnh sửa');
  else statusText('Đã đồng bộ lúc '+new Date().toLocaleTimeString('vi-VN'));
  return
 }
 if(changed||refresh!==true){
 meta=r.meta;trades=r.trades;pictures=r.pictures||null;home()
 }
 cacheOverview();statusText('Đã đồng bộ lúc '+new Date().toLocaleTimeString('vi-VN'))
 }finally{syncing=false}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&meta&&!current)sync()});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
setInterval(()=>{if(meta&&!document.hidden&&!current&&!pop.open)sync()},90000);
async function save(next,extra={}){
 const r=await api('save',{meta:next,...extra});next.revision=r.revision;meta=next;pictures=r.pictures||null;resetTimer();
 if(extra.images&&pictures?.[extra.id])seal(pictures[extra.id],extra.images).catch(()=>{});
 await cacheOverview()
}
const node=id=>meta.nodes.find(n=>n.id===id);
function chain(id){let a=[];while(id&&node(id)&&a.length<=meta.nodes.length){a.unshift(id);id=node(id).parent}return a}
const path=id=>chain(id).map(i=>node(i).name).join(' › ');
const nodes=()=>meta.nodes.slice().sort((a,b)=>path(a.id).localeCompare(path(b.id),'vi'));
const opt=(v,label,sel)=>'<option value="'+esc(v)+'" '+(v===sel?'selected':'')+'>'+esc(label)+'</option>';
const opts=(sel,skip='')=>nodes().filter(n=>!skip||!chain(n.id).includes(skip)).map(n=>opt(n.id,path(n.id),sel)).join('');
const tags=()=>[...new Set(Object.values(meta.notes).flatMap(n=>n.tags))].sort();
const belongs=(id,n)=>meta.notes[id]?.groups.some(i=>chain(i).includes(n));
function eligible(){
 return Object.keys(trades).sort((a,b)=>trades[b].start-trades[a].start).filter(id=>{
 const t=trades[id],n=meta.notes[id],f=filter;
 return (!f.symbol||t.symbol===f.symbol)&&(!f.side||t.side===f.side)&&(!f.group||(f.group==='none'?!n?.groups.length:belongs(id,f.group)))&&(!f.tag||n?.tags.includes(f.tag))&&(!f.kind||({win:t.pnl>0,loss:t.pnl<0,flat:t.pnl===0,star:n?.star,empty:!n,done:!!n})[f.kind])&&(!f.text||[t.symbol,date(t.start),n?.reason,n?.detail,n?.lesson,...(n?.tags||[]),...(n?.groups||[]).map(path)].join(' ').toLowerCase().includes(f.text.toLowerCase()))
 })
}
let order=[],seq=0,saving=false,activePhoto='15',remember='',observer;
function leave(){
 if(saving)return false;
 return !dirty||confirm('Bỏ các thay đổi chưa lưu của lệnh này?')
}
function home(){
 observer?.disconnect();seq++;current='';dirty=false;editing=null;
 const active=Object.values(filter).filter(Boolean).length;
 app.innerHTML='<div class="deskhead"><h1>Nhật ký giao dịch</h1><div class="deskTabs">'+[['library','Tổng quan'],['groups','Quản lý lý do']].map(([id,v])=>button(id,v,id===view?'active':'')).join('')+'</div><span class="space"></span><small id="state">'+esc(last)+'</small>'+button('sync','Đồng bộ')+button('filters','Bộ lọc'+(active?' · '+active:''),active?'active':'')+button('quiz','Ôn bài','primary')+'</div><div id="body"></div>';
 $('#state').title=entryTiming;on('sync',sync);on('quiz',()=>{if(leave()){dirty=false;editing=null;seq++;observer?.disconnect();quiz()}});on('filters',showFilters);
 for(const k of ['library','groups'])on(k,()=>{if(leave()){remember='';view=k;home()}});
 const body=$('#body'),ids=eligible();
 if(view==='groups')return groups(body);

 order=ids.sort((a,b)=>trades[a].end-trades[b].end||a.localeCompare(b,'en',{numeric:true}));
 if(!ids.length){
 body.innerHTML='<div class="panel">Chưa có lệnh phù hợp. '+(active?button('clear','Xóa bộ lọc'):'Chưa có dữ liệu lệnh từ máy MT5.')+'</div>';
 on('clear',()=>{filter={};home()});return
 }
 body.innerHTML='<div class="curve"><div class="bar"><div class="wrap"><strong>PnL tích lũy'+(active?' · đã lọc':'')+'</strong>'+cash(ids.reduce((s,i)=>s+trades[i].pnl,0))+'<small>'+ids.length+' lệnh</small></div><small id="legend"><i></i> Lãi &nbsp; <i></i> Lỗ &nbsp; <i></i> Đang xem</small></div><div id="rail"><div id="plot"></div></div><div id="hint" hidden></div></div><section id="entry"></section>';
 drawCurve();observer=new ResizeObserver(drawCurve);observer.observe($('#rail'));
 const wanted=linkedTrade()||remember; if(ids.includes(wanted))choose(wanted);else overview()
}
function showFilters(){
  const select=(k,title,html)=>'<select aria-label="'+title+'" data-filter="'+k+'">'+opt('',title,filter[k])+html+'</select>';
 const filterHTML='<div class="filters"><input placeholder="Tìm ghi chú, ngày, mã…" value="'+esc(filter.text)+'" id="find">'+select('group','Mọi lý do',opt('none','Chưa gắn nhóm',filter.group)+opts(filter.group))+select('tag','Mọi thẻ',tags().map(x=>opt(x,x,filter.tag)).join(''))+select('symbol','Sản phẩm',[...new Set(Object.values(trades).map(t=>t.symbol))].sort().map(x=>opt(x,x,filter.symbol)).join(''))+select('side','Hướng',['BUY','SELL'].map(x=>opt(x,x,filter.side)).join(''))+select('kind','Trạng thái',Object.entries({empty:'Chưa ghi',done:'Đã ghi',star:'★ Quan trọng',win:'Lãi',loss:'Lỗ',flat:'Hòa'}).map(([k,v])=>opt(k,v,filter.kind)).join(''))+button('clear','Xóa lọc')+'</div>';
 modal('<h2>Lọc lệnh</h2>'+filterHTML+button('applyFilter','Áp dụng','primary'));
 function apply(f){if(!leave())return;filter=f;remember='';pop.close();home()}
 on('clear',()=>apply({}));on('applyFilter',()=>apply({text:$('#find').value.trim(),...Object.fromEntries(all('[data-filter]').map(el=>[el.dataset.filter,el.value]))}))
}
function drawCurve(){renderCurve(trades,order,choose,current)}
function renderCurve(trades,order,choose,current){
 const plot=$('#plot'),rail=$('#rail');if(!plot||!rail.clientWidth)return;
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
 const t=trades[id];return '<button class="point '+(t.pnl>0?'win':t.pnl<0?'loss':'flat')+'" data-id="'+id+'" aria-label="'+esc(t.symbol+' · '+date(t.end)+' · '+t.pnl+' USD')+'" aria-pressed="'+(id===current)+'" style="left:'+x(i+1)+'px;top:'+y(values[i+1])+'px"></button>'
 }).join('');
 all('.point').forEach((b,i)=>{
 const id=b.dataset.id,t=trades[id];
 b.onclick=()=>choose(id);
 b.onkeydown=e=>{const d={ArrowRight:1,ArrowLeft:-1}[e.key];if(d&&order[i+d]){e.preventDefault();all('.point')[i+d].focus();choose(order[i+d])}};
 b.onfocus=b.onmouseenter=()=>{const tip=$('#hint'),r=b.getBoundingClientRect();tip.innerHTML='<strong>'+esc(t.symbol)+' · '+t.side+'</strong> '+cash(t.pnl)+'<br>'+date(t.end)+' · Lũy kế '+values[i+1].toFixed(2)+' $';tip.hidden=false;tip.style.left=Math.max(6,Math.min(innerWidth-tip.offsetWidth-6,r.left-tip.offsetWidth/2))+'px';tip.style.top=Math.max(5,r.top-tip.offsetHeight-4)+'px'};
 b.onblur=b.onmouseleave=()=>$('#hint')?.setAttribute('hidden','')
 });
 rail.onscroll=()=>{if($('#hint'))$('#hint').hidden=true};if(meta)markPoint()
}
function markPoint(){
 all('.point').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.id===current)));
 const rail=$('#rail'),p=$('.point[aria-pressed=true]');if(!p)return;
 rail.scrollLeft=0
}
const pills=n=>[...(n?.groups||[]).map(path),...(n?.tags||[]).map(x=>'#'+x)].map(x=>'<span class="tag">'+esc(x)+'</span>').join('');
function overview(){
 seq++;current=remember='';editing=null;dirty=false;markPoint();
 const area=$('#entry'),data=new Map();
 const hasReason=i=>!!(meta.notes[i]?.reason?.trim()||meta.notes[i]?.groups.length||meta.notes[i]?.tags.length);
 const missing=order.filter(i=>!hasReason(i)),stars=order.filter(i=>meta.notes[i]?.star);
 for(const i of order){
 const n=meta.notes[i];if(!hasReason(i))continue;
 const labels=[...n.groups.filter(k=>!n.groups.some(other=>other!==k&&chain(other).includes(k))).map(path),...n.tags.map(t=>'#'+t)];
 if(!labels.length)labels.push(n.reason.trim().split('\n')[0].replace(/^[-• ]+/,'')||n.reason.trim());
 for(const label of new Set(labels)){
 if(!data.has(label))data.set(label,[]);
 data.get(label).push(i)
 }
 }
 const rows=Array.from(data.entries()).sort((a,b)=>b[1].length-a[1].length);
 area.innerHTML='<div class="bar overviewTitle"><strong>Tổng quan nhật ký</strong><small>Chọn một điểm trên đồ thị để xem ghi chú</small></div><div class="workspace summaryGrid"><div class="panel summaryPanel"><div class="row"><h3>Lý do vào lệnh</h3>'+button('manage','Quản lý lý do','link')+'</div><div class="reasonRow labels"><span>Điều kiện</span><span>Số lệnh</span><span>PnL ròng</span></div><div class="rowList">'+(rows.map(([label,ids],i)=>'<button data-r="'+i+'" class="reasonRow"><span>'+esc(label)+'</span><span>'+ids.length+'</span>'+cash(ids.reduce((s,k)=>s+trades[k].pnl,0))+'</button>').join('')||'<p class="muted">Chọn một chấm để ghi lý do đầu tiên.</p>')+'</div><small>Một lệnh có thể xuất hiện ở nhiều điều kiện.</small></div><div class="panel summaryPanel"><div class="row"><h3>Tiến độ ghi chú</h3><b class="gold">'+(order.length-missing.length)+' / '+order.length+'</b></div><progress max="'+order.length+'" value="'+(order.length-missing.length)+'"></progress><div class="wrap">'+button('pending','Chưa ghi · '+missing.length)+button('marked','★ Quan trọng · '+stars.length)+button('allTrades','Tất cả')+'</div><div class="rowList" id="tasks"></div></div></div>';
 function list(ids,key){
 all('[data-r],#pending,#marked,#allTrades').forEach(b=>b.classList.toggle('active',b.id===key||'r'+b.dataset.r===key));
 $('#tasks').innerHTML=ids.slice().reverse().map(i=>'<button class="task" data-trade="'+i+'"><b>'+esc(trades[i].symbol)+'</b><small>'+date(trades[i].end)+'</small>'+cash(trades[i].pnl)+'</button>').join('')||'<p class="muted">Không có lệnh trong mục này.</p>';
 all('[data-trade]').forEach(b=>b.onclick=()=>choose(b.dataset.trade))
 }
 all('[data-r]').forEach(b=>b.onclick=()=>list(rows[+b.dataset.r][1],'r'+b.dataset.r));
 on('pending',()=>list(missing,'pending'));on('marked',()=>list(stars,'marked'));on('allTrades',()=>list(order,'allTrades'));on('manage',()=>{view='groups';home()});
 list(missing.length?missing:order,missing.length?'pending':'allTrades')
}
function linkedTrade(){
 const h=location.hash.slice(1);if(!h.startsWith('close='))return '';
 const [index,day,value]=h.slice(6).split('/');
 if(!order.length||syncing)return '';
 history.replaceState(null,'',location.pathname);
 const id=order[Number(index)-1];
 if(id&&new Date(trades[id].end*1000).toISOString().slice(0,10)===day&&Math.round(trades[id].pnl*100)===Number(value))return id;
 msg('Lệnh chưa khớp với bản web. Kiểm tra lại sau khi đồng bộ.');return ''
}
window.addEventListener('hashchange',()=>{if(meta&&leave()){filter={};view='library';remember='';home()}});
function groups(el){
 el.innerHTML='<div class="panel"><div class="bar"><h2>Quản lý lý do</h2>'+button('add','＋ Tạo nhóm','primary')+'</div><p class="muted">Gom những lý do tương tự thành nhóm, rồi thêm từng điều kiện cụ thể. Một lệnh có thể được gắn nhiều nhánh.</p>'+nodes().map(n=>'<div class="bar pad"><span class="note">'+esc(path(n.id))+' · '+Object.keys(trades).filter(i=>belongs(i,n.id)).length+' lệnh</span><div class="wrap"><button data-add="'+n.id+'">＋ Nhánh</button><button data-edit="'+n.id+'">Sửa / gộp</button></div></div>').join('')+'</div>';
 on('add',()=>nodeForm());all('[data-add]').forEach(b=>b.onclick=()=>nodeForm('',b.dataset.add));all('[data-edit]').forEach(b=>b.onclick=()=>nodeForm(b.dataset.edit))
}
function nodeForm(id='',parent='',done=home){
 const item=node(id);
 modal('<h2>'+(item?'Sửa phân loại':'Thêm phân loại')+'</h2><label>Tên nhóm / điều kiện</label><input id="name" maxlength="100" value="'+esc(item?.name)+'"><label>Nằm trong</label><select id="parent">'+opt('','Nhóm gốc')+opts(item?.parent||parent,id)+'</select> '+button('storeNode','Lưu','primary')+(item?'<hr><label>Chuyển tất cả lệnh và nhánh con sang nhóm khác</label><select id="dest">'+opt('','Chọn đích')+opts('',id)+'</select> '+button('merge','Gộp nhóm'):''));
 $('#name').focus();
 async function apply(merge){
 const next=structuredClone(meta),name=$('#name').value.trim(),p=$('#parent').value,uid=id||crypto.randomUUID();
 if(merge){
 const target=$('#dest').value;if(!target||!confirm('Gộp vào '+path(target)+' và bỏ tên nhóm cũ?'))return;
 next.nodes=next.nodes.filter(n=>n.id!==id);next.nodes.forEach(n=>{if(n.parent===id)n.parent=target});
 for(const n of Object.values(next.notes))n.groups=[...new Set(n.groups.map(i=>i===id?target:i))];
 }else{
 if(!name)return msg('Nhập tên phân loại.');
 next.nodes=next.nodes.filter(n=>n.id!==uid);next.nodes.push({id:uid,name,parent:p})
 }
 if(next.nodes.some((n,i,a)=>a.slice(i+1).some(m=>m.parent===n.parent&&m.name.toLowerCase()===n.name.toLowerCase())))return msg('Tên trùng trong cùng nhánh. Hãy đổi tên trước.');
 await save(next);pop.close();if(merge)filter={};done(uid)
 }
 on('storeNode',()=>apply(false));on('merge',()=>apply(true))
}
function draw(c,bars,mini=false){
 const W=c.width=Math.max(600,Math.round(c.clientWidth*2)),H=c.height=Math.max(300,Math.round(c.clientHeight*2)),g=c.getContext('2d');
 const lo=Math.min(...bars.flatMap(b=>[b[3],b[5]??b[3],b[6]??b[3]])),hi=Math.max(...bars.flatMap(b=>[b[2],b[5]??b[2],b[6]??b[2]]));
 const step=(W-32)/bars.length,X=i=>16+(i+.5)*step,Y=v=>24+(hi-v)/(hi-lo||1)*(H-(mini?46:88));
 g.fillStyle='#080f1e';g.fillRect(0,0,W,H);g.font='22px Segoe UI';
 const span=bars.at(-1)[0]-bars[0][0];
 for(let i=0;i<5;i++){let x=X(Math.floor(bars.length*i/5));g.fillStyle='#182438';g.fillRect(x,0,1,H);g.fillRect(0,H*(i+1)/6,W,1);if(!mini){g.fillStyle='#a2b1c9';g.fillText(new Date(bars[Math.floor(bars.length*i/5)][0]*1000).toISOString().slice(span>86400*90?0:span>86400*4?5:11,span>86400*90?7:span>86400*4?10:16),x,H-14)}}
 bars.forEach(([t,o,h,l,c],i)=>{g.fillStyle=c>=o?'#4bdabc':'#fc7987';g.fillRect(X(i),Y(h),1.6,Math.max(1,Y(l)-Y(h)));g.fillRect(X(i)-step*.33,Math.min(Y(o),Y(c)),Math.max(1,step*.66),Math.max(2,Math.abs(Y(o)-Y(c))))});
 for(const [j,col] of [[5,'#ffcf7c'],[6,'#94adff']]){g.lineWidth=mini?1.8:2.5;g.strokeStyle=col;g.beginPath();bars.forEach((b,i)=>{if(b[j]!=null)g.lineTo(X(i),Y(b[j]))});g.stroke()}
}
// The original slot IDs also identify saved photos, independently of the displayed timeframe.
const frames=['15','3'];
const intervals=['M3','M15'];
const defaults={15:'M15',3:'M3',library:'M3'};
const tf=k=>{const v=localStorage.getItem('journal.frame.'+k);return intervals.includes(v)?v:defaults[k]};
const keyOf=f=>f==='M3'||f==='M15'?f.slice(1):f;
const barsOf=(t,k)=>t.chart[keyOf(tf(k))];
function selector(k){
 return '<select id="tf'+k+'" aria-label="Khung thời gian '+(k==='library'?'thư viện':k==='15'?'trên':'dưới')+'">'+intervals.map(f=>opt(f,f,tf(k))).join('')+'</select>'
}
async function fetchBars(ids,f){
 const key=keyOf(f),missing=ids.filter(i=>!trades[i].chart[key]);
 if(!missing.length)return;
 const data=await api('candles',{frame:f,ids:missing});
 for(const [id,bars] of Object.entries(data))if(bars&&trades[id])trades[id].chart[key]=bars
}
function clickable(el,fn){
 el.tabIndex=0;el.setAttribute('role','button');el.classList.add('zoomable');el.title='Bấm để phóng to';
 el.onclick=e=>{e.stopPropagation();fn()};
 el.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();e.stopPropagation();fn()}}
}
function enlarge(title,bars,src,editId){
 modal('<div class="bar"><h2>'+esc(title)+'</h2><div class="wrap">'+button('minus','−')+button('fit','100%')+button('plus','+')+(editId?button('goNote','Ghi chú →','primary'):'')+'</div></div><div class="zoomstage">'+(bars?'<canvas id="big"></canvas>':'<img id="big" alt="Ảnh ghi chú">')+'</div><small>Cuộn để thu phóng · Kéo để di chuyển · Bấm đúp để đặt lại</small>',true);
 const c=$('#big'),stage=$('.zoomstage');if(bars)draw(c,bars);else c.src=src;
 let level=1,x=0,y=0,drag;
 function apply(){
 const dx=stage.clientWidth*(level-1)/2,dy=stage.clientHeight*(level-1)/2;
 x=Math.min(dx,Math.max(-dx,x));y=Math.min(dy,Math.max(-dy,y));
 c.style.transform='translate('+x+'px,'+y+'px) scale('+level+')';$('#fit').textContent=Math.round(level*100)+'%';
 }
 function zoom(r,px=0,py=0){const z=Math.min(6,Math.max(1,level*r));x=px+(x-px)*z/level;y=py+(y-py)*z/level;level=z;apply()}
 on('plus',()=>zoom(1.4));on('minus',()=>zoom(1/1.4));on('fit',()=>zoom(0));stage.ondblclick=()=>zoom(0);
 stage.onwheel=e=>{e.preventDefault();const r=stage.getBoundingClientRect();zoom(e.deltaY>0?1/1.18:1.18,e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)};
 stage.onpointerdown=e=>{stage.setPointerCapture(e.pointerId);drag=[e.clientX-x,e.clientY-y]};
 stage.onpointermove=e=>{if(drag){x=e.clientX-drag[0];y=e.clientY-drag[1];apply()}};
 stage.onlostpointercapture=()=>drag=null;
 if(editId)on('goNote',()=>{pop.close();edit(editId)})
}
function charts(t,editMode=false){
 return '<div class="stack"><small>Nến đã đóng trước lệnh · <span class="gold">EMA9</span> · <span style="color:#94adff">WMA45</span></small>'+frames.map(k=>'<div><div class="row">'+selector(k)+'<small id="count'+k+'"></small></div><div class="chart" id="chart'+k+'"></div>'+(editMode?'<div class="wrap">'+button('paint'+k,'Vẽ lên biểu đồ','link')+button('upload'+k,'＋ Ảnh riêng','link')+'<input hidden type="file" id="file'+k+'" accept="image/png,image/jpeg,image/webp"></div><div id="photo'+k+'"></div>':'')+'</div>').join('')+'</div>'
}
function mountCharts(t){
 const id=Object.keys(trades).find(i=>trades[i]===t);
 for(const k of frames){
 const sel=$('#tf'+k),box=$('#chart'+k),count=$('#count'+k),pen=$('#paint'+k);
 async function show(){
 const f=sel.value;localStorage.setItem('journal.frame.'+k,f);
 box.innerHTML='';count.textContent='Đang tải…';if(pen)pen.disabled=true;
 try{await fetchBars([id],f)}catch(e){msg(e.message)}
 if(!box.isConnected||sel.value!==f)return;
 const b=trades[id].chart[keyOf(f)];
 if(!b){count.textContent='Chưa đủ nến hoặc MT5 chưa kết nối';box.innerHTML=button('retry'+k,'Thử lại');on('retry'+k,show);return}
 count.textContent=b.length+' nến · '+date(b[0][0])+' — '+date(b.at(-1)[0]);
 box.innerHTML='<canvas id="c'+k+'" aria-label="Phóng to '+f+'"></canvas>'+button('big'+k,'Phóng to');
 const c=$('#c'+k),big=()=>enlarge(t.symbol+' · '+f,b);
 draw(c,b);clickable(c,big);on('big'+k,big);if(pen)pen.disabled=false
 }
 sel.onchange=show;show()
 }
}
async function paint(k,src){
 const label=src===editing.images[k]?(editing.labels[k]||''):'';
 let img;if(src){img=new Image();img.src=src;await img.decode()}
 modal('<h2>Ghi chú '+esc(label)+'</h2><div class="wrap">'+button('arrow','↗ Mũi tên','active')+button('circle','◯ Khoanh vùng')+'<input aria-label="Màu nét" type="color" id="color" style="width:65px;height:42px" value="#ffce73">'+button('undo','Hoàn tác')+button('use','Dùng ảnh này','primary')+'</div><p class="muted">Kéo trên ảnh để đánh dấu. Sau đó lưu ghi chú của lệnh.</p><canvas id="art"></canvas>',true);
 const c=$('#art'),g=c.getContext('2d');if(img){const r=Math.min(1,2400/Math.max(img.width,img.height));c.width=img.width*r;c.height=img.height*r;g.drawImage(img,0,0,c.width,c.height)}else draw(c,barsOf(trades[current],k));
 c.style.height='auto';c.style.width='min(100%, '+(65*c.width/c.height)+'vh)';c.style.margin='auto';
 const base=document.createElement('canvas');base.width=c.width;base.height=c.height;base.getContext('2d').drawImage(c,0,0);
 let tool='arrow',lines=[],stroke;
 function redraw(){
 g.drawImage(base,0,0);g.lineWidth=Math.max(2,c.width/420);g.lineCap='round';
 for(const {a,b,mode,color} of lines){
 const [x,y]=a,[u,v]=b;g.strokeStyle=color;g.beginPath();
 if(mode==='circle')g.ellipse((x+u)/2,(y+v)/2,Math.abs(u-x)/2,Math.abs(v-y)/2,0,0,Math.PI*2);
 else{g.moveTo(x,y);g.lineTo(u,v);const angle=Math.atan2(v-y,u-x);for(const h of [-.5,.5]){g.moveTo(u,v);g.lineTo(u-g.lineWidth*5*Math.cos(angle+h),v-g.lineWidth*5*Math.sin(angle+h))}}
 g.stroke()}
 }
 const pos=e=>{const b=c.getBoundingClientRect();return [(e.clientX-b.left)*c.width/b.width,(e.clientY-b.top)*c.height/b.height]};
 for(const v of ['circle','arrow'])on(v,()=>{tool=v;$('#circle').classList.toggle('active',v==='circle');$('#arrow').classList.toggle('active',v==='arrow')});
 c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);stroke={a:pos(e),b:pos(e),mode:tool,color:$('#color').value};lines.push(stroke)};
 c.onpointermove=e=>{if(stroke){stroke.b=pos(e);redraw()}};
 c.onpointerup=c.onpointercancel=()=>stroke=null;
 on('undo',()=>{lines.pop();redraw()});on('use',()=>{editing.labels[k]=label;editing.images[k]=c.toDataURL('image/webp',.95);dirty=true;pop.close();photo(k)})
}
function tradeHead(t){return '<div class="bar"><h2>'+esc(t.symbol)+' · '+t.side+' &nbsp; '+cash(t.pnl)+'</h2><span>'+t.volume+' lot</span></div><p class="muted">Vào '+date(t.start)+' @ '+t.price+' &nbsp; → &nbsp; Đóng '+date(t.end)+' @ '+t.exit+' · Giờ MT5</p>'}
const fields={reason:'Lý do vào lệnh',detail:'Điều kiện nào khác các lần trước?',lesson:'Bài học sau giao dịch'};
function checks(selected){
 $('#checks').innerHTML=nodes().map(n=>'<label><input type="checkbox" value="'+n.id+'" '+(selected.includes(n.id)?'checked':'')+'>'+esc(path(n.id))+'</label>').join('')||'<small>Chưa có nhóm. Tạo phương pháp hoặc điều kiện đầu tiên.</small>'
}
const checked=()=>all('#checks input:checked').map(e=>e.value);
function edit(id){remember=id;view='library';home()}
function photo(k){
 activePhoto=k;
 const im=editing.images[k],label=editing.labels[k]||'';
 $('#pic').innerHTML=im?'<img alt="Ảnh ghi chú '+esc(label)+'" src="'+im+'">':'<button class="empty" id="pick"><b>＋ Thêm ảnh của bạn</b><span>Dán bằng Ctrl+V hoặc chọn ảnh từ máy</span></button>';
 $('#tools').innerHTML=frames.map((key,i)=>button('slot'+key,'Ảnh '+(i+1)+(editing.images[key]?' •':''),key===k?'active':'')).join('')+'<span class="space"></span>'+(im?button('change','Vẽ thêm','link')+button('replace','Thay ảnh','link')+button('remove','Bỏ ảnh','link'):'');
 for(const key of frames)on('slot'+key,()=>photo(key));
 if(im)clickable($('#pic img'),()=>enlarge('Ảnh ghi chú'+(label?' · '+label:''),null,im));
 on('change',()=>paint(k,im));on('replace',()=>$('#file').click());on('pick',()=>$('#file').click());
 on('remove',()=>{if(confirm('Bỏ ảnh ghi chú này?')){delete editing.images[k];delete editing.labels[k];dirty=true;photo(k)}})
}
async function attachFile(f){
 if(!f||!editing)return;
 if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>20000000)return msg('Chọn ảnh PNG, JPG hoặc WebP dưới 20 MB.');
 const k=activePhoto;
 if(editing.images[k]&&!confirm('Thay ảnh đang xem bằng ảnh mới?'))return;
 const url=URL.createObjectURL(f);try{await paint(k,url)}finally{URL.revokeObjectURL(url)}
}
async function choose(id){
 if(!id||id===current||!leave())return;
 const ticket=++seq;dirty=false;editing=null;current=remember=id;markPoint();$('#hint').hidden=true;
 const t=trades[id],i=order.indexOf(id),n=meta.notes[id]||{groups:[],tags:[]};
 const entry=$('#entry');
 entry.innerHTML='<div class="tradebar"><div class="wrap"><strong>'+esc(t.symbol)+'</strong><b class="'+(t.side==='BUY'?'plus':'minus')+'">'+t.side+'</b><span>'+t.volume+' lot</span>'+cash(t.pnl)+'</div><small>Vào '+date(t.start)+' @ '+t.price+' &nbsp; → &nbsp; Đóng '+date(t.end)+' @ '+t.exit+'</small><div class="wrap">'+button('overview','← Tổng quan','link')+button('prev','‹')+'<span>'+(i+1)+' / '+order.length+'</span>'+button('nextTrade','›')+'</div></div><div class="workspace"><section class="gallery"><div id="pic">Đang mở ảnh…</div><div id="tools"></div><input id="file" type="file" hidden accept="image/png,image/jpeg,image/webp"></section><section id="notes"><div id="subtabs">'+[['reason','Lý do vào lệnh'],['detail','Điểm khác'],['lesson','Bài học']].map(([key,title])=>button('tab'+key,title+(key!=='reason'&&n[key]?' •':''))).join('')+'</div>'+Object.entries(fields).map(([key,title])=>'<textarea id="'+key+'" aria-label="'+title+'" placeholder="'+title+'…">'+esc(n[key])+'</textarea>').join('')+'<div id="classify"><div class="row"><b>Lý do thường gặp</b>'+button('newNode','＋ Thêm lý do','link')+'</div><div class="checks" id="checks"></div><input aria-label="Thẻ điều kiện" placeholder="Thẻ điều kiện, cách nhau bằng dấu phẩy" id="tags" value="'+esc(n.tags.join(', '))+'"></div><div class="row actions"><label><input type="checkbox" id="star" '+(n.star?'checked':'')+'> ★ Quan trọng</label>'+button('save','Lưu ghi chú','primary')+'</div></section></div>';
 const tabs=Object.keys(fields);
 const tab=name=>{$('#classify').hidden=name!=='reason';tabs.forEach(key=>{$('#'+key).hidden=name!==key;$('#tab'+key).classList.toggle('active',name===key)})};
 tabs.forEach(k=>on('tab'+k,()=>tab(k)));tab('reason');
 on('overview',()=>{if(leave())overview()});
 $('#prev').disabled=!i;$('#nextTrade').disabled=i===order.length-1;
 on('prev',()=>choose(order[i-1]));on('nextTrade',()=>choose(order[i+1]));
 checks(n.groups);$('#notes').oninput=()=>dirty=true;$('#save').disabled=true;
 on('newNode',()=>nodeForm('',checked().at(-1)||'',uid=>{checks([...checked(),uid]);dirty=true}));
 let images;
 try{images=await photos(id)}catch(e){if(ticket===seq)$('#pic').textContent='Không đọc được ảnh. Mở lại lệnh để thử lại.';throw e}
 if(ticket!==seq)return;
 editing={images,labels:{...n.labels}};photo(images['15']?'15':images['3']?'3':'15');
 $('#file').onchange=e=>{const f=e.target.files[0];e.target.value='';attachFile(f)};
 $('#save').disabled=false;
 on('save',async()=>{
 const note={...n,groups:checked(),tags:[...new Set($('#tags').value.split(',').map(s=>s.trim().replace(/^#/,'')).filter(Boolean))],star:$('#star').checked};
 for(const k in fields)note[k]=$('#'+k).value.trim();
 const next=structuredClone(meta);note.labels=editing.labels;note.cover=editing.images['15']?'15':editing.images['3']?'3':'';next.notes[id]=note;
 saving=true;entry.inert=true;
 try{await save(next,{id,images:editing.images});dirty=false;msg('Đã lưu ghi chú và hình ảnh.')}finally{saving=false;entry.inert=false}
 })
}
let previous='';
async function quiz(){
 let ids=eligible();
 if(!ids.length)return msg('Không có lệnh trong bộ lọc này.');
 if(ids.length>1)ids=ids.filter(i=>i!==previous);
 const id=ids[Math.floor(Math.random()*ids.length)],t=trades[id];current='quiz';previous=id;
 if(!t.chart){
 const ticket=++seq;
 app.innerHTML=button('back','← Nhật ký','link')+'<p role="status">Đang tải biểu đồ ôn bài…</p>';
 on('back',home);
 try{
 const chartsById=await api('charts');
 if(ticket!==seq||current!=='quiz')return;
 for(const [key,trade] of Object.entries(trades))trade.chart=chartsById[key]||{};
 }catch(e){if(ticket===seq){home();msg(e.message)}return}
 }
 app.innerHTML=button('back','← Nhật ký','link')+'<h1>Ôn bài</h1><div class="split">'+charts(t)+'<div class="panel"><h2>'+esc(t.symbol)+'</h2><p>Đây là trường hợp nào? Bạn sẽ xử lý thế nào và vì sao?</p><textarea id="answer" placeholder="Viết nhận định trước khi xem lại…" rows="6"></textarea><small>Nhận định ôn tập chỉ giữ trong lượt này.</small><div class="bar pad">'+button('reveal','Xem lại giao dịch','primary')+button('next','Lệnh khác →')+'</div><div id="result"></div></div></div>';
 scrollTo(0,0);mountCharts(t);on('back',home);on('next',quiz);
 on('reveal',async()=>{const result=$('#result'),n=meta.notes[id],imgs=await photos(id);if(!result.isConnected)return;
 $('#reveal').disabled=true;$('#answer').readOnly=true;
 result.innerHTML=tradeHead(t)+pills(n)+(n?Object.entries(fields).map(([k,v])=>'<h3>'+v+'</h3><p class="note">'+esc(n[k]||'—')+'</p>').join(''):'<p>Chưa có ghi chú.</p>')+frames.map(k=>imgs[k]?'<img alt="'+esc(n?.labels?.[k]||'Ảnh ghi chú')+'" src="'+imgs[k]+'">':'').join('')+button('edit','Mở ghi chú');
 result.querySelectorAll('img').forEach(im=>clickable(im,()=>enlarge('Ảnh ghi chú · '+im.alt,null,im.src)));
 on('edit',()=>edit(id))})
}
start();


