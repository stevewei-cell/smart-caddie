"""tarc.py : placing the pin with the rangefinder. One arc, two arcs, a third, replacing one by tapping it, unlocking, and the laser against a pin sheet."""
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
  await pg.goto('https://caddie.test/test/index.html');await pg.wait_for_timeout(300);J=lambda e:pg.evaluate("a=>__t(a)",e);N=lambda e:J("JSON.stringify(%s)"%e)
  async def keys(x):
    for k in str(x):await pg.click(f'#padg button[data-k="{k}"]')
    await pg.click('#padd');await pg.wait_for_timeout(150)
  async def stand(side,d,acc=3):
    # a spot d yards from the true pin T, side degrees round from the line of play
    p=json.loads(await N(f"move(window.T,axis()+180+{side},{d},0)"));await pg.evaluate("a=>__geo(...a)",[*p,acc]);await pg.click('#pdone') if await J("mode=='pin'") else None;await pg.click('#usegps');await pg.wait_for_timeout(3600)
  async def type(x):
    if await J("mode!='pin'"):await pg.click('#pinb')
    await pg.click('#pd');await keys(x);await pg.wait_for_timeout(3300)
  async def tap(i):
    t=json.loads(await N("arcTags"));t=[q for q in t if q[2]==i][0];bx=await pg.locator('#map').bounding_box();await pg.mouse.click(bx['x']+t[0],bx['y']+t[1]);await pg.wait_for_timeout(150)
  async def drag(dx,dy):
    bx=await pg.locator('#pdot').bounding_box();x,y=bx['x']+17,bx['y']+17;await pg.mouse.move(x,y);await pg.mouse.down();await pg.mouse.move(x+dx,y+dy,steps=6);await pg.wait_for_timeout(80);await pg.mouse.up();await pg.wait_for_timeout(120)
  shot=lambda n:pg.screenshot(path=f'out/{n}.png');off=lambda:J("dist(flag(),window.T)")
  await J("loadCourse('pgcc')");await pg.click('#play');await J("S.hole=8;S.pins={};S.reads={};clearShot();zoom='green';shown='';window.T=onGreen(move(green(),axis(),3,5));render()")
  await stand(0,140);await type(140);ok('one arc',await J("readings().length")==1 and await pg.locator('.arc').count()==1 and await pg.inner_text('#pclr')=='Unlock',await pg.inner_text('#ped'));await shot('r1')
  f0=await N("flag()");await drag(60,10);ok('slides along it, still 140 from where he stood',await N("flag()")!=f0 and abs(await J("dist(readings()[0].o,flag())")-140)<.05 and await J("readings().length")==1)
  await pg.click('[data-t=".17"]');ok('L keeps to the arc',abs(await J("dist(readings()[0].o,flag())")-140)<.05);await pg.click('#pdone');ok('arc shows in the green view',await pg.locator('.arc').count()==1);await shot('r2')
  await stand(75,45);ok('his own distance follows him',abs(float(await pg.inner_text('#dist'))-await J("dist(here(),flag())"))<1);await type(45);ok('two arcs: locked at the crossing',await J("pinLocked()") and await off()<1.5 and await pg.locator('.arc').count()==2 and await pg.is_visible('#pdl') and await J("!!document.querySelector('#plkd')"),(round(await off(),2),await pg.inner_text('#ped'),await pg.inner_text('#toast')));await shot('r3')
  f0=await N("flag()");await drag(40,30);ok("locked pin won't slide",await N("flag()")==f0 and 'locked' in await pg.inner_text('#toast'),await pg.inner_text('#toast'));await pg.click('[data-t=".83"]');ok('nor with L M R',await N("flag()")==f0)
  await stand(-60,70);await type(70);ok('third replaces the first',json.loads(await N("readings().map(r=>r.d)"))==[45,70] and await off()<1.5,(await N("readings().map(r=>r.d)"),round(await off(),2)))
  # tap an arc: shows its number; a new one from here replaces that arc
  await tap(0);ok('tapping an arc opens it with its number',await pg.inner_text('#padv')=='45' and 'Replace' in await pg.inner_text('#padt'),(await pg.inner_text('#padt'),await pg.inner_text('#padu')));await shot('r4');await pg.click('#dPad [data-close]')
  await stand(150,30);await pg.click('#pinb');await tap(0);await keys(30);await pg.wait_for_timeout(3300);ok('replaced with one from where he is now',json.loads(await N("readings().map(r=>r.d)"))==[70,30] and await off()<1.5,round(await off(),2))
  await tap(1);await keys(33);ok('same spot: corrects that arc',json.loads(await N("readings().map(r=>r.d)"))==[70,33] and abs(await J("dist(readings()[1].o,flag())")-33)<.6);await tap(1);await pg.click('#padc');ok('an arc can be removed',await J("readings().length")==1 and not await J("pinLocked()"))
  await pg.click('#pd');await keys(30);await pg.wait_for_timeout(3300);ok('locked again',await J("pinLocked()"));f0=await N("flag()");await pg.click('#pclr');ok('unlock: stays put, arcs gone, free',await N("flag()")==f0 and await pg.locator('.arc').count()==0 and await pg.inner_text('#pclr')=='Clear pin');await drag(-40,-30);ok('moves freely',await N("flag()")!=f0)
  # + from a new spot, with real GPS: a second distance; the first stays (his find, Jan 1, 2027)
  await J("S.reads={};S.pins={};render()");await stand(0,100);await type(100);await stand(85,53);await pg.click('#pinb');v=int(await pg.input_value('#pd'));k0=await J("view.k");await pg.click('#pinp [data-y="1"]');await pg.wait_for_timeout(3600);ok('+ leaves the 100 alone',json.loads(await N("readings().map(r=>r.d)"))==[100,v+1] and await pg.input_value('#pd')==str(v+1),(v,await N("readings().map(r=>r.d)")));await pg.click('#pinp [data-y="-1"]');await pg.click('#pinp [data-y="-1"]');await pg.wait_for_timeout(300);ok('then only the new one changes',json.loads(await N("readings().map(r=>r.d)"))==[100,v-1]);ok('no zoom while doing it',abs(await J("view.k")/k0-1)<.02);await pg.click('#pclr')
  # arcs that miss
  await J("S.reads={};S.pins={};render()");await stand(0,140);await type(140);await stand(75,45);await pg.click('#pinb');await pg.click('#pd');await keys(45);await pg.wait_for_timeout(3300);await J("S.reads[S.hole][0].d+=0;render()")
  m=json.loads(await J("""(()=>{const keep=[S.reads,S.pins];let worst=0,n=0,lockd=0,twice=0;for(const C of ['kiahuna','pgcc']){if(COURSE.id!==C)loadCourse(C);for(let h=0;h<18;h++){S.hole=h;for(const s of [60,90,-75]){S.pins={};S.reads={};me=null;const T=onGreen(move(green(),h*50,6,0)),a=move(T,axis()+180,130,0),c=move(T,axis()+180+s,50,0);takeShot(dist(a,T),null,a,true);takeShot(dist(c,T),null,c,true);n++;if(pinLocked())lockd++;const q=readings()[1];if(q&&q.alt){twice++;if(dist(flag(),T)>1&&dist(q.alt,T)<1)continue}worst=Math.max(worst,dist(flag(),T))}}}loadCourse('pgcc');S.hole=8;[S.reads,S.pins]=keep;render();return JSON.stringify({n,lockd,twice,worst:+worst.toFixed(2)})})()"""));ok('exact distances find the pin on every green',m['worst']<1 and m['lockd']==m['n'],m)
  await J("S.reads={};S.pins={};mode='target';render()");a=json.loads(await N("move(window.T,axis()+180,60,0)"));d=json.loads(await N("move(window.T,axis()+270,60,0)"));await J(f"takeShot(60,null,{a},true)");await J(f"takeShot(60+14,null,{d})");t=await pg.inner_text('#toast');print('   14 yds wrong:',t or await pg.inner_text('#ped'),await J("readings().length"))
  # laser against the pin sheet
  await J("S.reads={};S.pins={};S.numbers={};S.chose={};window.P=onGreen(move(green(),axis(),-6,-8));S.numbers={8:P};S.pins={8:P};mode='target';render()");await stand(0,120);await type(120)
  ok('one distance that disagrees: asked',await pg.is_visible('#askb'),await pg.inner_text('#askt'));ok('both pins on the map',await J("!!document.querySelector('.ghost')"));await shot('r5');await pg.click('#asksheet');ok('pin sheet',await J("dist(flag(),P)")<.1 and await J("readings().length")==0 and not await pg.is_visible('#askb'))
  await type(120);await pg.click('#asklaser');ok('laser',abs(await J("dist(readings()[0].o,flag())")-120)<.1 and not await pg.is_visible('#askb'));await stand(80,40);await type(40);ok('not asked twice on a hole',not await pg.is_visible('#askb') and await off()<1.5 and await J("pinLocked()"))
  await pg.click('#pclr');await J("S.numbers={8:move(T,40,2,0)};S.pins={8:S.numbers[8]};S.chose={};render()");await pg.click('#pd');await keys(40);await pg.wait_for_timeout(3300);ok('close to the sheet: not asked, says it agrees',not await pg.is_visible('#askb') and 'agrees' in await pg.inner_text('#toast'),await pg.inner_text('#toast'))
  await pg.click('#pdone');await J("window.near=1");await pg.click('#next');await pg.click('#prev');ok('arcs kept for the hole',await J("readings().length")==1);await pg.reload();await pg.wait_for_timeout(1500);ok('and after a reload',await J("readings().length")==1)
  # Putt: no arcs, and a locked pin stays
  await J("S.reads={};S.numbers={};S.pins={};window.T=onGreen(move(green(),axis(),3,5));render()");await J("takeShot(100,null,move(T,axis()+180,100,0),true)");await J("takeShot(40,null,move(T,axis()+270,40,0),true)");await stand(200,10);await pg.click('#puttb');await pg.wait_for_timeout(4500);ok('arcs on the Putt screen, pin locked',await pg.locator('.arc').count()==2 and 'Pin locked' in await pg.inner_text('#ptop'));await pg.click('#pclose')
  # overlaps at every size
  for w,h in ((375,553),(375,667),(393,714),(430,820)):
    await pg.set_viewport_size({'width':w,'height':h})
    for nm,cmd in (('chip','S.hole=2;clearShot();S.pins={};S.reads={};me=move(green(),axis()+180,26,0);zoom="green"'),('smart','S.hole=6;clearShot();S.pins={6:onGreen(move(green(),axis(),0,12))};me=move(green(),axis()+180,145,0);zoom="green"'),('smart hole','zoom="hole"')):
      await J(f"(()=>{{{cmd};shown='';view=null;say.until=0;render()}})()");await pg.wait_for_timeout(120)
      o=await pg.evaluate("""()=>{const ids=['shb','puttb','smt','fndb','views','pinb','slb','psh','zout'],R=ids.map(i=>[i,document.getElementById(i)]).filter(x=>!x[1].hidden&&x[1].offsetWidth).map(x=>[x[0],x[1].getBoundingClientRect()]),o=[];for(let i=0;i<R.length;i++)for(let j=i+1;j<R.length;j++){const a=R[i][1],b=R[j][1];if(a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1)o.push(R[i][0]+'/'+R[j][0])}return o}""");ok(f'no overlaps {nm} {w}x{h}',not o,o)
  ok('errors',not errs,errs);print('FAILED' if bad else 'errs []',bad)
run(main)
