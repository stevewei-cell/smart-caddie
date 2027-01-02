"""tgap.py : a bunker in the middle of a green (Hualalai 12), and tees that stand off to the side of the hole's line (Hualalai 18)."""
import sys,os;sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from common import *
bad=[]
def ok(n,v,x=''):
  if not v:bad.append(n)
  print('ok ' if v else 'BAD',n,x)
async def main(b):
  pg=await page(b);J=lambda e:pg.evaluate("a=>__t(a)",e);N=lambda e:J("JSON.stringify(%s)"%e);await pg.evaluate("window.__old=false")
  await J("loadCourse('hualalai');S.hole=11;clearShot();S.pins={};S.reads={};S.numbers={};S.hold={};zoom='hole';mode='target';shown='';view=null;render()")
  ok('one gap',await J("greenPoly().gaps.length")==1);S="greenPoly().gaps[0]"
  ok('the flag starts on grass, at the middle yardage',await J(f"inside(flag(),greenPoly())&&!inside(flag(),{S})"),await N("[dist(pos(),flag()),frontBack(pos(),green()),sheet(flag())]"))
  await pg.screenshot(path='out/g1.png');await J("zoom='green';shown='';view=null;render()");await pg.wait_for_timeout(150);await pg.screenshot(path='out/g2.png')
  m=f"middleOf({S})";q=json.loads(await N(f"onGreen({m})"));ok('a flag put in the sand goes to the nearest grass',await J(f"inside({json.dumps(q)},greenPoly())") and await J(f"dist({json.dumps(q)},{m})")<9,await J(f"dist({json.dumps(q)},{m})"))
  r=json.loads(await J(f"""(()=>{{const A=axis(),M={m},o=pos(),out=[];for(const y of [-9,-6,6,9]){{const t=move(M,A,y,0);out.push([y,inside(t,greenPoly()),Math.round(dist(o,t)),safeWindow(o,t)])}}out.push(['sand',Math.min(...{S}.map(p=>dist(o,p))),Math.max(...{S}.map(p=>dist(o,p)))]);return JSON.stringify(out)}})()"""));lo,hi=r[-1][1:]
  for y,i,d,w in r[:-1]:
    ok(f'target {y} yds from the sand: it is '+('long' if y<0 else 'short'),(w['max']<=lo+1.5 and w['cover']<d) if y<0 else (w['cover']>=hi-1.5 and w['max']>d),(d,{k:round(w[k]) for k in('front','cover','max','back')},(round(lo),round(hi))))
  # putt across the sand, and one that misses it
  await J(f"putPin(onGreen(move({m},axis(),8,0)));me=move({m},axis()+180,8,0);zoom='green';shown='';render()");await pg.click('#puttb');await pg.wait_for_timeout(300);await pg.evaluate("document.querySelector('#pread').click()");await pg.wait_for_timeout(300);ok('says the bunker is in the way','bunker is in the way' in await pg.inner_text('#lie'),await pg.inner_text('#lie'));await pg.screenshot(path='out/g3.png');await pg.click('#pvback');await pg.click('#pclose')
  await J(f"me=move(flag(),axis(),6,0);render()");await pg.click('#puttb');await pg.wait_for_timeout(300);await pg.evaluate("document.querySelector('#pread').click()");await pg.wait_for_timeout(300);ok('not when it is clear','bunker' not in await pg.inner_text('#lie'),await pg.inner_text('#lie'));await pg.click('#pvback');await pg.click('#pclose')
  # everything else drawn without trouble, from all over
  n=await J(f"(()=>{{let n=0;for(let a=0;a<360;a+=20)for(const d of [6,12,25,45,120]){{me=move({m},a,d,0);for(const z2 of ['hole','green']){{zoom=z2;shown='';view=null;render();n++}}}}return n}})()");ok('every spot draws',n==180,n)
  for i,t in enumerate(['Mahope','Championship','Regular','Mua']):
    await J(f"S.hole=17;clearShot();S.pins={{}};S.tees.hualalai={i};zoom='hole';mode='target';shown='';view=null;render()");r=json.loads(await N("[path().reduce((t,p,i,a)=>i?t+dist(a[i-1],p):0,0),tee().yards[17],COURSE.feat.water.some(w=>inside(pos(),w))]"));ok(f'18 from {t}',abs(r[0]-r[1])<6 and not r[2],r)
    if t=='Regular':await pg.wait_for_timeout(150);await pg.screenshot(path='out/g4.png')
  ok('errors',not pg.errs,pg.errs);print('FAILED' if bad else 'errs []',bad)
run(main)
