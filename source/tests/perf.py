"""perf.py : timings with the CPU slowed 6x (roughly an older phone), plus memory."""
from common import *
async def main(b):
  pg=await page(b,play=False);s=await pg.context.new_cdp_session(pg);await s.send('Emulation.setCPUThrottlingRate',{'rate':6})
  await pg.reload();await pg.wait_for_timeout(1500)
  print('page load to ready ms',await pg.evaluate("Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd-performance.getEntriesByType('navigation')[0].responseEnd)"))
  await pg.click('#play');await pg.wait_for_timeout(1500)
  print(await pg.evaluate("a=>__t(a)",r'''(()=>{const q=(n,f)=>{const a=[];for(let i=0;i<n;i++){const t=performance.now();f(i);document.body.offsetHeight;a.push(performance.now()-t)}a.sort((x,y)=>x-y);return 'median '+a[n>>1].toFixed(1)+' max '+a[n-1].toFixed(1)},o=[];
  for(const c of COURSES){o.push(c.id+' loadCourse: '+q(5,()=>loadCourse(c.id)));loadCourse(c.id);S.pins={};
   const at=(z,d)=>{zoom=z;clearShot();me=move(green(),axis()+180,d,2)};
   for(const z of ['hole','green']){o.push(z+' first look at a hole: '+q(18,i=>{S.hole=i;at(z,140);shown='';view=null;render()}));S.hole=7;at(z,140);render();o.push(z+' same shot again (GPS tick): '+q(30,i=>{me=move(green(),axis()+180,140+i*.4,2);render()}));o.push(z+' drag target: '+q(30,i=>{drag='target';target=move(green(),0,i*.2,0);render()}));drag=null}
   S.hole=7;S.pins={7:move(green(),axis(),3,0)};o.push('putt: '+q(30,i=>{clearShot();me=move(green(),axis(),-7,i*.05);render()}))}
  o.push('map nodes '+document.querySelectorAll('#map *').length);return o.join('\n')})()'''))
  await pg.evaluate("window.gc&&gc()");print('heap MB',await pg.evaluate("(performance.memory.usedJSHeapSize/1e6).toFixed(1)"));print('errs',pg.errs)
# The published page: how much comes down the wire, and how long from the page arriving to a drawn hole (6x slower CPU).
async def live(b):
  import os,gzip
  raw=open('dist/index.html','rb').read();cs=sorted(os.listdir('dist/courses'))
  print('published page KB',round(len(raw)/1e3),'gzipped',round(len(gzip.compress(raw))/1e3),'| course files KB',{c[:-5]:round(os.path.getsize('dist/courses/'+c)/1e3) for c in cs})
  # the web font request is cut off at once here, so the numbers are the app's own (on the course it can hold the page up)
  for name,file in [('published page','dist/index.html'),('every course in the page','dist/test.html')]:
   for label,ls in [('start page',None),('resume into a hole',{'course':'pgcc','round':'NOW','hole':4})]:
    pg=await page(b,play=False,file=file);await pg.route('**/courses/*.json*',lambda r:r.fulfill(path='dist/courses/'+r.request.url.split('/')[-1].split('?')[0],content_type='application/json'));await pg.route('**/fonts.googleapis.com/**',lambda r:r.abort())
    if ls:await pg.evaluate("s=>localStorage.windcaddie1test=s.replace('\"NOW\"',Date.now())",json.dumps(ls))
    s=await pg.context.new_cdp_session(pg);await s.send('Emulation.setCPUThrottlingRate',{'rate':6});t=[]
    for i in range(3):
      await pg.reload();await pg.wait_for_function("!document.getElementById('start').hidden||!document.getElementById('app').hidden&&document.querySelectorAll('#map path').length>5");await pg.wait_for_timeout(700)
      t.append(await pg.evaluate("Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd-performance.getEntriesByType('navigation')[0].responseEnd)"))
    await pg.evaluate("window.gc&&gc()");await pg.wait_for_timeout(400)
    print(name+',',label,': page ready ms',sorted(t)[1],'| heap MB',await pg.evaluate("window.gc&&gc(),(performance.memory.usedJSHeapSize/1e6).toFixed(1)"),'errs',pg.errs);await pg.context.close()
async def both(b):
  await main(b);await live(b)
run(both)
