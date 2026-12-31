"""course_update.py <course id> <published folder> [--check]
Publishes one course without touching the app: checks the course, then writes courses/<id>.json and courses/index.json in the folder
(test/ or the top folder of the site). The page, its scripts and every other course stay byte for byte as they are.
Safe right before a round: a phone offers the new map with one tap, and keeps the old one if the file cannot be fetched."""
import base64,hashlib,json,os,sys,time
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
cid,folder=sys.argv[1],sys.argv[2]
c=json.load(open(f'courses/{cid}.json',encoding='utf-8'));bad=[]
def need(ok,msg):
  if not ok:bad.append(msg)
near=lambda p:abs(p[0]-c['center'][0])<.05 and abs(p[1]-c['center'][1])<.05
need(c['id']==cid,'id');H=c['holes'];n=len(H);need(n in(9,18),'hole count')
need(sorted(h['hcp'] for h in H)==list(range(1,n+1)),'hole handicaps must be 1 to %d, once each'%n)
for i,h in enumerate(H):
  need(h['par'] in(3,4,5,6),f'par on {i+1}');need(len(h['path'])>1 and all(near(p) for p in h['path']+[h['green']]),f'position on {i+1}')
for t in c['tees']:
  need(len(t['yards'])==n and all(50<y<750 for y in t['yards']),'yards on '+t['name'])
  need(not t.get('rating') or 55<t['rating']<85,'rating on '+t['name']);need(not t.get('slope') or 55<=t['slope']<=155,'slope on '+t['name'])
for k in('elev',):
  g=c.get(k);need(not g or len(base64.b64decode(g['d']))==g['nx']*g['ny'],k+' grid size')
for g in c.get('fine',[])+c.get('greens',[]):need(len(base64.b64decode(g['d']))==g['nx']*g['ny'],'survey grid size')
if bad:sys.exit('NOT published: '+'; '.join(bad))
dump=lambda o:json.dumps(o,separators=(',',':'),ensure_ascii=False).replace('</','<\\/')
idx=json.load(open(f'{folder}/courses/index.json',encoding='utf-8'));raw=dump(c).encode('utf-8')
e={'id':cid,'name':c['name'],'place':c['place'],'par':sum(h['par'] for h in H),'tees':c['tees'],'hcp':[h['hcp'] for h in H],'bytes':len(raw),'v':hashlib.sha256(raw).hexdigest()[:10]}
old=next((x for x in idx['courses'] if x['id']==cid),None)
if old==e:sys.exit('Nothing changed.')
if '--check' in sys.argv:sys.exit(print('Checks passed.',"New course" if not old else "Changed") or 0)
idx['courses']=[e if x['id']==cid else x for x in idx['courses']]+([] if old else [e]);idx['at']=int(time.time())
open(f'{folder}/courses/{cid}.json','wb').write(raw);open(f'{folder}/courses/index.json','w',encoding='utf-8').write(dump(idx))
print('Written:',cid,'in',folder,'(commit and push these two files only)')
