"""tlock.py : typed distances stay typed. Pin panel, main screen, GPS disagreeing, unlock, reload, next hole, and the steady green size."""
import sys,os;sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from common import *
MOCK=open('tests/suite/tgps.py').read().split('MOCK="""')[1].split('"""')[0]
bad=[]
def ok(n,v,x=''):
  if not v:bad.append(n)
  print('ok ' if v else 'BAD',n,x)
async def main(b):
  c=await b.new_context(viewport={'width':393,'height':714},device_scale_factor=2,has_touch=True);await c.add_init_script(MOCK);pg=await c.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
  await pg.route('**/api.open-meteo.com/**',lambda r:r.fulfill(json=WX,headers={'Access-Control-Allow-Origin':'*'}));await pg.route('**/index.html',lambda r:r.fulfill(path='dist/test.html',content_type='text/html'))
  await pg.goto('https://caddie.test/test/index.html');await pg.wait_for_timeout(300);J=lambda e:pg.evaluate("a=>__t(a)",e)
  async def geo(d,side=0,acc=5,h=None):
    p=json.loads(await J(f"JSON.stringify(move(green(),axis()+180,{d},{side}))"));await pg.evaluate("a=>__geo(...a)",[*p,acc])
  async def keys(x):
    for k in str(x):await pg.click(f'#padg button[data-k="{k}"]')
    await pg.click('#padd')
  shot=lambda n:pg.screenshot(path=f'out/{n}.png')
  await J("loadCourse('kiahuna')");await pg.click('#play');await geo(140);await pg.click('#usegps');await pg.wait_for_timeout(4500);await pg.click('#views [data-v=green]');await shot('k0')
  # Pin panel: the number is there at once, and through GPS that wanders 8 yards while he stands there
  await pg.click('#pinb');await pg.click('#pd');await keys(147);seen=set()
  for i in range(24):
    await geo(140+[0,3,-4,7,5][i%5],[0,2,-3][i%3]);seen.add(await pg.input_value('#pd'));await pg.wait_for_timeout(500)
  ok('typed pin distance never changes while he stands there',seen=={'147'},seen);await pg.click('#pd');await keys(133);await pg.click('#pdone');await pg.wait_for_timeout(300);ok('Done straight after typing keeps it',await pg.inner_text('#dist')=='133');await pg.wait_for_timeout(7000);ok('still there 7 s later',await pg.inner_text('#dist')=='133' and await pg.is_visible('#dlk'));await shot('k2')
  await geo(60,10,4);await pg.wait_for_timeout(13000);d=await J("dist(here(),flag())");ok('he walks on: his distance follows, nothing to unlock',abs(float(await pg.inner_text('#dist'))-d)<1 and not await pg.is_visible('#dlk') and 'unlock' not in await pg.inner_text('#toast'),round(d))
  # way off: the number still wins
  await J("S.reads={};S.pins={};render()");await geo(150,0,4);await pg.click('#usegps');await pg.wait_for_timeout(4500);await pg.click('#pinb');await pg.click('#pd');await keys(195);await pg.wait_for_timeout(7500);ok('GPS 45 yds out: pin stays on the green, he moves',await pg.input_value('#pd')=='195' and await J("inside(flag(),greenPoly())") and abs(await J("dist(pos(),flag())")-195)<.1);await pg.click('#pclr');await pg.click('#pinb') if not await J("mode=='pin'") else None;await pg.click('#pdone');await J("unlock();render()")
  # main screen
  await pg.click('#next');await geo(165,8,30);await pg.click('#usegps');await pg.wait_for_timeout(9000);await pg.click('#distbox');await shot('k4');await keys(152);await pg.wait_for_timeout(200)
  ok('main screen number',await pg.inner_text('#dist')=='152' and await pg.is_visible('#dlk') and abs(await J("dist(pos(),flag())")-152)<.05,(await pg.inner_text('#dl'),await pg.inner_text('#pl')));ok('pin did not move',not await J("!!S.pins[S.hole]"));await shot('k5')
  for i in range(8):
    await geo(160+i,i,25);await pg.wait_for_timeout(1500)
  ok('GPS does not change it',await pg.inner_text('#dist')=='152')
  # GPS 38 yds out when he types, then good and agreeing with him: nothing to ask. Later he walks on: it asks, for a few seconds
  await J("clearShot();render()");await geo(190,0,6);await pg.click('#usegps');await pg.wait_for_timeout(9000);await pg.click('#distbox');await keys(152);await geo(151,0,4);await pg.wait_for_timeout(12000);ok('GPS comes to agree: no message','unlock' not in await pg.inner_text('#toast'),await pg.inner_text('#toast'));await geo(90,0,4)
  for _ in range(60):
    t=await pg.inner_text('#toast')
    if 'unlock' in t:break
    await pg.wait_for_timeout(300)
  ok('walked on: it asks and keeps the number',await pg.inner_text('#dist')=='152' and 'Tap to unlock' in t,t);await pg.wait_for_timeout(9000);ok('and stops asking after 8 s','unlock' not in await pg.inner_text('#toast') and await pg.inner_text('#dist')=='152')
  await J("clearShot();render()");await geo(165,8,30);await pg.click('#usegps');await pg.wait_for_timeout(9000);await pg.click('#distbox');await keys(152)
  # slide round
  await pg.click('#mM');b0=await J("bear(flag(),pos())");bx=await pg.locator('#mdot').bounding_box();await pg.mouse.move(bx['x']+9,bx['y']+9);await pg.mouse.down();await pg.mouse.move(bx['x']+60,bx['y']+9,steps=5);await pg.wait_for_timeout(100);await pg.mouse.up();await pg.wait_for_timeout(100)
  ok('Me slides at the same distance',abs(await J("dist(pos(),flag())")-152)<.05 and abs(await J("turn(%f,bear(flag(),pos()))"%b0))>2);await shot('k6');await pg.click('#mT')
  await pg.click('#views [data-v=green]');await pg.click('#pinb');bx=await pg.locator('#pdot').bounding_box();await pg.mouse.move(bx['x']+17,bx['y']+17);await pg.mouse.down();await pg.mouse.move(bx['x']-20,bx['y']+40,steps=5);await pg.wait_for_timeout(100);await pg.mouse.up();await pg.click('#pdone');ok('moving the pin keeps the 152',await pg.inner_text('#dist')=='152' and abs(await J("dist(pos(),flag())")-152)<.05)
  h=await J("S.hole");await pg.reload();await pg.wait_for_timeout(1500);ok('kept after a reload',await J("S.hole")==h and await pg.inner_text('#dist')=='152',await pg.inner_text('#dist'))
  await pg.click('#distbox');ok('pad offers Unlock',await pg.inner_text('#padc')=='Unlock');await pg.click('#padc');ok('unlocked from the pad',not await J("!!lock"));await pg.click('#distbox');await keys(150);await pg.click('#next');ok('next hole lets go',not await J("!!lock"))
  # no GPS at all: from the line of the hole
  await pg.evaluate("__geo(null)");await J("S.hole=8;gps=null;gpsErr='x';clearShot();render()");await pg.click('#distbox');await keys(170);ok('no GPS: on the line of the hole',abs(await J("dist(pos(),flag())")-170)<.05 and await J("nearPath(pos(),path())[0]")<3)
  await J("target=move(pos(),bear(pos(),green()),100,10);render()");await pg.click('#distbox');ok('asks about the red dot','red dot' in await pg.inner_text('#padt'));await keys(95);ok('red dot distance held',await pg.inner_text('#dist')=='95' and abs(await J("dist(pos(),target)")-95)<.05)
  # one size of green
  for h in (0,2,6,12):
    await J(f"S.hole={h};clearShot();gps=null;S.pins={{}};S.reads={{}};me=move(green(),axis()+180,130,0);render()");await pg.click('#views [data-v=green]');K=[]
    for t in ('.17','.5','.83'):
      await pg.click('#pinb');await pg.click(f'#pinp [data-t="{t}"]');p=await J("view.k");await pg.click('#pdone');K.append((round(p,4),round(await J("view.k"),4)))
    ok(f'green {h+1} keeps its size',len(set(K))==1,K)
  # Done goes to the next hole
  await J("S.hole=2;clearShot();me=move(flag(),axis()+180,6,0);render()");await pg.click('#puttb');await pg.wait_for_timeout(8600);await pg.click('#pread');await pg.wait_for_timeout(200);await pg.click('#pvdone');await pg.wait_for_timeout(200);ok('Done: next hole',await J("S.hole")==3,await pg.inner_text('#toast'));await shot('k7');await pg.click('#next');await pg.click('#toast');ok('and back, even after tapping ahead',await J("S.hole")==2)
  ok('page errors',not errs,errs);print('FAILED' if bad else 'errs []',bad)
run(main)
