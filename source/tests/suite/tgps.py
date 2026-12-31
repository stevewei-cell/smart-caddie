"""tgps.py : the GPS light (fresh, old, weak, none, reading, placed), the GPS button, and reading only when asked in Low Power Mode."""
import sys,os;sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from common import *
bad=[]
def ok(n,v,x=''):
  if not v:bad.append(n)
  print('ok ' if v else 'BAD',n,x)
MOCK="""window.__old=false;window.__w=0;window.__ms=16;
(()=>{let P=null,on=new Map(),id=0;window.__geo=(a,b,acc)=>{P=a==null?null:[a,b,acc]};
const g={watchPosition(ok,er){const k=++id;window.__w++;const f=()=>{if(P)ok({coords:{latitude:P[0],longitude:P[1],accuracy:P[2]}})};setTimeout(f,300);on.set(k,setInterval(f,1000));return k},clearWatch(k){clearInterval(on.get(k));on.delete(k)},getCurrentPosition(){}};
Object.defineProperty(navigator,'geolocation',{get:()=>g});window.__on=()=>on.size;
const R=window.requestAnimationFrame.bind(window);let t=0;window.requestAnimationFrame=f=>__ms<20?R(f):setTimeout(()=>f(performance.now()),__ms-4)})()"""
async def main(b):
  c=await b.new_context(viewport={'width':393,'height':714},device_scale_factor=2,has_touch=True,color_scheme='dark');await c.add_init_script(MOCK)
  pg=await c.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
  await pg.route('**/api.open-meteo.com/**',lambda r:r.fulfill(json=WX,headers={'Access-Control-Allow-Origin':'*'}));await pg.route('**/index.html',lambda r:r.fulfill(path='dist/test.html',content_type='text/html'))
  await pg.goto('https://caddie.test/test/index.html');await pg.wait_for_timeout(300);J=lambda e:pg.evaluate("a=>__t(a)",e)
  async def geo(e,acc=4):
    p=json.loads(await J("JSON.stringify(%s)"%e));await pg.evaluate("a=>__geo(...a)",[p[0],p[1],acc])
  L=lambda:pg.evaluate("[document.getElementById('gdot').className,document.getElementById('gtxt').textContent]")
  shot=lambda n:pg.screenshot(path=f'out/{n}.png')
  await J("loadCourse('kiahuna')");await pg.click('#play');await pg.wait_for_timeout(100);ok('reading at first',(await L())==['dot p','Reading'],await L())
  await geo("move(green(),axis()+180,150,0)");await pg.wait_for_timeout(3300);ok('green, now',(await L())[0]=='dot g',await L());await shot('g1')
  await J("clearTimeout(nextGps);gps.at=Date.now()-26000;gpsLight()");ok('amber when old',await L()==['dot y','25s'],await L());await shot('g2')
  n0=await pg.evaluate("__w");await geo("move(green(),axis()+180,120,0)");await pg.click('#usegps');await pg.wait_for_timeout(100);ok('pulses on press',await L()==['dot p','Reading'])
  await pg.wait_for_timeout(4300);ok('fresh after press',(await L())[0]=='dot g' and abs(await J("dist(gps.p,green())")-120)<1,(await L(),await pg.inner_text('#toast')))
  await geo("move(green(),axis()+180,120,0)",20);await pg.click('#usegps');await pg.wait_for_timeout(8500);ok('weak',(await L())[0]=='dot y' and '±' in (await L())[1],await L())
  await pg.evaluate("__geo(null)");await pg.click('#usegps');await pg.wait_for_timeout(8400);ok('no new reading is said',"No new GPS" in await pg.inner_text('#toast'),await pg.inner_text('#toast'))
  await J("gps=null;gpsErr='x';gpsLight()");ok('red, none',await L()==['dot','No GPS'],await L());await J("me=move(green(),axis()+180,60,0);render()");ok('placed',await L()==['dot o','Placed']);await shot('g3')
  # how often it reads by itself: away from the green, then near it
  await geo("move(green(),axis()+180,150,0)");await pg.click('#usegps');await pg.wait_for_timeout(4500);a=await pg.evaluate("__w");await pg.wait_for_timeout(22000);far=await pg.evaluate("__w")-a;ok('reads about every 10 s',2<=far<=3,far);ok('never amber while it works',(await L())[0]=='dot g',await L())
  # Low Power Mode
  await pg.evaluate("__ms=33");await J("checkPower()");await pg.wait_for_timeout(2600);ok('mode found',await J("lowPower"),await pg.inner_text('#toast'));await shot('g4');await pg.wait_for_timeout(3000)
  a=await pg.evaluate("__w");await pg.wait_for_timeout(23000);ok('no readings by itself',await pg.evaluate("__w")==a and await pg.evaluate("__on()")==0);ok('light goes amber',(await L())[0]=='dot y',await L())
  await pg.click('#usegps');await pg.wait_for_timeout(4500);ok('reads when pressed',(await L())[0]=='dot g' and await pg.evaluate("__w")==a+1);await pg.click('#gear');print('   ',await pg.inner_text('#lpline'));await pg.click('#dMenu [data-close]')
  await J("wake()");await pg.wait_for_timeout(3500);ok('one reading on opening',await pg.evaluate("__w")==a+2);
  await pg.evaluate("__ms=16");await J("checkPower()");await pg.wait_for_timeout(5000);ok('back to normal',not await J("lowPower") and await pg.evaluate("__w")>a+2)
  # the light in the pin panel, the Ball pad and the Putt step
  await pg.click('#views [data-v=green]');await pg.click('#pinb');ok('light in pin panel',await pg.is_visible('#pinlt'));await shot('g5');await pg.click('#pdone');await pg.click('#mB');ok('light on ball pad',await pg.is_visible('#paddot'));await shot('g6');await pg.click('#dPad [data-close]');await pg.click('#dBall [data-close]')
  await geo("move(green(),axis()+180,12,0)");await pg.click('#usegps');await pg.wait_for_timeout(4500);await pg.click('#puttb');await pg.wait_for_timeout(4500);await geo("move(green(),axis()+180,8,0)");await pg.click('#pgps');await pg.wait_for_timeout(4500);ok('tap the light to read again when putting',abs(await J("dist(me,flag())")-(8-2/3))<1,await pg.inner_text('#pgps'));await shot('g7')
  # GPS, then Putt straight after: one reading at a time, and the light does not stay on Reading
  await pg.click('#pclose');await pg.wait_for_timeout(4500);await pg.click('#usegps');await pg.wait_for_timeout(300);await pg.click('#puttb');await pg.wait_for_timeout(300);ok('Putt takes over the reading',await pg.evaluate("__on()")==1 and await J("gpsAsked")==0,await pg.evaluate("__on()"));await pg.wait_for_timeout(4500);ok('and it settles',await J("pv.state")=='good');await pg.click('#pclose')
  ok('page errors',not errs,errs);print('FAILED' if bad else 'errs []',bad)
run(main)
