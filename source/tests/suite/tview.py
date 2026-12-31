"""tview.py : the Putt button and its two steps, the number pad, the pin panel and its three numbers, triangulation, zoom lock, Ball prefill."""
import sys,os;sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from common import *
bad=[]
def ok(n,v,x=''):
  if not v:bad.append(n)
  print('ok ' if v else 'BAD',n,x)
async def main(b):
  c=await b.new_context(viewport={'width':393,'height':714},device_scale_factor=2,geolocation={'latitude':21.89,'longitude':-159.46,'accuracy':5},permissions=['geolocation'],has_touch=True,is_mobile=True)
  await c.add_init_script("window.__old=false;DeviceOrientationEvent.requestPermission=async()=>navigator.userActivation.isActive?'granted':'denied'")
  pg=await c.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
  await pg.route('**/api.open-meteo.com/**',lambda r:r.fulfill(json=WX,headers={'Access-Control-Allow-Origin':'*'}))
  await pg.route('**/index.html',lambda r:r.fulfill(path='dist/test.html',content_type='text/html'))
  await pg.goto('https://caddie.test/test/index.html');await pg.wait_for_timeout(300)
  J=lambda e:pg.evaluate("a=>__t(a)",e)
  async def geo(e,acc=4):
    p=json.loads(await J("JSON.stringify(%s)"%e));await c.set_geolocation({'latitude':p[0],'longitude':p[1],'accuracy':acc})
  async def keys(s):
    for k in s:await pg.click(f'#padg button[data-k="{k}"]')
  async def hop(e,acc,steps=5):
    for i in range(steps):
      await geo(f"move({e},0,{(i%3-1)*.4},{(i%2)*.4})",acc);await pg.wait_for_timeout(700)
  shot=lambda n:pg.screenshot(path=f'out/{n}.png')
  await J("loadCourse('kiahuna')")
  # green speed box on the start page uses the pad, number preselected
  await pg.click('#stp');ok('pad opens on start page',await pg.is_visible('#dPad'));ok('number selected',await pg.eval_on_selector('#padv',"e=>e.classList.contains('sel')"))
  await keys('9');await pg.click('#padd');ok('first key replaces',await J("stimp()")==9,await J("stimp()"));await J("S.speeds={}")
  await pg.click('#play');await pg.wait_for_timeout(400)
  await J("S.hole=2;S.pins={2:move(green(),axis(),4,3)};render()")
  ok('no Putt button far away',not await pg.is_visible('#puttb'))
  await geo("move(flag(),axis()+200,12,0)");await J("gps=null");await pg.click('#usegps');await pg.wait_for_timeout(2500)
  ok('Putt button on the green',await pg.is_visible('#puttb'));ok('no putt read yet',await J("!last.ong&&last.green===true"));await shot('v0')
  t=pg.click('#puttb');await t;await pg.wait_for_timeout(300);ok('placing',await J("putting")=='place');await shot('v1')
  await hop("move(flag(),axis()+200,12,0)",4,7);await pg.wait_for_timeout(1500)
  ok('GPS good',await J("pv.state")=='good',await pg.inner_text('#pgps'))
  d=await J("dist(me,flag())");ok('2 ft nearer than he stands',abs(d-(12-2/3))<.8,round(d,2));await shot('v2')
  m=await pg.eval_on_selector('#mapbox',"e=>{const r=e.getBoundingClientRect();return [r.width,r.height]}");ok('map fills the screen',m[0]>=392 and m[1]>=712,m)
  # paces
  await pg.click('#pdistb');await keys('9.5');await shot('v3');await pg.click('#padd');await pg.wait_for_timeout(200)
  ok('paced 9.5',abs(await J("dist(me,flag())")-9.5)<.01,await pg.inner_text('#pdistb'))
  async def drag(p,dx,dy):
    q=json.loads(await J("JSON.stringify((()=>{const a=wrap(%s,view.v);return [(a[0]-view.x0)/view.k,(a[1]-view.y0)/view.k]})())"%p))
    await pg.mouse.move(*q);await pg.mouse.down();await pg.mouse.move(q[0]+dx/2,q[1]+dy/2);await pg.wait_for_timeout(60);await pg.mouse.move(q[0]+dx,q[1]+dy);await pg.wait_for_timeout(60);await pg.mouse.up();await pg.wait_for_timeout(80)
  lk=lambda:pg.evaluate("[document.querySelector('#pdistb').className,!document.querySelector('#pdistl').hidden,document.querySelector('#plockt').textContent,!!document.querySelector('#lring')]")
  ok('shown as locked',await lk()==['on',True,'Unlock',True],await lk())
  p0=await J("JSON.stringify(me)");await pg.click('#plock');await pg.wait_for_timeout(100);ok('unlock leaves the ball there',await lk()==['',False,'Lock',False] and await J("JSON.stringify(me)")==p0)
  await drag('me',0,40);ok('then it slides freely',abs(await J("dist(me,flag())")-9.5)>.5);await shot('l1');await pg.click('#plock');d=await J("dist(me,flag())");ok('Lock holds the distance shown, to half a pace',abs(d*2-round(d*2))<.02 and (await lk())[0]=='on',d)
  await pg.click('#pgps');await hop("move(flag(),axis()+230,14,0)",4,7);await pg.wait_for_timeout(1200);ok('GPS changes only the direction',abs(await J("dist(me,flag())")-d)<.02,await pg.inner_text('#pgps'));await shot('l2')
  await pg.click('#pdistb');await keys('12.5');await pg.click('#padd');await pg.wait_for_timeout(150);a=await pg.inner_text('#pdistv');await pg.click('#pread');await pg.wait_for_timeout(200);z=(a,await pg.inner_text('#dist'),await pg.inner_text('#plw'));ok('a typed 12½ shows as 12½ on both steps',z[0]=='12½ paces' and z[1].startswith('12½'),z);await pg.click('#pvback');await pg.wait_for_timeout(150)
  await pg.click('#plock');await drag('me',0,9);await pg.click('#plock');z=(await J("pv.lock"),await pg.inner_text('#pdistv'));ok('Lock holds what it shows',z[1]==f"{z[0]:g} paces".replace('.5','½'),z)
  await pg.click('#pdistb');ok('one way to unlock',not await pg.is_visible('#padc'));await keys('9.5');await pg.click('#padd');await pg.wait_for_timeout(150)
  b0=await J("bear(flag(),me)");v0=await J("view.k");await drag('me',60,-20);ok('slides round the pin at 9.5',abs(await J("dist(me,flag())")-9.5)<.01 and abs(await J("bear(flag(),me)")-b0)>5);ok('map holds still',abs(await J("view.k")-v0)<1e-9)
  f0=await J("JSON.stringify(flag())");await drag('flag()',-30,10);ok('flag moves',await J("JSON.stringify(flag())")!=f0);ok('ball keeps its paces',abs(await J("dist(me,flag())")-9.5)<.01);await shot('v4')
  await pg.click('#pread');await pg.wait_for_timeout(200);ok('reading',await J("last.ong&&!!last.putt")==True,await pg.inner_text('#sugg'));ok('read step says locked',await pg.inner_text('#dl')=='To hole, locked');await shot('v5')
  for t in range(0,360,40):
    await J("me=move(flag(),%d,5,0);render()"%t);z=await pg.evaluate("[...document.querySelectorAll('#minis circle')].map(c=>[+c.getAttribute('cx'),+c.getAttribute('cy')])");bx=await pg.evaluate("(()=>{const b=[...document.querySelectorAll('#minis path')].at(-2).getBBox();return[b.x,b.y,b.x+b.width,b.y+b.height]})()")
    ok('corner map: ball under the pin, green fits, from %d'%t,abs(z[0][0]-z[1][0])<.3 and z[1][1]>z[0][1]+5 and min(bx)>=0 and bx[2]<=92 and bx[3]<=104)
  await pg.click('#mini');ok('corner map goes back',await J("putting")=='place');await pg.click('#pread');await pg.click('#pvdone');ok('done',await J("putting")=='' and await J("me")is None);ok('rail back',await pg.is_visible('.rail'))
  # weak GPS, and putting from the fringe
  await geo("move(green(),axis()+180,22,0)",16);await J("gps=null");await pg.click('#usegps');await pg.wait_for_timeout(300);await pg.click('#puttb');await pg.wait_for_timeout(8600);ok('weak GPS is said',await J("pv.state")=='weak',await pg.inner_text('#pgps'))
  await pg.click('#pread');await pg.wait_for_timeout(200);ok('from the fringe',(await pg.inner_text('#sl'))=='From the fringe',await pg.inner_text('#pl'));await shot('v6');await pg.click('#pvdone')
  # fringe costs pace: the same putt with the fringe as fast as the green would play shorter
  r=json.loads(await J("(()=>{const h=flag(),G=greenPoly();let p=null;for(let d=5;d<30&&!p;d+=.5){const q=move(green(),axis()+180,d,0);if(!inside(q,G)&&d>3)p=move(green(),axis()+180,d+1.5,0)}const a=putt(p,h);return JSON.stringify([a.ft,a.plays,!!a.none])})()"));print('fringe putt',r)
  # pin panel and its numbers
  await geo("move(green(),axis()+180,120,0)");await J("gps=null");await pg.click('#usegps');await pg.wait_for_timeout(2600);await J("S.pins={};render()");await pg.click('#views [data-v=green]');await pg.click('#pinb');await pg.wait_for_timeout(200);await shot('v7')
  w=await pg.eval_on_selector('#pinp',"e=>{const r=e.getBoundingClientRect();return [r.left,r.width,e.scrollHeight-e.clientHeight]}");ok('pin panel on the right and fits',w[0]>270 and w[2]<=0,w)
  await pg.click('#poff');await pg.click('#padm') if False else None;await keys('4');await pg.click('#padm');await pg.click('#padd');await pg.wait_for_timeout(100);ok('minus 4 from the middle',abs(await J("sheet(flag()).off")+4)<.6,await pg.inner_text('#psh'))
  await pg.click('#pon');await keys('15');await pg.click('#padd');await pg.wait_for_timeout(100);ok('15 on',abs(await J("sheet(flag()).on")-15)<.6)
  await pg.click('#plr');await keys('5');await pg.click('#pads [data-s=R]');await shot('v8');await pg.click('#padd');await pg.wait_for_timeout(100);ok('5 from the right',abs(await J("sheet(flag()).right")-5)<.6,await pg.inner_text('#psh'));await shot('v9')
  # triangulation with a fresh fix
  await J("S.pins={};S.reads={};lock=null;window.__f=move(green(),axis()+30,5,0);mode='target';render()")
  for a in(180,250):
    await geo("move(green(),axis()+%d,100,0)"%a,8);await J("mode='target';me=null;gps=null;render()");await pg.click('#usegps');await pg.wait_for_timeout(2600)
    if await J("mode")!='pin':await pg.click('#pinb')
    dd=await J("Math.round(dist(move(green(),axis()+%d,100,0),__f))"%a);await pg.click('#pd');await keys(str(dd));await pg.click('#padd');await pg.wait_for_timeout(6600)
  e=await J("dist(flag(),__f)");ok('two readings place the pin at 8 m GPS',e<3,(round(e,1),await pg.inner_text('#ped')));await pg.click('#pdone')
  # ball
  sel="e=>e.classList.contains('sel')&&e.textContent"
  aim=lambda a:pg.evaluate("a=>new Promise(r=>{let k=0;const t=setInterval(()=>{dispatchEvent(new DeviceOrientationEvent('deviceorientation',{alpha:360-a,beta:0,gamma:0}));if(++k>14){clearInterval(t);r()}},50)})",a)
  await J("mode='target';me=null;ball=null;S.pins={};S.reads={};render()")
  await geo("move(green(),axis()+180,140,0)");await pg.click('#mB');await pg.wait_for_timeout(700)
  want=await J("n(dist(gps.p,flag()))");ok('flag number first, selected, from fresh GPS',await pg.eval_on_selector('#padv',sel)==str(want) and abs(want-140)<2,(await pg.inner_text('#padt'),want));await shot('b1')
  await pg.click('#padd');await pg.wait_for_timeout(100);ok('then 60, selected',await pg.eval_on_selector('#padv',sel)=='60',await pg.inner_text('#padt'));await shot('b2')
  await pg.click('#padd');await aim(10);ok('then straight to pointing',await pg.is_visible('#b1') and not await pg.is_visible('#dPad'));await shot('b3')
  await pg.click('#bf');await aim(50);await pg.click('#bb');await pg.wait_for_timeout(100);print('   ',await pg.inner_text('#bres'),(await pg.inner_text('#bdet'))[:80]);await pg.click('#bmap');await pg.wait_for_timeout(200);ok('ball on the map 60 from me',abs(await J("ball.d")-60)<.01 and await J("mode")=='ball')
  await J("$('usegps').onclick()");await pg.click('#mB');await pg.wait_for_timeout(300);await keys('133');await pg.wait_for_timeout(1200);ok('GPS leaves a typed number alone',await pg.inner_text('#padv')=='133');await pg.click('#padd');await keys('45');await pg.click('#padd');await aim(0);ok('both changed',await J("bf.fd")==133 and await J("bf.bd")==45)
  await pg.click('#dBall [data-close]');await pg.click('#mB');await pg.click('#padd');await pg.click('#padc');await pg.wait_for_timeout(200);ok('place on map instead',await J("mode")=='ball' and await J("ball.d")==60);await J("$('usegps').onclick()")
  await pg.click('#mB');await pg.click('#dPad [data-close]');ok('cancel shows both numbers',await pg.is_visible('#bfl') and await pg.is_visible('#bbl') and await pg.is_visible('#bskip'));await pg.click('#dBall [data-close]')
  # zoom lock: a two-finger move outside the map is refused
  z=await pg.evaluate("""()=>{const e=document.querySelector('header'),T=(i,x)=>new Touch({identifier:i,target:e,clientX:x,clientY:30}),v=new TouchEvent('touchmove',{touches:[T(1,50),T(2,150)],cancelable:true,bubbles:true});e.dispatchEvent(v);const g=new Event('gesturestart',{cancelable:true,bubbles:true});e.dispatchEvent(g);return [v.defaultPrevented,g.defaultPrevented]}""");ok('page zoom refused',all(z),z)
  await J("zm={f:3,x:20,y:20};view=null;render()");ok('Zoom out shows',await pg.is_visible('#zout'));await pg.click('#zout');ok('Zoom out works',await J("zm.f")==1)
  # cover and max, both ways
  await J("wx={...wx,speed:14,from:axis(),src:'manual',at:Date.now()};S.hole=6;S.pins={};clearShot();zoom='green';me=move(green(),axis()+180,130,0);shown='';render()");print('header',(await pg.inner_text('.nums')).replace('\n',' | '));await shot('v10');await pg.click('#plbox');await pg.wait_for_timeout(100);print((await pg.inner_text('#win')).replace('\n',' | ')[:200]);await pg.click('#dPL [data-close]')
  # ovals: long goes left for every club that carries a lean
  print('tilt',await J("JSON.stringify(Object.entries(PAT).map(([k,v])=>[k,+(v.vs/Math.sqrt(v.vv*v.ss)).toFixed(2)]))"))
  ok('page errors',not errs,errs);print('FAILED' if bad else 'errs []',bad)
run(main)
