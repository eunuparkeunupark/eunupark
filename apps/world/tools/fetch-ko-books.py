#!/usr/bin/env python3
"""도서관 한국 책 만들기: 위키문헌(ko.wikisource.org)에서 저작권 보호가 끝난 작품을 받아
data/books/ko_<id>.txt 로 쓴다(책 목록·색은 js/books.js 의 BOOKS). 받은 원본은 tools/.kocache/ 에 캐시.
산문: 첫 줄 제목, '# ' 장 제목, 줄마다 문단 / 시집: '# 시집 제목', 지은이, '# 시 제목', 빈 줄 = 연 사이.
쓰기: python3 tools/fetch-ko-books.py [id ...]   (이미 있는 파일은 id 를 주어야 다시 만듦)
지은이 사망 연도: 현진건 1943·김유정 1937·이효석 1942·나도향 1926·김동인 1951·최서해 1932·이상 1937·채만식 1950·
이광수 1950·심훈 1936·이육사 1944·정지용 1950·김영랑 1950·이상화 1943. 방정환 1931·나혜석 1948·김내성 1957·계용묵 1961.
새 책도 한국 저작권법으로 보호가 끝난 것만: 1962년 이전에 세상을 떠난 지은이(옛 법 사후 50년이 2013년 연장 전에 끝남).
"""
import subprocess,urllib.parse,sys,time,os,re,html,json
from html.parser import HTMLParser
UA="LibraryTextFetcher/1.0 (one-off public-domain text download)"
CACHE=os.path.join(os.path.dirname(os.path.abspath(__file__)),'.kocache')
os.makedirs(CACHE,exist_ok=True)
def fetch(t, kind='render'):
    fn=os.path.join(CACHE,kind+'_'+t.replace('/','__')+'.txt')
    if os.path.exists(fn):
        c=open(fn).read()
        if 'Wikimedia Error' not in c[:600] and 'too many requests' not in c: return c
    u="https://ko.wikisource.org/w/index.php?title="+urllib.parse.quote(t.replace(' ','_'))+"&action="+kind
    for i in range(5):
        o=subprocess.run(['curl','-s','-m','60','-A',UA,u],capture_output=True,timeout=90).stdout.decode('utf8','replace')
        time.sleep(2)
        if 'Wikimedia Error' in o[:600] or 'too many requests' in o: time.sleep(10*(i+1)); continue
        open(fn,'w').write(o); return o
    print('FAIL',t,file=sys.stderr); return ''
SKIP={'style','script','sup','table'}
class P(HTMLParser):
    def __init__(s): super().__init__(); s.out=[]; s.cur=''; s.skip=0; s.hd=False; s.cls=[]
    def flush(s,k='p'):
        t=re.sub(r'[ \t\u00a0\n]+',' ',s.cur).replace('\u2028','\n').strip()  # 위키 줄바꿈(문단 안)은 띄어쓰기, <br> 만 줄바꿈
        if t: s.out.append((k,t))
        s.cur=''
    def handle_starttag(s,tag,a):
        a=dict(a); c=a.get('class') or ''
        if tag in SKIP or any(x in c for x in ('mw-editsection','reference','noprint','mw-cite-backlink','toc','metadata','navbox','ws-noexport','header_','licenseContainer','mw-heading-number')) or a.get('id') in ('headerContainer','toc'):
            s.skip+=1; s.cls.append(tag); return
        if s.skip: s.cls.append(None); return
        s.cls.append(None)
        if tag in ('p','div','li','center','dd','blockquote'): s.flush()
        elif tag=='br': s.cur+='\u2028'
        elif tag in ('h2','h3','h4'): s.flush(); s.hd=True
    def handle_endtag(s,tag):
        x=s.cls.pop() if s.cls else None
        if x is not None: s.skip-=1; return
        if s.skip: return
        if tag in ('h2','h3','h4'): s.flush('h'); s.hd=False
        elif tag in ('p','div','li','center','dd','blockquote'): s.flush()
    def handle_data(s,d):
        if not s.skip: s.cur+=d
VOID={'br','img','hr','meta','link','input','wbr','col','source'}
def text(h):
    h=re.sub(r'<(br|img|hr|wbr)([^>]*)/?>',lambda m:'<br>' if m.group(1)=='br' else '',h)
    p=P()
    # treat void tags: remove them from stack handling by converting <br> to newline token
    h=h.replace('<br>','\u2028')
    p.feed(h); p.flush(); return p.out

