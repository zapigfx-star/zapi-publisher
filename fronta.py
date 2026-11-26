# Prevede schvalene (ready) prispevky z vypisu content planu do queue/. python fronta.py <slozka_s_json> <slozka_planu> <cache_blobu>
import json,glob,os,sys,shutil,datetime
db,plan,cache=sys.argv[1:4];dnes=datetime.date.today().isoformat();hotovo=set(os.listdir('vydano')) if os.path.isdir('vydano') else set()
os.makedirs('queue',exist_ok=True);chci=set();chyby=[]
for f in glob.glob(os.path.join(db,'*.json')):
    d=json.load(open(f,encoding='utf8'));x=d.get('data',d);doc=os.path.basename(f)[:-5]
    if x.get('status')!='ready' or not x.get('date') or x['date']<dnes: continue
    n=f"{x['date']}_{doc}"
    if n in hotovo: continue
    src=[]
    for im in x.get('images',[]):
        p=os.path.join(cache,im[7:]+'.jpg') if im.startswith('/_blob/') else os.path.join(plan,im)
        if not os.path.exists(p): chyby.append(f'{n}: chybi {im}');break
        src.append(p)
    else:
        if not src: chyby.append(f'{n}: bez obrazku');continue
        chci.add(n);t=os.path.join('queue',n);shutil.rmtree(t,ignore_errors=True);os.makedirs(t)
        for i,p in enumerate(src,1): shutil.copy(p,os.path.join(t,'%02d.jpg'%i))
        open(os.path.join(t,'popisek.txt'),'w',encoding='utf8').write(x.get('caption','').strip())
        open(os.path.join(t,'schvaleno.txt'),'w',encoding='utf8').write(f"{x.get('title','')}\nschvaleno v planu, verze {d.get('version')}\n")
for n in os.listdir('queue'):
    if n not in chci and not os.path.exists(os.path.join('queue',n,'vydavam.txt')): shutil.rmtree(os.path.join('queue',n))
print('ve fronte:',*sorted(chci),sep='\n  ');[print('POZOR',c) for c in chyby]
