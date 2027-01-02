"""tball.py : Ball. Two presses, number and direction together, and everything that can go wrong."""
import sys,os;sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from common import *
bad=[]
def ok(n,v,x=''):
  if not v:bad.append(n)
  print('ok ' if v else 'BAD',n,x)
async def main(b):
  async def new(w=393,h=714,cs='light'):
    c=await b.new_context(viewport={'width':w,'height':h},device_scale_factor=2,geolocation={'latitude':H[4]['path'][1][0],'longitude':H[4]['path'][1][1],'accuracy':5},permissions=['geolocation'],has_touch=True,is_mobile=True,color_scheme=cs)
    await c.add_init_script("window.__old=false;DeviceOrientationEvent.requestPermission=async()=>window.__perm||'granted';window.__n=0;{const a=window.addEventListener.bind(window),r=window.removeEventListener.bind(window);window.addEventListener=(t,...x)=>{if(t==='deviceorientation')__n++;a(t,...x)};window.removeEventListener=(t,...x)=>{if(t==='deviceorientation')__n--;r(t,...x)}}")
    pg=await c.new_page();pg.errs=[];pg.on('pageerror',lambda e:pg.errs.append(str(e)))
    await pg.route('**/api.open-meteo.com/**',lambda r:r.fulfill(json=WX,headers={'Access-Control-Allow-Origin':'*'}));await pg.route('**/index.html',lambda r:r.fulfill(path='dist/test.html',content_type='text/html'))
    await pg.goto('https://caddie.test/test/index.html');await pg.wait_for_timeout(300);await pg.evaluate("a=>__t(a)","loadCourse('kiahuna')");await pg.click('#play');await pg.evaluate("a=>__t(a)","go(4)");await pg.wait_for_timeout(3000);return pg
  pg=await new();J=lambda e:pg.evaluate("a=>__t(a)",e)
  async def aim(al,be=20,ga=3,j=.6):
    await pg.evaluate("([a,b,g,j])=>{clearInterval(window.__iv);window.__iv=setInterval(()=>{dispatchEvent(new DeviceOrientationEvent('deviceorientation',{alpha:a+Math.random()*j,beta:b,gamma:g}))},30)}",[al,be,ga,j]);await pg.wait_for_timeout(800)
  async def keys(x):
    for k in str(x):await pg.click(f'#padg button[data-k="{k}"]')
  g=await J("n(dist(pos(),flag()))");await pg.click('#mB');await aim(100);ok('step 1, number ready',await pg.inner_text('#padv')==str(g) and await pg.is_visible('#bptr'),await pg.inner_text('#padt'));await pg.screenshot(path='out/b1.png')
  ok('arrow at the top, Enter on screen',(await pg.locator('#bptr').bounding_box())['y']<12 and (lambda r:r['y']+r['height']<=714)(await pg.locator('#padd').bounding_box()),await pg.evaluate("document.getElementById('dPad').scrollHeight-document.getElementById('dPad').clientHeight"))
  await pg.click('#padd');await aim(77);ok('step 2 with 60',await pg.inner_text('#padv')=='60' and 'Turned 23' in await pg.inner_text('#padh') and 'right' in await pg.inner_text('#padh'),await pg.inner_text('#padh'));await pg.screenshot(path='out/b2.png');await keys(40);await pg.click('#padd');await pg.wait_for_timeout(300)
  o=json.loads(await J("JSON.stringify([dist(ball.o,me),turn(bear(ball.o,flag()),ball.b),dist(me,flag()),dist(ball.o,flag()),mode])"));w=(o[3]**2+1600-2*o[3]*40*__import__('math').cos(__import__('math').radians(23)))**.5
  ok('ball is right',abs(o[0]-40)<.1 and abs(o[1]-23)<1 and abs(o[2]-w)<1 and o[4]=='ball',(o,round(w,1)));ok('straight to the map, sensor off',not await pg.is_visible('#dPad') and await pg.evaluate("__n")==0,await pg.inner_text('#toast'));await pg.screenshot(path='out/b3.png')
  await pg.click('#usegps');ok('GPS goes back',await J("!ball&&!me"))
  # new pin number moves the pin
  await pg.click('#mB');await aim(50);await keys(g-6);await pg.click('#padd');await aim(60);await pg.click('#padd');await pg.wait_for_timeout(200);ok('typed pin distance',abs(await J("dist(ball.o,flag())")-(g-6))<.1 and await J("turn(bear(ball.o,flag()),ball.b)")<-9);await pg.click('#usegps')
  # a decimal or a red-dot lock, Enter twice: the pin is left alone (Fable, Jan 1, 2027)
  for setup in ("holdYou(147.5,null)","(target=move(pos(),bear(pos(),green()),90,5),holdYou(90,target))"):
    await J("clearShot();S.pins={};S.reads={};render()");await J(setup);await pg.click('#mB');await aim(50);await pg.click('#padd');await aim(60);await pg.click('#padd');await pg.wait_for_timeout(150);ok('Ball leaves the pin alone',await J("!S.pins[S.hole]&&!readings().length&&!!ball"));await J("$('usegps').onclick()")
  # shaking, bad numbers, map, cancel, time out, no sensor
  await pg.click('#mB');await aim(50,20,3,30);await pg.click('#padd');ok('moving phone',"moving" in await pg.inner_text('#padmsg') and '1.' in await pg.inner_text('#padt'),await pg.inner_text('#padmsg'));await aim(50);await keys(3);await pg.click('#padd');ok('silly number','5 to 600' in await pg.inner_text('#padmsg'));await keys('')if False else None
  await pg.click('#dPad [data-close]');await pg.wait_for_timeout(100);ok('Cancel stops the sensor',await pg.evaluate("__n")==0 and await J("!ball&&!listening"))
  await pg.click('#mB');await aim(50);await pg.click('#padd');await J("bf.at=Date.now()-70000");await aim(40);await pg.click('#padd');await pg.wait_for_timeout(100);ok('over a minute: back to the pin','1.' in await pg.inner_text('#padt') and 'minute' in await pg.inner_text('#padmsg'));await J("listen(false)");await pg.click('#padd');ok('asleep: wakes',await J("listening"),await pg.inner_text('#padmsg'));await aim(50);await pg.click('#padc');ok('map instead asks for the ball','ball' in await pg.inner_text('#padt') and not await pg.is_visible('#bptr'));await pg.screenshot(path='out/b4.png');await pg.click('#padd');await pg.wait_for_timeout(100);ok('ball on the ring at 60',abs(await J("dist(ball.o,me)")-60)<.1);await pg.click('#usegps')
  await pg.evaluate("window.__perm='denied'");await pg.click('#mB');await pg.wait_for_timeout(200);ok('motion off is said','Motion access is off' in await pg.inner_text('#padmsg'));await pg.click('#padd');ok('and does not go on','1.' in await pg.inner_text('#padt'));await pg.screenshot(path='out/b5.png');await pg.click('#dPad [data-close]');await pg.evaluate("window.__perm='granted'")
  ok('heading maths',await J("JSON.stringify([[0,0,0],[90,0,0],[0,90,0],[90,90,0],[0,45,0],[270,60,0],[30,20,10]].map(a=>Math.round(heading(...a))))")=="[0,270,0,270,0,90,330]",await J("JSON.stringify([[0,0,0],[90,0,0],[0,90,0],[90,90,0],[0,45,0],[270,60,0],[30,20,10]].map(a=>Math.round(heading(...a))))"));ok('errors',not pg.errs,pg.errs)
  for w,h in ((375,553),(375,667),(430,820)):
    p2=await new(w,h,'dark');await p2.click('#mB');await p2.wait_for_timeout(150);r=await p2.locator('#padd').bounding_box();ok(f'fits {w}x{h}',r['y']+r['height']<=h,(r['y']+r['height'],h));await p2.screenshot(path=f'out/bs{h}.png');await p2.context.close()
  print('FAILED' if bad else 'errs []',bad)
run(main)
