# Prevede schvalene (ready) prispevky z vypisu content planu do queue/.
# python fronta.py <slozka_s_json> <slozka_planu> <cache_blobu>
# Slozka ve fronte se stejnou verzi dokumentu se jen prejmenuje (zmena data), obrazky se znovu nepotrebuji.
import json,glob,os,re,sys,shutil,datetime
db,plan,cache=sys.argv[1:4];dnes=datetime.date.today().isoformat();hotovo=set(os.listdir('vydano')) if os.path.isdir('vydano') else set()
os.makedirs('queue',exist_ok=True);chci=set();chyby=[];chybi_bloby=set()
mam={}
def alt_texty(x,n):
    # Alt text pro kazdy obrazek: z pole alt v planu, jinak z nazvu a prvni vety popisku (klicova slova pro vyhledavani v IG).
    a=x.get('alt')
    if isinstance(a,list) and len(a)==n and all(isinstance(v,str) and v.strip() for v in a): return [re.sub(r'\s+',' ',v).strip()[:1000] for v in a]
    t=(x.get('title') or '').strip();cap=re.sub(r'^\s*COPY NA IG:\s*','',x.get('caption',''),flags=re.I).strip()
    prvni=re.split(r'(?<=[.!?])\s',cap.split('\n')[0])[0].strip()
    o=[]
    for i in range(1,n+1):
        z=f"{t}. Grafika od @zapidesign.cz, obrázek {i} z {n}." if n>1 else f"{t}. Grafika od @zapidesign.cz."
        if i==1 and prvni: z+=' '+prvni
        o.append(re.sub(r'\s+',' ',z)[:1000])
    return o
for n in os.listdir('queue'):
    s=os.path.join('queue',n,'schvaleno.txt')
    if os.path.exists(s) and not os.path.exists(os.path.join('queue',n,'vydavam.txt')):
        m=re.search(r'verze (\d+)',open(s,encoding='utf8').read());mam[n[11:]]=(n,m and int(m.group(1)))
for f in glob.glob(os.path.join(db,'*.json')):
    d=json.load(open(f,encoding='utf8'));x=d.get('data',d);doc=os.path.basename(f)[:-5]
    if x.get('status')!='ready' or not x.get('date') or x['date']<dnes: continue
    n=f"{x['date']}_{doc}"
    if n in hotovo or any(h.endswith('_'+doc) for h in hotovo): continue
    if doc in mam and mam[doc][1]==d.get('version'):
        if mam[doc][0]!=n: os.rename(os.path.join('queue',mam[doc][0]),os.path.join('queue',n))
        if not os.path.exists(os.path.join('queue',n,'alt.txt')):
            k=len([f for f in os.listdir(os.path.join('queue',n)) if f.endswith('.jpg')])
            open(os.path.join('queue',n,'alt.txt'),'w',encoding='utf8').write('\n'.join(alt_texty(x,k)))
        chci.add(n);continue
    src=[]
    for im in x.get('images',[]):
        p=os.path.join(cache,im[7:]+'.jpg') if im.startswith('/_blob/') else os.path.join(plan,im)
        if not os.path.exists(p):
            chyby.append(f'{n}: chybi {im}')
            if im.startswith('/_blob/'): chybi_bloby.add(im[7:])
            continue
        src.append(p)
    if len(src)!=len(x.get('images',[])): continue
    if not src: chyby.append(f'{n}: bez obrazku');continue
    chci.add(n);t=os.path.join('queue',n);shutil.rmtree(t,ignore_errors=True)
    if doc in mam: shutil.rmtree(os.path.join('queue',mam[doc][0]),ignore_errors=True)
    os.makedirs(t)
    for i,p in enumerate(src,1): shutil.copy(p,os.path.join(t,'%02d.jpg'%i))
    open(os.path.join(t,'popisek.txt'),'w',encoding='utf8').write(re.sub(r'^\s*COPY NA IG:\s*','',x.get('caption',''),flags=re.I).strip())
    open(os.path.join(t,'alt.txt'),'w',encoding='utf8').write('\n'.join(alt_texty(x,len(src))))
    open(os.path.join(t,'schvaleno.txt'),'w',encoding='utf8').write(f"{x.get('title','')}\nschvaleno v planu, verze {d.get('version')}\n")
for n in os.listdir('queue'):
    if n not in chci and not os.path.exists(os.path.join('queue',n,'vydavam.txt')): shutil.rmtree(os.path.join('queue',n))
print('ve fronte:',*sorted(chci),sep='\n  ');[print('POZOR',c) for c in chyby]
open('chybi_bloby.txt','w').write('\n'.join(sorted(chybi_bloby)))
print('chybejicich obrazku:',len(chybi_bloby),'(seznam v chybi_bloby.txt)')
