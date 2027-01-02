"""tshort.py : chips and pitches. The landing spot against a brute-force search, the rule of 12 on flat ground, which club wins when, and the screens."""
import sys,os;sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from common import *
bad=[]
def ok(n,v,x=''):
  if not v:bad.append(n)
  print('ok ' if v else 'BAD',n,x)
async def main(b):
  pg=await page(b);J=lambda e:pg.evaluate("a=>__t(a)",e);await pg.evaluate("window.__old=false");await J("loadCourse('kiahuna')");await pg.wait_for_timeout(200)
  # every spot is somewhere off the green; brute = the closest any carry and line can stop
  r=json.loads(await J("""(()=>{let n=0,worse=[],off=0,short=0;const wins={};for(let h=0;h<18;h++){S.hole=h;S.pins={};const G=greenPoly(),c=green();for(let i=0;i<3;i++){const pin=move(c,i*131+h*20,2+i*2,0);if(!inside(pin,G))continue;const b=i*120+h*33;let e=0;while(inside(move(pin,b,e,0),G))e++;const d=[3,10,22][i],p=move(pin,b,e+d,0);if(lying(p)==='water')continue;const g=shortGame(p,pin);if(!g)continue;wins[g.first.id]=(wins[g.first.id]||0)+1;
   for(const s of [g.first,g.pitch]){if(!s)continue;n++;if(lying(s.land)!=='green')off++;if(!inside(move(p,bear(p,s.land),s.carry-1.45,0),G))short++;const q=SHORTS.find(q=>q[0]===s.id),D=dist(p,pin);let m=1e9;const c0=s.carry;for(let A=-14;A<=14;A+=1)for(let k=-5;k<=5;k+=.5){const cc=c0+k;if(!inside(move(p,bear(p,pin)+A,cc-1.5,0),G)||lying(move(p,bear(p,pin)+A,cc,0))!=='green')continue;const z=playShort(p,bear(p,pin)+A,cc,rollsFor(q));if(!z.dead)m=Math.min(m,dist(z.end,pin))}if(s.leave>m+1.5)worse.push([h+1,s.id,+s.leave.toFixed(1),+m.toFixed(1)])}}}return JSON.stringify({n,worse,off,short,wins})})()"""))
  ok('landing spots against brute force',len(r['worse'])<=r['n']*.12,r);ok('always lands on the green',r['off']==0 and r['short']==0)
  # flat ground: the roll is ratio x carry, whatever the speed of the green scales it by
  z=json.loads(await J("""(()=>{const e0=patch;const P=COURSE.holes[S.hole=0];const g=green();const keep=elev;return JSON.stringify(SHORTS.map(q=>[q[0],rollsFor(q)]))})()"""));ok('rule of 12: 12 less the ratio is the club, the 50 being 10',dict(z)['cPW']==2 and dict(z)['c50']==1 and dict(z)['c9']==3 and dict(z)['c8']==4)
  w=json.loads(await J("""(()=>{const o=[];for(const C of ['kiahuna','pgcc','makai']){loadCourse(C);for(let h=0;h<COURSE.holes.length;h++){S.hole=h;S.pins={};const G=greenPoly(),c=green(),A=axis();const s=sheet(c);if(!s)continue;const pin=move(move(c,A,s.hi!=null?0:0,0),A,s.depth/2-6,0);if(!inside(pin,G))continue;let e=0;while(inside(move(pin,A+180,e,0),G))e++;const p=move(pin,A+180,e+2,0),g=shortGame(p,pin);if(g)o.push([C+(h+1),+dist(p,pin).toFixed(0),+((elev(pin)-elev(p))*3.28).toFixed(1),g.first.id,g.chip&&g.chip.id])}}loadCourse('kiahuna');return JSON.stringify(o)})()"""))
  low=[x for x in w if x[4] in('cPW','c9','c8')];print('   lots of green:',len(w),'spots; lower clubs best of the chips',len(low),'e.g.',low[:5]);ok('lower clubs do win with lots of green',len(low)>=len(w)*.25)
  # the screen
  await J("S.hole=2;clearShot();S.pins={2:move(green(),axis(),3,2)};me=move(green(),axis()+200,28,0);zoom='green';shown='';view=null;render()");await pg.wait_for_timeout(200)
  ok('card',' chip' in await pg.inner_text('#sg') or ' pitch' in await pg.inner_text('#sg'),(await pg.inner_text('#sugg')).replace('\n',' | '));ok('bull and both lines drawn',await J("!!document.querySelector('#bull')&&!!document.querySelector('.fly')&&!!document.querySelector('.rol')"))
  over=await pg.evaluate("[...document.querySelectorAll('#sugg *,.nums *')].filter(e=>e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline').map(e=>e.id||e.textContent)");ok('nothing cut off',not over,over)
  a=await pg.inner_text('#sg');await pg.click('#shpitch' if 'chip' in a else '#shchip');ok('tap shows the other shot',await pg.inner_text('#sg')!=a,(await pg.inner_text('#sugg')).replace('\n',' | '));await pg.screenshot(path='out/s1.png')
  await pg.click('#plbox');await pg.wait_for_timeout(150);print('   ',(await pg.inner_text('#alts')).replace('\n',' | ')[:300]);await pg.screenshot(path='out/s2.png');await pg.click('#dPL [data-close]')
  await J("sel='54° 1/2';render()");ok('his own club turns it off',await J("!last.short"));await J("sel=null;S.tour=true;render()");ok('tournament mode hides it',await J("!last.short") and not await pg.is_visible('#shb'));await J("S.tour=false;render()")
  await J("S.rolls={};rollsUI();$('dMenu').showModal()");await pg.evaluate("[...document.querySelectorAll('#dMenu details')].forEach(d=>d.open=true)");await pg.evaluate("()=>{const i=document.querySelector('[data-roll=c54]');i.value='1.2';i.dispatchEvent(new Event('change',{bubbles:true}))}");ok('own roll saved',await J("S.rolls.c54")==1.2 and await J("rollsFor(SHORTS[2])")==1.2);await pg.locator('#rolls').scroll_into_view_if_needed();await pg.screenshot(path='out/s3.png');await J("S.rolls={};$('dMenu').close()")
  for cmd,n in (("S.hole=6;clearShot();S.pins={6:green()};me=move(green(),axis()+180,45,0);zoom='green';shown='';render()",'s4'),("zoom='hole';shown='';render()",'s5')):
    await J(cmd);await pg.wait_for_timeout(150);await pg.screenshot(path=f'out/{n}.png')
  ok('time to work out',await J("(()=>{const t=performance.now();for(let i=0;i<20;i++)shortGame(move(last.p,i*9,.5,0),last.g);return (performance.now()-t)/20})()")<40);ok('errors',not pg.errs,pg.errs);print('FAILED' if bad else 'errs []',bad)
run(main)
