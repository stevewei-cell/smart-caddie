"""tidx.py : a course published on its own reaches a phone that already has the app, mid-round and from the start page, and offline."""
import asyncio,json,os,shutil,subprocess,sys,threading,http.server
from playwright.async_api import async_playwright
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..'))
D='/tmp/tidx';shutil.rmtree(D,ignore_errors=True);os.makedirs(D);shutil.copytree('dist',D+'/site')
class Q(http.server.SimpleHTTPRequestHandler):
  def __init__(s,*a):super().__init__(*a,directory=D+'/site')
  def log_message(s,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),Q);threading.Thread(target=srv.serve_forever,daemon=True).start();U=f'http://127.0.0.1:{srv.server_port}/'
bad=[]
def ok(n,v,x=''):
  if not v:bad.append(n)
  print('ok ' if v else 'BAD',n,x)
async def main():
  page0=open(D+'/site/index.html','rb').read();src='courses/kiahuna.json';keep=open(src,encoding='utf-8').read();st=os.stat(src)
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome');c=await b.new_context(viewport={'width':393,'height':714});pg=await c.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.goto(U);await pg.wait_for_timeout(2500);await pg.click('.course[data-id=kiahuna]');await pg.click('#play');await pg.wait_for_timeout(800)
    y0=await pg.inner_text('#hp')
    try:
      d=json.loads(keep);d['tees'][0]['yards'][0]+=7
      for t in d['tees'][1:]:t['yards'][0]+=7
      open(src,'w',encoding='utf-8').write(json.dumps(d,ensure_ascii=False))
      print(subprocess.run([sys.executable,'tools/course_update.py','kiahuna',D+'/site'],capture_output=True,text=True).stdout.strip())
      d['holes'][0]['hcp']=d['holes'][1]['hcp'];open(src,'w',encoding='utf-8').write(json.dumps(d));r=subprocess.run([sys.executable,'tools/course_update.py','kiahuna',D+'/site'],capture_output=True,text=True);ok('a broken course is refused',r.returncode and 'handicaps' in r.stderr,r.stderr.strip())
    finally:
      open(src,'w',encoding='utf-8').write(keep);os.utime(src,(st.st_atime,st.st_mtime))
    ok('page untouched',open(D+'/site/index.html','rb').read()==page0)
    # same phone, page opened again mid-round
    await pg.reload();await pg.wait_for_timeout(3500);y1=await pg.inner_text('#hp');ok('offered or in use',y1!=y0 or 'updated' in await pg.inner_text('#toast'),(y0,y1,await pg.inner_text('#toast')))
    if y1==y0 or 'updated' in await pg.inner_text('#toast'):await pg.click('#toast');await pg.wait_for_timeout(400)
    y2=await pg.inner_text('#hp');ok('new yardage in play',int(y2.split()[0])==int(y0.split()[0])+7,y2)
    await pg.wait_for_timeout(1500);srv.shutdown();srv.server_close();await c.set_offline(True);await pg.reload();await pg.wait_for_timeout(1500);ok('still there with no signal',(await pg.inner_text('#hp'))==y2,await pg.inner_text('#hp'))
    ok('page errors',not errs,errs);print('FAILED' if bad else 'errs []',bad);await b.close()
asyncio.run(main())