SPEC_JSON = r'''[
{"id":"ko_chilchil","k":"n","t":"칠칠단의 비밀","a":"방정환","y":1927,"p":"칠칠단의 비밀"},
{"id":"ko_dongsaeng","k":"s","t":"동생을 찾으러","a":"방정환","y":1925,"p":"동생을 찾으러"},
{"id":"ko_main","k":"n","t":"마인","a":"김내성","y":1939,"p":"마인"},
{"id":"ko_baekgamyeon","k":"s","t":"백가면","a":"김내성","y":1938,"p":"백가면"},
{"id":"ko_adada","k":"s","t":"백치 아다다","a":"계용묵","y":1935,"p":"백치 아다다"},
{"id":"ko_jeolmeun","k":"s","t":"젊은 그들","a":"김동인","y":1930,"p":"젊은 그들"},
{"id":"ko_jeokdo","k":"s","t":"적도","a":"현진건","y":1934,"p":"적도"},
{"id":"ko_muyeong","k":"n","t":"무영탑","a":"현진건","y":1939,"p":"무영탑"},
{"id":"ko_gohyang","k":"s","t":"고향","a":"현진건","y":1926,"p":"고향 (현진건)"},
{"id":"ko_takryu","k":"n","t":"탁류","a":"채만식","y":1938,"p":"탁류"},
{"id":"ko_misterbang","k":"s","t":"미스터 방","a":"채만식","y":1946,"p":"미스터 방"},
{"id":"ko_jongsaeng","k":"s","t":"종생기","a":"이상","y":1937,"p":"종생기"},
{"id":"ko_sangol","k":"s","t":"산골 나그네","a":"김유정","y":1933,"p":"산골 나그네"},
{"id":"ko_ttaraji","k":"s","t":"따라지","a":"김유정","y":1937,"p":"따라지"},
{"id":"ko_dukkeobi","k":"s","t":"두꺼비","a":"김유정","y":1936,"p":"두꺼비 (김유정)"},
{"id":"ko_gyeonghui","k":"s","t":"경희","a":"나혜석","y":1918,"p":"경희"},
{"id":"ko_unsu","k":"s","t":"운수 좋은 날","a":"현진건","y":1924,"p":"운수 좋은 날"},
{"id":"ko_binche","k":"s","t":"빈처","a":"현진건","y":1921,"p":"빈처"},
{"id":"ko_sul","k":"s","t":"술 권하는 사회","a":"현진건","y":1921,"p":"술 권하는 사회"},
{"id":"ko_bsagam","k":"s","t":"B사감과 러브레터","a":"현진건","y":1925,"p":"B사감과 러브레터"},
{"id":"ko_halmoni","k":"s","t":"할머니의 죽음","a":"현진건","y":1923,"p":"할머니의 죽음"},
{"id":"ko_dongbaek","k":"s","t":"동백꽃","a":"김유정","y":1936,"p":"동백꽃"},
{"id":"ko_bombom","k":"s","t":"봄봄","a":"김유정","y":1935,"p":"봄봄"},
{"id":"ko_sonakbi","k":"s","t":"소낙비","a":"김유정","y":1935,"p":"소낙비"},
{"id":"ko_manmubang","k":"s","t":"만무방","a":"김유정","y":1935,"p":"만무방"},
{"id":"ko_kongbat","k":"s","t":"금 따는 콩밭","a":"김유정","y":1935,"p":"금 따는 콩밭"},
{"id":"ko_nodaji","k":"s","t":"노다지","a":"김유정","y":1935,"p":"노다지"},
{"id":"ko_ttaengbyeot","k":"s","t":"땡볕","a":"김유정","y":1937,"p":"땡볕"},
{"id":"ko_hong","k":"s","t":"홍길동전","a":"김유정","y":1935,"p":"홍길동전 (김유정)"},
{"id":"ko_memil","k":"s","t":"메밀꽃 필 무렵","a":"이효석","y":1936,"p":"메밀꽃 필 무렵"},
{"id":"ko_samryong","k":"s","t":"벙어리 삼룡이","a":"나도향","y":1925,"p":"벙어리 삼룡이"},
{"id":"ko_mullebang","k":"s","t":"물레방아","a":"나도향","y":1925,"p":"물레방아"},
{"id":"ko_ppong","k":"s","t":"뽕","a":"나도향","y":1925,"p":"뽕"},
{"id":"ko_gamja","k":"s","t":"감자","a":"김동인","y":1925,"p":"감자"},
{"id":"ko_baettaragi","k":"s","t":"배따라기","a":"김동인","y":1921,"p":"배따라기"},
{"id":"ko_sonata","k":"s","t":"광염 소나타","a":"김동인","y":1930,"p":"광염 소나타"},
{"id":"ko_balgarak","k":"s","t":"발가락이 닮았다","a":"김동인","y":1932,"p":"발가락이 닮았다"},
{"id":"ko_bulgeunsan","k":"s","t":"붉은 산","a":"김동인","y":1932,"p":"붉은 산"},
{"id":"ko_gwanghwasa","k":"s","t":"광화사","a":"김동인","y":1935,"p":"광화사"},
{"id":"ko_talchul","k":"s","t":"탈출기","a":"최서해","y":1925,"p":"탈출기"},
{"id":"ko_hongyeom","k":"s","t":"홍염","a":"최서해","y":1927,"p":"홍염"},
{"id":"ko_nalgae","k":"s","t":"날개","a":"이상","y":1936,"p":"날개"},
{"id":"ko_bongbyeol","k":"s","t":"봉별기","a":"이상","y":1936,"p":"봉별기"},
{"id":"ko_readymade","k":"s","t":"레디메이드 인생","a":"채만식","y":1934,"p":"레디메이드 인생"},
{"id":"ko_chisuk","k":"s","t":"치숙","a":"채만식","y":1938,"p":"치숙"},
{"id":"ko_taepyeong","k":"n","t":"태평천하","a":"채만식","y":1938,"p":"태평천하"},
{"id":"ko_mujeong","k":"n","t":"무정","a":"이광수","y":1917,"p":"무정"},
{"id":"ko_heuk","k":"n","t":"흙","a":"이광수","y":1932,"p":"흙"},
{"id":"ko_sangnoksu","k":"n","t":"상록수","a":"심훈","y":1935,"p":"상록수"},
{"id":"ko_yuksa","k":"c","t":"육사시집","a":"이육사","y":1946,"p":"육사시집"},
{"id":"ko_jiyong","k":"c","t":"정지용 시집","a":"정지용","y":1935,"p":"정지용 시집"},
{"id":"ko_yeongnang","k":"c","t":"영랑시집","a":"김영랑","y":1935,"p":"영랑시집"},
{"id":"ko_geunari","k":"c","t":"그날이 오면","a":"심훈","y":1949,"p":"그날이 오면"},
{"id":"ko_sanghwa","k":"l","t":"빼앗긴 들에도 봄은 오는가","a":"이상화","y":1926,"p":["빼앗긴 들에도 봄은 오는가","나의 침실로","말세의 희탄","단조","가을의 풍경","이별을 하느니","통곡","비 갠 아침","시인에게","바다의 노래","오늘의 노래","역천","반딧불","독백 (이상화)","폭풍우를 기다리는 마음","겨울 마음","서러운 해조","나는 해를 먹다"]}
]
'''
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','data','books')+'/'
LINK=re.compile(r'\[\[([^\]|#]+)(?:\|([^\]]+))?\]\]')
def links(page, skipPre=True):
    c=fetch(page,'raw'); out=[]
    for line in c.split('\n'):
        if not line.lstrip().startswith(('*','#')) or '분류:' in line or '색인:' in line: continue
        m=LINK.search(line)
        if not m: continue
        t=m.group(1).strip(); lab=(m.group(2) or t).strip()
        if t.startswith('/'): t=page+t
        t=t.rstrip('/')
        if skipPre and re.search(r'/(서|발|서문|후기|머리말|跋|序)$',t): continue
        out.append((t,re.sub(r'\s*\(.*?\)$','',lab)))
    return out
