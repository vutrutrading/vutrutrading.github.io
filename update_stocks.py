"""Vietnam cash and stock events. Run from repository root."""
import io,json,re,unicodedata,datetime as dt,urllib.request as http
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from lxml import html
from urllib.parse import urljoin,urlsplit
from statistics import mean


now=dt.datetime.now(dt.timezone(dt.timedelta(hours=7)))
today=now.date()
calendar='https://fingami.io.vn/lich-chia-co-tuc'
news='https://cafef.vn/du-lieu/tin-doanh-nghiep.chn'
file=Path('stocks.json')
def get(url):
    with http.urlopen(http.Request(url,headers={'User-Agent':'Mozilla/5.0 (compatible; VuTruTrading calendar)'}),timeout=12) as response:
        data=response.read(12582913)
        if len(data)>12582912: raise ValueError('oversized')
        return data
def page(url):
    return html.fromstring(get(url).decode('utf-8'))
def date(text):
    match=re.search(r'\d{2}/\d{2}/\d{4}',text)
    return dt.datetime.strptime(match[0],'%d/%m/%Y').date().isoformat() if match else ''
def num(x):
    return round(float(x.replace(',','.')),5)
def rights(doc):
    result={}
    for tr in doc.xpath('//tr[td]'):
        td=[' '.join(a.text_content().split()) for a in tr.xpath('./td')]
        if len(td)!=7: continue
        code,ex,record,kind,value,_,pay=td
        if not re.fullmatch('[A-Z0-9]{3}',code) or kind not in ('Tiền mặt','Cổ phiếu','Cổ phiếu thưởng'): continue
        if not date(ex) or not date(record): continue
        key=code+date(record)
        r=result.setdefault(key,dict(code=code,ex=date(ex),estimated='*' in ex,record=date(record),url=f'https://fingami.io.vn/co-phieu/{code}/co-tuc'))
        if kind=='Tiền mặt':
            r['cash']=float(value.split()[0].replace(',',''))
            r['pay']=date(pay)
        else:
            ratio=re.search(r'([\d.,]+)\s*:\s*([\d.,]+)',value)
            pct=re.search(r'([\d.,]+)%',value)
            if pct: r['shares']=num(pct[1])
            elif ratio:
                a,b=ratio.groups()
                r['shares']=round(100*num(b.replace('.','') if ',' in b else b)/num(a.replace('.','')),5)
            else: r['ratio']=value[:35]
            r['trade']=date(pay)
    if not result: raise ValueError('No rights parsed, preserving previous snapshot')
    return result

def trend(code):
    prices={}
    try:
        for i in [1,2,3]:
            url=f'https://cafef.vn/du-lieu/Ajax/PageNew/DataHistory/PriceHistory.ashx?Symbol={code}&PageIndex={i}&PageSize=30'
            rows=json.loads(get(url))['Data']['Data']
            for row in rows:
                if row.get('Symbol')!=code: continue
                day=dt.date.fromisoformat(date(row['Ngay']))
                friday=day+dt.timedelta(days=4-day.weekday())
                if friday>=today or not row.get('GiaDieuChinh') or day.weekday()>4: continue
                prices[friday]=max(prices.get(friday,(dt.date.min,0)),(day,float(row['GiaDieuChinh'])))
            if len(prices)>=11: break
        points=[prices[d] for d in sorted(prices,reverse=True)[:11]]
        if len(points)<11 or (today-points[0][0]).days>12 or (today-points[-1][0]).days>100: return code,None
        p=[v for _,v in points]
        fast,slow=mean(p[:4]),mean(p[:10])
        state='Tăng' if p[0]>fast>slow and p[0]>p[10] else 'Giảm' if p[0]<fast<slow and p[0]<p[10] else 'Đi ngang'
        return code,dict(state=state,week=str(points[0][0]))
    except Exception as exc:
        print('W1',code,str(exc)[:70])
        return code,None

