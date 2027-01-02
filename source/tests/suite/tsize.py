"""tsize.py : the green never changes size as the pin moves, in the Pin screen or the green view; and + and - change the distance from where he stands now."""
import sys,os;sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from common import *
bad=[]
def ok(n,v,x=''):
  if not v:bad.append(n)
  print('ok ' if v else 'BAD',n,x)
async def main(b):
  pg=await page(b);J=lambda e:pg.evaluate("a=>__t(a)",e);N=lambda e:J("JSON.stringify(%s)"%e);await pg.evaluate("window.__old=false")
  for w,h in ((393,714),(430,695)):
    await pg.set_viewport_size({'width':w,'height':h})
    r=json.loads(await J("""(()=>{const out=[];let n=0;for(const C of ['kiahuna','pgcc']){if(COURSE.id!==C)loadCourse(C);for(let h=0;h<18;h++){S.hole=h;for(const [d,t] of [[30,0],[48,20],[53,-70],[58,60],[75,0],[140,10]])for(const m of ['pin','target']){clearShot();S.reads={};S.pins={};me=move(green(),axis()+180+t,d,0);if(lying(me)!=='grass')continue;zoom='green';mode=m;shown='';view=null;const K=[];const st=[()=>{S.reads={}},()=>{takeShot(dist(pos(),flag()),null,null,true)},()=>{takeShot(dist(move(green(),axis()+90,45,0),flag()),null,move(green(),axis()+90,45,0),true)}];
      for(const [x,y] of [[0,0],[.36,0],[-.36,0],[0,.36],[0,-.36]]){S.reads={};S.pins={[h]:onGreen(move(green(),axis(),y*sheet(green()).depth,x*sheet(green()).depth))};for(const f of st){f();mode=m;render();n++;K.push(view.k)}}
      const q=Math.max(...K)/Math.min(...K);if(q>1.02)out.push([C[0]+(h+1),d,m,+q.toFixed(2)])}}}return JSON.stringify({n,bad:out.length,ex:out.slice(0,10),worst:Math.max(1,...out.map(x=>x[3]))})})()"""));ok(f'one size of green {w}x{h}',r['bad']==0,r)
  await pg.set_viewport_size({'width':393,'height':714})
  # his case, Jan 1, 2027: 100 from the tee side, then 53 yards out on the other side. + must not touch the 100
  await J("loadCourse('kiahuna');S.hole=0;clearShot();S.reads={};S.pins={0:onGreen(move(green(),axis(),-1,-3))};zoom='green';shown='';view=null;me=move(flag(),axis()+180,100,0);render()");await J("takeShot(100,null,null,true)");await J("me=move(green(),axis()+85,53,0);render()");await pg.click('#pinb');v=int(await pg.input_value('#pd'));f0=await N("flag()")
  await pg.click('#pinp [data-y="1"]');ok('+ is a second distance from here, the 100 is untouched',json.loads(await N("readings().map(r=>r.d)"))==[100,v+1] and await pg.input_value('#pd')==str(v+1) and await J("pinLocked()"),(v,await N("readings().map(r=>r.d)"),await pg.inner_text('#ped')))
  for _ in range(3):await pg.click('#pinp [data-y="-1"]')
  ok('more presses change that one',json.loads(await N("readings().map(r=>r.d)"))==[100,v-2] and await pg.input_value('#pd')==str(v-2),await N("readings().map(r=>r.d)"))
  ok('and the pin follows both',await J("Math.max(...readings().map(r=>Math.abs(dist(r.o,flag())-r.d)))")<.6)
  await J("me=S.reads[0][0].at;render()");ok('back where he shot the 100: it is the one shown',await pg.input_value('#pd')=='100');await pg.click('#pinp [data-y="1"]');ok('and the one + changes',sorted(json.loads(await N("readings().map(r=>r.d)")))==sorted([101,v-2]),await N("readings().map(r=>r.d)"))
  ok('errors',not pg.errs,pg.errs);print('FAILED' if bad else 'errs []',bad)
run(main)
