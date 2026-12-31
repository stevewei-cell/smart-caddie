"""courses.py : the published build (dist/index.html + dist/courses/*.json + dist/sw.js) served from 127.0.0.1.
Courses load on demand, the on/off manager, saved copies, offline reopen and resume, failed downloads, new versions."""
import asyncio,json,os,re,sys,threading,http.server
from playwright.async_api import async_playwright
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
H=json.load(open('courses/kiahuna.json'))['holes']
WX={"current":{"temperature_2m":76,"wind_speed_10m":14,"wind_direction_10m":60,"wind_gusts_10m":20}}
NET={'down':False,'courses':True,'index':None,'log':[]}   # the pretend network: all down, course files failing, a replaced page
class Handler(http.server.BaseHTTPRequestHandler):
  def log_message(self,*a):pass
  def do_GET(self):
    path=self.path.split('?')[0];NET['log'].append(self.path)
    if NET['down']:
      self.close_connection=True
      try:self.connection.close()
      except Exception:pass
      return
    if path in('/','/index.html'):body,kind=(NET['index'] or open('dist/index.html','rb').read()),'text/html; charset=utf-8'
    elif path=='/sw.js':body,kind=open('dist/sw.js','rb').read(),'text/javascript'
    elif re.fullmatch(r'/courses/[a-z0-9-]+\.json',path) and NET['courses'] and os.path.exists('dist'+path):body,kind=open('dist'+path,'rb').read(),'application/json'
    else:
      self.send_response(503 if path.startswith('/courses/') else 404);self.send_header('Content-Length','0');self.end_headers();return
    self.send_response(200);self.send_header('Content-Type',kind);self.send_header('Content-Length',str(len(body)));self.send_header('Cache-Control','no-cache');self.end_headers();self.wfile.write(body)
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=srv.serve_forever,daemon=True).start()
URL=f'http://127.0.0.1:{srv.server_address[1]}/'
bad=[];n=0
def check(name,ok,info=''):
  global n;n+=1
  if not ok:bad.append(name);print('FAILED',name,str(info)[:300])