def attach_vsd(pair):
    day,events=pair
    try:
        d=dt.date.fromisoformat(day).strftime('%d/%m/%Y')
        doc=page('https://vsdc.vn/lich-giao-dich?tab=LICH_THQ&date='+d)
        for a in doc.xpath('//tr//a[@href]'):
            title=' '.join(a.text_content().split())
            if not re.search('cổ tức|cổ phiếu thưởng|tăng vốn cổ phần từ nguồn',title,re.I):continue
            if not re.fullmatch(r'/(?:vi/)?ad1?/\d+',a.get('href')) or re.search('hủy|huỷ|tạm dừng',title,re.I):continue
            for event in events:
                if title.split(':')[0].strip()==event['code'] and d in a.xpath('ancestor::tr')[0].text_content():
                    event['url']='https://vsdc.vn/vi/ad/'+a.get('href').split('/')[-1]
    except Exception as exc:print('VSDC',day,exc)

def clean(s):
    return ' '.join(''.join(c for c in unicodedata.normalize('NFD',s.lower().replace('đ','d')) if not unicodedata.combining(c)).split())

def parse_plan(code,title,body,url):
    s=clean(body)
    approved=bool(re.search(r'nghi quyet (?:dhdcd|dai hoi dong co dong)',clean(title))) and 'du thao' not in clean(title)
    match=re.search(r'(?:ngay|,)\s*(\d{1,2})\s*thang\s*(\d{1,2})\s*nam\s*(20\d{2})',s[:900])
    meeting=''
    if match and approved and re.search(r'nghi quyet.{0,90}(?:dhdcd|dai hoi dong co dong)',s[:1250]):
        d,m,y=map(int,match.groups())
        day=dt.date(y,m,d)
        if 0<=(today-day).days<=21: meeting=str(day)
    result=[]
    for hit in re.finditer(r'(?:chia|tra|tam ung) co tuc(?: (?:dot \d|nam 20\d\d)){0,2} (?:bang )?(tien mat|co phieu)\b([^%]{0,85})?(\d+(?:[.,]\d+)?)\s*%',s):
        window=s[max(0,hit.start()-45):hit.end()]
        if re.search(r'da (?:chi |thuc hien |tam ung|tra)|toi da|toi thieu|thuc hien nam truoc',window):continue
        value=re.search(r'(\d+(?:[.,]\d+)?)\s*%$',hit[0])[1]
        if 'nghi quyet' in clean(title) and not meeting:continue
        if re.search(r'\d+\s*(?:dong|vnd)|;',hit[2] or ''): continue
        when=re.search(r'(?:quy (?:i{1,3}|iv|[1-4])|thang \d{1,2})(?:/| nam )(20\d\d)',s[hit.end():hit.end()+200])
        if not when or int(when[1])<today.year:continue
        period=when[0].replace('quy','Quý').replace('thang','Tháng').replace(' nam ','/').upper()
        month=period.split('/')[0].split()[-1]
        period_end={'I':3,'II':6,'III':9,'IV':12}.get(month)
        if not period_end:period_end=int(month)*(3 if period.startswith('QUÝ') else 1)
        if not 1<=period_end<=12 or (int(when[1]),period_end)<(today.year,today.month):continue
        field='cashPct' if hit[1]=='tien mat' else 'shares'
        result.append(dict(code=code,meeting=meeting,plan='Đã duyệt' if approved else 'Đề xuất',period=period,until=f'{when[1]}-{period_end:02d}',url=url,seen=str(today),**{field:num(value)}))
    return result