STOP=('라이선스','저작권','이 저작물은','퍼블릭 도메인','public domain','PD-old')
NUMH=re.compile(r'^[\(（]?[0-9一二三四五六七八九十百上中下]+[\)）.]?$|^[IVXLC]+\.?$|^제\s*\d+\s*[장회절]')
def body(t, poem=False):
    items=text(fetch(t)); out=[]
    for k,s in items:
        if any(x in s for x in STOP): break
        s=s.replace('🙝🙟','').strip()
        if not s or s in ('*','* * *','＊'): continue
        if k=='h' or (not poem and len(s)<=8 and NUMH.match(s)): out.append(('h',s))
        else: out.append(('p',s))
    return out
def prose(title, pages):
    L=[title]
    for pt,lab in pages:
        b=body(pt)
        if lab: L.append('# '+lab)
        for k,s in b:
            if k=='h': L.append('# '+s)
            else:
                for para in s.split('\n'):
                    para=para.strip()
                    if para: L.append(para)
    return '\n'.join(L)+'\n'
def poems(title, author, pages):
    L=['# '+title, author]
    for pt,lab in pages:
        b=body(pt, True)
        if not b: continue
        L.append('# '+lab); first=True
        b=[(k,x) for k,x in b if not re.fullmatch(r'[0-9一二三四五六七八九十]+[.)]?',x.strip())]
        one=len(b)>3 and all('\n' not in x for k,x in b)  # 스캔 판: 줄마다 따로 → 연 구분 없이 붙임
        for k,s in b:
            if one: L.append(s.strip()); continue
            if k=='h': continue
            if not first: L.append('')
            first=False
            for x in s.split('\n'):
                x=x.rstrip()
                if x.strip(): L.append(x)
                elif L[-1] != '': L.append('')
    return '\n'.join(L)+'\n'
SPEC=json.loads(SPEC_JSON)
only=sys.argv[1:]
for b in SPEC:
    if only and b['id'] not in only: continue
    fn=OUT+b['id']+'.txt'
    if os.path.exists(fn) and not only: continue
    if b['k']=='s': txt=prose(b['t'], [(b['p'],'')])
    elif b['k']=='n': txt=prose(b['t'], links(b['p']))
    elif b['k']=='c': txt=poems(b['t'], b['a'], links(b['p']))
    else: txt=poems(b['t'], b['a'], [(p, re.sub(r'\s*\(.*?\)$','',p)) for p in b['p']])
    open(fn,'w').write(txt); print(b['id'], len(txt), txt.count('\n'), flush=True)