SAVED="(async()=>{const o=[];for(const k of await caches.keys())if(k.startsWith('smartcaddie-courses'))for(const r of await (await caches.open(k)).keys())o.push(new URL(r.url).pathname.split('/').pop()+new URL(r.url).search);return o.sort()})()"
LS="JSON.parse(localStorage.windcaddie1||'{}')"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    c=await b.new_context(viewport={'width':393,'height':714},device_scale_factor=2,geolocation={'latitude':H[0]['path'][0][0],'longitude':H[0]['path'][0][1],'accuracy':5},permissions=['geolocation'],has_touch=True,is_mobile=True)
    await c.route('**/api.open-meteo.com/**',lambda r:r.fulfill(json=WX,headers={'Access-Control-Allow-Origin':'*'}))
    await c.route('**/fonts.googleapis.com/**',lambda r:r.abort())
    pg=await c.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    wait=pg.wait_for_timeout
    async def saved():return await pg.evaluate(SAVED)
    async def until(js,ms=6000):
      try:await pg.wait_for_function(js,timeout=ms);return True
      except Exception:return False
    async def until_saved(want,ms=9000):   # polled gently: the page is using the same cache
      for _ in range(ms//300):
        if want(await saved()):return True
        await wait(300)
      return False
    idx=json.loads(re.search(r'id="course-data"[^>]*>(.*?)</script>',open('dist/index.html',encoding='utf-8').read(),re.S).group(1))
    V={e['id']:e['v'] for e in idx}
    check('index is light',all('holes' not in e and e['bytes']>1000 and len(e['tees'])>0 and len(e['hcp'])==18 for e in idx) and os.path.getsize('dist/index.html')<300000,os.path.getsize('dist/index.html'))
    # 1. first visit: start page from the index alone, the selected course fetched on demand, the other in the background
    await pg.add_init_script("if(!localStorage.windcaddie1&&!sessionStorage.seeded){sessionStorage.seeded=1;localStorage.windcaddie1=JSON.stringify({speeds:{pgcc:{by:'p',v:13}},tees:{pgcc:1,kiahuna:2},fixes:{pgcc:{3:[37.5,-122.3]}}})}")
    await pg.goto(URL);await until("document.querySelectorAll('#courses .course').length===2")
    check('start page lists both courses',await pg.inner_text('#courses')=='Kiahuna Golf Club\nPoipu, Kauai · Par 70\nPeninsula Golf & Country Club\nSan Mateo, California · Par 71' or len(await pg.query_selector_all('#courses .course'))==2,await pg.inner_text('#courses'))
    check('tees shown before any course file',await pg.locator('#tees .tee').count()>=4)
    await pg.click('#play');ok=await until("!document.getElementById('app').hidden&&document.getElementById('hn').textContent.startsWith('Hole 1')")
    check('course loads on demand and the round starts',ok,await pg.inner_text('body'))
    check('map drawn',await pg.locator('#map path').count()>20)
    check('only the selected course was fetched to start',[l for l in NET['log'] if '/courses/' in l]==[f"/courses/kiahuna.json?v={V['kiahuna']}"],NET['log'])
    ok=await until_saved(lambda x:len(x)==2)
    check('both switched-on courses end up saved',ok and await saved()==[f"kiahuna.json?v={V['kiahuna']}",f"pgcc.json?v={V['pgcc']}"],await saved())
    await until("navigator.serviceWorker.controller!==null",8000)
    check('page worker in control',await pg.evaluate("!!navigator.serviceWorker.controller"))
    # 2. offline: reopen mid-round and resume with no network at all
    await pg.click('#next');await pg.click('#next');await wait(200)
    NET['down']=True;NET['log'].clear()
    await pg.reload();ok=await until("!document.getElementById('app').hidden&&document.getElementById('hn').textContent.startsWith('Hole 3')")
    check('offline reopen resumes at hole 3',ok,await pg.inner_text('body'))
    check('offline map drawn',await pg.locator('#map path').count()>20)
    await pg.click('#gear');await pg.click('#toStart');await wait(150);await pg.click('.course[data-id=pgcc]');await wait(300);await pg.click('#play')
    ok=await until("!document.getElementById('app').hidden&&document.getElementById('hp').textContent.includes('Par')")
    check('offline switch to the other saved course',ok and await pg.evaluate(f"{LS}.course")=='pgcc')
    NET['down']=False
    # 3. manager: list, sizes, switch off removes the saved copy and hides the course; the last one cannot go
    await pg.click('#gear');await pg.click('#toStart');await wait(150);await pg.click('#mng');await until("document.querySelectorAll('#clist .crow').length>1")
    rows=await pg.inner_text('#clist')
    check('manager shows name, place, size and status',all(t in rows for t in ['Kiahuna Golf Club','Poipu, Kauai · 0.6 MB','0.5 MB','Saved on this phone']) and rows.count('Saved on this phone')==2,rows)
    before=await pg.evaluate(f"(()=>{{const s={LS};return JSON.stringify([s.speeds,s.tees,s.fixes])}})()")
    await pg.click('.sw[data-id=pgcc]');await until("document.querySelector('.sw[data-id=kiahuna]').disabled")
    check('switching the selected course off selects another',await pg.evaluate(f"{LS}.course")=='kiahuna')
    check('removal frees the saved copy',await saved()==[f"kiahuna.json?v={V['kiahuna']}"],await saved())
    check('the last course cannot be switched off',await pg.evaluate("document.querySelector('.sw[data-id=kiahuna]').disabled&&document.querySelector('.sw[data-id=kiahuna]').checked"))
    check('status says it is gone','Not on this phone' in await pg.inner_text('#clist'))
    await pg.click('#dCourses [data-close]');await wait(150)
    check('start page hides the course',await pg.locator('#courses .course').count()==1)
    # 4. failed download: plain message, stays switched on for a retry
    NET['courses']=False
    await pg.click('#mng');await wait(200);await pg.click('.sw[data-id=pgcc]');ok=await until("document.getElementById('clist').textContent.includes('Could not download. Check your signal and try again.')")
    check('failed download says so',ok,await pg.inner_text('#clist'))
    await pg.click('#dCourses [data-close]');await wait(150);await pg.click('.course[data-id=pgcc]');await pg.click('#play');ok=await until("document.getElementById('cst').textContent.includes('Could not download')")
    check('opening an unsaved course with no signal stays on the start page',ok and await pg.evaluate("document.getElementById('app').hidden&&!document.getElementById('start').hidden&&!document.getElementById('play').disabled"),await pg.inner_text('#cst'))
    NET['courses']=True
    await pg.click('#play');ok=await until("!document.getElementById('app').hidden&&document.getElementById('hn').textContent.startsWith('Hole 1')")
    check('retry works once the signal is back',ok)
    await pg.click('#gear');await pg.click('#toStart');await wait(150);await pg.click('#mng');ok=await until("document.querySelectorAll('#clist .crow').length===JSON.parse(document.getElementById('course-data').textContent).length&&(document.getElementById('clist').textContent.match(/Saved on this phone/g)||[]).length===2")
    check('switched back on and saved',ok and len(await saved())==2,await pg.inner_text('#clist'))
    after=await pg.evaluate(f"(()=>{{const s={LS};return JSON.stringify([s.speeds,s.tees,s.fixes])}})()")
    check('tee, green speed and fixes survive off and on',before==after and 'pgcc' in before and '13' in before,[before,after])
    await pg.click('#dCourses [data-close]');await wait(150)
    check('green speed still shown for the course',(await pg.input_value('#stpp'))=='13',await pg.input_value('#stpp'))
    # 5. a new version of a course: fetched when online, the old copy dropped; offline the old copy still opens
    page2=open('dist/index.html',encoding='utf-8').read().replace(f'"v":"{V["pgcc"]}"','"v":"newhash001"');assert page2.count('newhash001')==1
    NET['index']=page2.encode('utf-8');NET['log'].clear()
    await pg.reload();await until("document.querySelectorAll('#courses .course').length===2");ok=await until_saved(lambda x:'pgcc.json?v=newhash001' in x)
    check('new version fetched and the old one dropped',ok and await saved()==[f"kiahuna.json?v={V['kiahuna']}","pgcc.json?v=newhash001"],await saved())
    NET['index']=page2.replace('newhash001','newhash002').encode('utf-8');NET['courses']=False;await pg.reload()   # a newer version exists, but the course file cannot be had: the round resumes on the saved one
    ok=await until("!document.getElementById('app').hidden&&document.getElementById('hn').textContent.startsWith('Hole 1')",9000)
    check('with no signal the older saved copy still opens',ok and 'pgcc.json?v=newhash001' in await saved(),await saved())
    NET['courses']=True;NET['index']=None
    # 6. the worker never pins an old page: online, a changed page shows on the next load
    NET['index']=open('dist/index.html',encoding='utf-8').read().replace('<title>Smart Caddie</title>','<title>Smart Caddie new</title>').encode('utf-8')
    await pg.reload();await wait(300);check('online reload shows the new page',await pg.title()=='Smart Caddie new',await pg.title())
    NET['down']=True;await pg.reload();await wait(500);check('offline reload shows the last page seen',await pg.title()=='Smart Caddie new',await pg.title())
    NET['down']=False;NET['index']=None
    # 7. a pin link for a course that is not in memory: its file is fetched first, then the pins are placed
    await pg.reload();await until("!document.getElementById('app').hidden");await pg.click('#gear');await pg.click('#toStart');await wait(150);await pg.click('.course[data-id=kiahuna]');await wait(300)
    await pg.evaluate("location.hash='#pins=pgcc~test~1,10/30,5L;2,15/30,8R'");ok=await until("document.getElementById('pst').textContent.includes('2 test pins loaded')")
    check('pin link loads its course',ok and await pg.evaluate(f"{LS}.course")=='pgcc' and await pg.evaluate("document.querySelector('.course[aria-pressed=true]').dataset.id")=='pgcc',await pg.inner_text('#pst'))
    shell=await pg.evaluate("(async()=>(await caches.keys()).sort())()")
    check('cache names',shell==['smartcaddie-courses-live','smartcaddie-shell-live-v1'],shell)
    print(f'courses: {n} checks, failed {bad}');print('errs',errs);await b.close()
asyncio.run(main());srv.shutdown();sys.exit(1 if bad else 0)