def disclosures(old):
    from pypdf import PdfReader
    plans=old.get('plans',[])
    seen=old.get('seen',[])
    for a in page(news).xpath('//a[@href]'):
        title=' '.join(a.text_content().split())
        if not re.search(r'(nghi quyet|tai lieu|to trinh).*(dhdcd|dai hoi dong co dong|co tuc)',clean(title)):continue
        url=urljoin(news,a.get('href')).split('?')[0]
        code=title.split(':')[0].strip()
        if not re.fullmatch('[A-Z0-9]{3}',code) or url in seen or urlsplit(url).hostname!='cafef.vn':continue
        try:
            docs=[u for u in page(url).xpath('//a/@href') if re.match(r'https://(?:cafefnew|cafef1)\.mediacdn\.vn/.*\.pdf',u,re.I)]
            for u in list(dict.fromkeys(docs))[:4]:
                pdf=PdfReader(io.BytesIO(get(u)))
                body='\n'.join(p.extract_text() for p in pdf.pages[:100])
                for row in parse_plan(code,title,body,url):
                    if row not in plans:plans.append(row)
            if docs:seen.append(url)
        except Exception as exc: print('PDF',code,str(exc)[:80])
    return plans,seen[-300:]

def main():
    old=json.loads(file.read_text(encoding='utf8')) if file.exists() else {}
    current=rights(page(calendar))
    previous={r['code']+r['record']:r for r in old.get('events',[]) if r.get('record')}
    for k,event in current.items():
        existing=previous.get(k,{})
        if 'vsdc.vn/' in existing.get('url',''):event['url']=existing['url']
        if existing.get('meeting'):
            event.update(meeting=existing['meeting'],proof=existing.get('proof'))
    events=[]
    try: plans,seen=disclosures(old)
    except Exception as exc:
        print('News unavailable',exc)
        plans,seen=old.get('plans',[]),old.get('seen',[])
    plans=[p for p in plans if p.get('plan')=='Đã duyệt' and p.get('meeting') and p['seen']>=str(today-dt.timedelta(days=365)) and p.get('until','9999')>=str(today)[:7]]
    def identity(p):
        return p['code'],p.get('shares'),p.get('cashPct'),p['period']
    unique={}
    for p in plans:
        if identity(p) not in unique or p.get('meeting'):unique[identity(p)]=p
    plans=[]
    for p in unique.values():
        match=[r for r in current.values() if r['code']==p['code'] and r['record']>=p['seen'] and
               (('shares' in p and p['shares']==r.get('shares')) or ('cashPct' in p and p['cashPct']*100==r.get('cash')))]
        if len(match)==1 and p.get('meeting'):match[0].update(meeting=p['meeting'],proof=p['url'])
        if not match:
            plans.append(p)
            events.append(p.copy())
    current={k:r for k,r in current.items() if r['ex']>str(today)}
    events.extend(current.values())
    approvals={
        'BCM2026-12-31':('2026-06-25','https://becamex.com.vn/wp-content/uploads/2026/12/20261218-BCM-CHOT-DANH-SACH-CO-DONG-DE-TRA-CO-TUC-BANG-CO-PHIEU-DK.pdf#page=3'),
        'RTB2027-01-06':('2026-11-25','https://owa.hnx.vn/ftp/cims/2026/11_W4/000000017059791_VI_BienbanNghiQuyetDHDCDngay25112026.pdf#page=10'),
    }
    for r in events:
        key=r['code']+r.get('record','')
        if key in approvals:r['meeting'],r['proof']=approvals[key]
    groups={}
    for r in current.values():groups.setdefault(r['record'],[]).append(r)
    previous_w=old.get('weekly',{})
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(attach_vsd,groups.items()))
        # Do not promote aggregator-only rows to approved distributions.
        events=[r for r in events if r.get('meeting') or r['url'].startswith('https://vsdc.vn/')]
        if current and not events:raise RuntimeError('Unable to confirm calendar with VSDC')
        codes=sorted(set(r['code'] for r in events))
        weekly={}
        for code,data in pool.map(trend,codes):
            item=data or previous_w.get(code)
            if item and item['week']>=str(today-dt.timedelta(days=12)):weekly[code]=item
    result=dict(schema=2,updated=now.isoformat(timespec='minutes'),events=events,weekly=weekly,plans=plans,seen=seen)
    file.write_text(json.dumps(result,ensure_ascii=False,indent=1)+'\n',encoding='utf8')
    print('Events:',len(events),'W1:',len(weekly),'VSDC:',sum('vsdc.vn' in r['url'] for r in events))
if __name__=='__main__':main()
