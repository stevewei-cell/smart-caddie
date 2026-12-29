"""prof.py [scenario]: where the time goes. Self time by function for one perf scenario (tick, drag, putt, first, gtick, gdrag)."""
import sys,os;sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','tests'))
from common import *
SC={'tick':"zoom='hole';S.hole=7;clearShot();for(let i=0;i<40;i++){me=move(green(),axis()+180,140+i*.4,2);render()}",
'gtick':"zoom='green';S.hole=7;clearShot();for(let i=0;i<40;i++){me=move(green(),axis()+180,140+i*.4,2);render()}",
'drag':"zoom='hole';S.hole=7;clearShot();me=move(green(),axis()+180,140,2);render();for(let i=0;i<40;i++){drag='target';target=move(green(),0,i*.2,0);render()}drag=null",
'gdrag':"zoom='green';S.hole=7;clearShot();me=move(green(),axis()+180,140,2);render();for(let i=0;i<40;i++){drag='target';target=move(green(),0,i*.2,0);render()}drag=null",
'putt':"zoom='green';S.hole=7;S.pins={7:move(green(),axis(),3,0)};for(let i=0;i<40;i++){clearShot();me=move(green(),axis(),-7,i*.05);render()}",
'first':"for(const z of ['hole','green'])for(let i=0;i<18;i++){S.hole=i;zoom=z;clearShot();me=move(green(),axis()+180,140,2);shown='';view=null;render()}"}
async def main(b):
  pg=await page(b);s=await pg.context.new_cdp_session(pg)
  for name in sys.argv[1:] or SC:
    await pg.evaluate("a=>__t(a)","loadCourse('pgcc');S.pins={};"+SC[name].split(';for')[0]);await s.send('Profiler.enable');await s.send('Profiler.setSamplingInterval',{'interval':100});await s.send('Profiler.start')
    await pg.evaluate("a=>__t(a)",SC[name]);p=(await s.send('Profiler.stop'))['profile']
    dt=p['timeDeltas'];by={};ids={n['id']:n for n in p['nodes']}
    for i,d in zip(p['samples'],dt):
      f=ids[i]['callFrame'];k=f['functionName'] or f"(anon:{f['lineNumber']})";by[k]=by.get(k,0)+d
    tot=sum(by.values());print(f'== {name}: {tot/1000:.0f} ms total');print('  '+', '.join(f'{k} {v/tot*100:.0f}%' for k,v in sorted(by.items(),key=lambda x:-x[1])[:22]))
run(main)
