"""tfind.py : Find green. Landmark and turn, compass only, red dot, and what can go wrong; and the smarter target."""
import sys,os;sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from common import *
bad=[]
def ok(n,v,x=''):
  if not v:bad.append(n)
  print('ok ' if v else 'BAD',n,x)
async def main(b):
  c=await b.new_context(viewport={'width':393,'height':714},device_scale_factor=2,has_touch=True,is_mobile=True)
  await c.add_init_script("window.__old=false;DeviceOrientationEvent.requestPermission=async()=>window.__perm||'granted'")
  pg=await c.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));await pg.route('**/api.open-meteo.com/**',lambda r:r.fulfill(json=WX,headers={'Access-Control-Allow-Origin':'*'}));await pg.route('**/index.html',lambda r:r.fulfill(path='dist/test.html',content_type='text/html'))
  await pg.goto('https://caddie.test/test/index.html');await pg.wait_for_timeout(300);J=lambda e:pg.evaluate("a=>__t(a)",e);await J("loadCourse('kiahuna')");await pg.click('#play')
  # point the top of the phone at a true bearing: the sensor's own zero is anywhere (here 77 degrees round), the compass reads magnetic north
  async def point(t,j=.3,comp=None):
    await pg.evaluate("([a,j,m])=>{clearInterval(window.__iv);window.__iv=setInterval(()=>{const e=new DeviceOrientationEvent('deviceorientation',{alpha:((360-a-77)%360+360)%360+Math.random()*j,beta:10,gamma:0});if(m!=null){Object.defineProperty(e,'webkitCompassHeading',{value:m});Object.defineProperty(e,'webkitCompassAccuracy',{value:12})}dispatchEvent(e)},30)}",[t,j,comp]);await pg.wait_for_timeout(700)
  await J("S.hole=1;clearShot();me=move(green(),axis()+180,165,0);zoom='hole';shown='';view=null;render()");await pg.wait_for_timeout(150);ok('button on the hole view',await pg.is_visible('#fndb'));await pg.screenshot(path='out/f0.png');await pg.click('#fndb');await pg.wait_for_timeout(150);N=await J("document.querySelectorAll('.lmk').length");ok('landmarks ringed',N>0,N);await pg.screenshot(path='out/f1.png')
  m=json.loads(await J("JSON.stringify((()=>{const L=landmarks().sort((a,b)=>dist(pos(),b)-dist(pos(),a)),p=L.find(q=>{const a=wrap(q,view.v),y=(a[1]-view.y0)/view.k;return y>20&&y<440}),a=wrap(p,view.v);return {x:(a[0]-view.x0)/view.k,y:(a[1]-view.y0)/view.k,b:bear(pos(),p),g:bear(pos(),green()),d:dist(pos(),p)}})())"));bx=await pg.locator('#map').bounding_box()
  await pg.mouse.click(bx['x']+m['x'],bx['y']+m['y']);await pg.wait_for_timeout(200);ok('asks him to point at the bunker','bunker' in await pg.inner_text('#ft'),(await pg.inner_text('#ft'),await pg.inner_text('#fh')));await point(m['b']);await pg.screenshot(path='out/f2.png');await pg.click('#fgo')
  T=lambda a,b:(b-a+540)%360-180
  for off in (35,-20,6):
    await point(m['g']+off);t=await pg.inner_text('#fbig');ok(f'{off} degrees off',abs(int(t.split()[1][:-1])-abs(off))<=1 and ('left' if off>0 else 'right') in t,t)
  await pg.screenshot(path='out/f3.png');await point(m['g']);ok('on line',await pg.inner_text('#fbig')=='On line' and await J("$('dFind').classList.contains('online')"),await pg.inner_text('#fnote'));await pg.screenshot(path='out/f4.png')
  await J("(listen(false),onSleep())");ok('asleep is said, not shown as on line','sleep' in await pg.inner_text('#fmsg') and not await J("$('dFind').classList.contains('online')"));await J("listen(true,findTurn);$('fmsg').textContent=''");await pg.wait_for_timeout(100)
  await J("fnd.at=Date.now()-61000");await pg.wait_for_timeout(150);ok('reminds after a minute','again' in await pg.inner_text('#fmsg'));await pg.click('#fagain');ok('back to step 1',await pg.is_visible('#fgo'));await point(m['b'],40);await pg.click('#fgo');ok('moving phone refused','moving' in await pg.inner_text('#fmsg'));await pg.click('#dFind [data-close]');await pg.wait_for_timeout(100);ok('sensor off when closed',not await J("listening"))
  # red dot, and compass only
  await J("target=move(green(),axis(),0,12);render()");g2=await J("bear(pos(),target)");await pg.click('#fndb');await pg.click('#fcomp');await point(0,.2,(g2-9.2)%360);await pg.wait_for_timeout(2300);t=await pg.inner_text('#fbig');ok('compass: middle first','Turn' in t and 'left' in t,t);await pg.click('#fdot');await pg.wait_for_timeout(150);ok('red dot: on line, true north allowed for',await pg.inner_text('#fbig')=='On line',await pg.inner_text('#fnote'));await pg.screenshot(path='out/f5.png');await pg.click('#dFind [data-close]')
  await pg.click('#fndb');await pg.click('#fcomp');await point(0);await pg.wait_for_timeout(2400);ok('no compass is said',"doesn't share" in await pg.inner_text('#fmsg'));await pg.click('#dFind [data-close]');await pg.evaluate("window.__perm='denied'");await pg.click('#fndb');await pg.click('#fcomp');await pg.wait_for_timeout(200);ok('motion off is said','Motion access' in await pg.inner_text('#fmsg'));await pg.click('#dFind [data-close]');await pg.click('#fndb');await pg.click('#fcancel');ok('cancel',await J("mode")=='target')
  # smarter target
  await J("S.hole=6;clearShot();S.pins={6:onGreen(move(green(),axis(),0,12))};me=move(green(),axis()+180,145,0);zoom='green';shown='';view=null;render()");ok('smart target offered',await pg.is_visible('#smt'),await pg.inner_text('#smt'));p0=await J("JSON.stringify(last.smart.p)");await pg.click('#smt');ok('used',await J("JSON.stringify(target)")==p0 and 'on' in await pg.inner_text('#smt') and await J("dist(last.t,last.smart.p)")<.1);ok('still the same spot',await J("JSON.stringify(last.smart.p)")==p0,await pg.inner_text('#fb'));await pg.click('#smt');ok('back to the pin',await J("!target"))
  z=json.loads(await J("""(()=>{let n=0,worse=0,off=0,mid=0;for(let h=0;h<18;h++){S.hole=h;for(const x of [-.35,0,.35]){clearShot();const s=sheet(green());S.pins={[h]:onGreen(move(green(),axis(),0,x*s.depth))};me=move(green(),axis()+180,150,0);render();const q=last.smart;if(!q)continue;n++;if(!x)mid++;if(!inside(q.p,greenPoly()))off++;if(dist(q.p,green())>dist(flag(),green())+1)worse++}}return JSON.stringify({n,worse,off,mid})})()"""));ok('always on the green, never farther from the middle than a tucked pin',z['off']==0 and z['worse']<=1 and z['n']>10,z)
  await J("S.tour=true;render()");ok('tournament mode hides both',not await pg.is_visible('#smt') and not await pg.is_visible('#fndb'));await J("S.tour=false;render()")
  ok('errors',not errs,errs);print('FAILED' if bad else 'errs []',bad)
run(main)
