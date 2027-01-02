"""build.py -> dist/
  index.html          publish this: the app with a light course index (courses load on demand)
  courses/<id>.json   publish these beside it: one file per course
  courses/index.json  publish with them: the course index, so a course can change without the page (tools/course_update.py)
  sw.js               publish beside it: offline copy of the page
  test.html           never publish: every course embedded, plus the test hook window.__t
  python3 build.py --live        for the live page: leaves out the TRIAL courses and the word test
  python3 build.py --standalone  also writes dist/standalone.html (every course embedded, no hook)"""
import json,glob,os,sys,hashlib
os.chdir(os.path.dirname(os.path.abspath(__file__)));R=lambda f:open(f,encoding='utf-8').read()
def W(f,s):
  os.makedirs(os.path.dirname(f),exist_ok=True);open(f,'w',encoding='utf-8').write(s)
# The app's scripts, in load order. They share one block scope, so order only matters for code that runs at load.
JS=['config','dom','geo','course','held','store','terrain','green','greenmap','slopes','putt','short','shot','smart','pad','laser','pins','draw','cards',
    'weather-gps','input','compass','find','ball','puttview','settings','start','main']
HOOK='/*TEST-HOOK*/'
dump=lambda o:json.dumps(o,separators=(',',':'),ensure_ascii=False).replace('</','<\\/')
courses=[json.load(open(f,encoding='utf-8')) for f in sorted(glob.glob('courses/*.json'))]
# the order on the start page: these first, then the rest by name
VERSION='1.7';TRIAL=['poipubay','hualalai','keolu'] # TRIAL: on the test page only, until he has approved them
LIVE='--live' in sys.argv
if LIVE:courses=[c for c in courses if c['id'] not in TRIAL]
FIRST=['kiahuna','pgcc'];courses.sort(key=lambda c:(FIRST.index(c['id']) if c['id'] in FIRST else 9,c['name']))
for f in glob.glob('dist/courses/*.json'):os.remove(f)
index=[]
for c in courses:
  body=dump(c);raw=body.encode('utf-8');W(f"dist/courses/{c['id']}.json",body)
  index.append({'id':c['id'],'name':c['name'],'place':c['place'],'par':sum(h['par'] for h in c['holes']),'tees':c['tees'],
                'hcp':[h['hcp'] for h in c['holes']],'bytes':len(raw),'v':hashlib.sha256(raw).hexdigest()[:10]})
app=''.join(f'// ===== {n}.js =====\n'+R(f'src/js/{n}.js') for n in JS)
assert app.count(HOOK)==1,'test hook marker'
# release notes: src/notes.json, newest first. The build stops if the version being built has none.
NOTES=json.loads(R('src/notes.json'));assert NOTES[0]['v']==VERSION,'write the release notes for '+VERSION+' in src/notes.json'
esc=lambda t:t.replace('&','&amp;').replace('<','&lt;')
notes=''.join(f"<h3>{esc(n['v'])} <small>{esc(n['when'])}</small></h3><ul>"+''.join(f'<li>{esc(x)}</li>' for x in n['notes'])+'</ul>' for n in NOTES)
page=R('src/app.html').replace('/*NOTES*/',notes).replace('/*VERSION*/',VERSION+('' if LIVE else ' test')).replace('/*CSS*/',R('src/style.css')).replace('/*ENGINE*/',R('src/engine.js')).replace('/*SHOTS*/',R('src/shots.json'))
def make(course_block,hook):
  return page.replace('/*APP*/',(app.replace(HOOK,'window.__t=f=>eval(f);').replace('/*OLD-TESTS*/ false','window.__old!==false') if hook else app.replace(HOOK,''))).replace('/*COURSES*/',course_block)
# when the newest course file was changed: lets a phone tell a newer index from an older one
AT=max(int(os.path.getmtime(f)) for f in glob.glob('courses/*.json'))
page=page.replace('/*COURSES-AT*/',str(AT));W('dist/courses/index.json',dump({'at':AT,'courses':index}))
live=make(dump(index),False)
W('dist/index.html',live);W('dist/test.html',make(dump(courses),True))
W('dist/sw.js',R('src/sw.js').replace('__BUILD__',hashlib.sha256(live.encode('utf-8')).hexdigest()[:10]))
if '--standalone' in sys.argv:W('dist/standalone.html',make(dump(courses),False))
print(len(live),[(c['name'],f"{i['bytes']/1e6:.2f} MB") for c,i in zip(courses,index)])
