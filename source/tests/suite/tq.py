import asyncio,json,math
from playwright.async_api import async_playwright
H=json.load(open('courses/kiahuna.json'))['holes']
WX={"current":{"temperature_2m":76,"wind_speed_10m":14,"wind_direction_10m":60,"wind_gusts_10m":20}}
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    async def page(w,h,geo,ls=None,path='test/index.html'):
      c=await b.new_context(viewport={'width':w,'height':h},device_scale_factor=2,geolocation={'latitude':geo[0],'longitude':geo[1],'accuracy':5},permissions=['geolocation'],has_touch=True,is_mobile=True)
      pg=await c.new_page();pg.errs=[];await pg.add_init_script("DeviceOrientationEvent.requestPermission=async()=>window.__perm||'granted'");pg.on('pageerror',lambda e:pg.errs.append(str(e)))
      await pg.route('**/api.open-meteo.com/**',lambda r:r.fulfill(json=WX,headers={'Access-Control-Allow-Origin':'*'}))
      await pg.route('**/index.html',lambda r:r.fulfill(path='dist/test.html',content_type='text/html'))
      if ls: await pg.add_init_script("if(!localStorage.windcaddie1)localStorage.windcaddie1="+json.dumps(json.dumps(ls)))
      await pg.goto('https://caddie.test/'+path);await pg.wait_for_timeout(300);return c,pg
    J=lambda pg,e:pg.evaluate("a=>__t(a)",e)
    a=H[2]['path'][0]
    c,pg=await page(393,714,a);await pg.click('#play');await pg.wait_for_timeout(1800)
    print('verify sheet on a square green',await J(pg,'''(()=>{const f=COURSE.feat.green,old=[...f];const h=S.hole;const g=green(),A=axis();const sq=[[-15,-18],[15,-18],[15,18],[-15,18]].map(q=>move(g,A,q[1],q[0]));COURSE.feat.green=[sq];gpKey='';const r=sheet(move(g,A,13,-10));COURSE.feat.green=old;gpKey='';return JSON.stringify([r.depth,r.on,r.off,r.left,r.right].map(x=>+x.toFixed(2)))})()'''))
    print('grid check: exact readings recover pin',await J(pg,'''(()=>{let w=0;for(let h=0;h<18;h++){S.hole=h;const g=green(),A=axis(),t=move(g,A,4,-3),o1=move(g,A+180,150,0),o2=move(g,A+110,60,0);const c=cross([{o:o1,d:dist(o1,t),s:1.2},{o:o2,d:dist(o2,t),s:1.2}]);w=Math.max(w,dist(c.p,t))}S.hole=0;return w.toFixed(2)})()'''))
    print(await J(pg,'''(()=>{let sd=7;const rnd=()=>{sd=(sd*16807)%2147483647;return sd/2147483647},nor=()=>Math.sqrt(-2*Math.log(rnd()))*Math.cos(6.2832*rnd()),out=[];
     for(const [name,P] of [['150 then 100, same line',[[180,150],[180,100]]],['150, then 60 at 30 deg off',[[180,150],[210,60]]],['150, then 60 at 60 deg off',[[180,150],[240,60]]],['150, then 40 from the side (90)',[[180,150],[270,40]]],['150, 60 at 60 left, 60 at 60 right',[[180,150],[240,60],[120,60]]]]){let N=0,used=0,bad=0,e=[],pm=[];
      for(let k=0;k<180;k++){S.hole=k%18;const g=green(),A=axis(),G=greenPoly();let t;do{t=move(g,rnd()*360,rnd()*16,0)}while(!inside(t,G));
       const R=P.map(([b,d])=>{const o=move(g,A+b,d,0);return{o:move(o,0,nor()*3,nor()*3),d:dist(o,t)+nor()*.5,s:3.8}});const c=cross(R);N++;if(c.fit>=2.2)bad++;else if(c.pm<=PM){used++;e.push(dist(c.p,t));pm.push(c.pm)}}
      e.sort((a,b)=>a-b);out.push(name+': used '+used+'/'+N+' disagree '+bad+(e.length?' typical miss '+e[e.length>>1].toFixed(1)+' 9 in 10 within '+e[Math.floor(e.length*.9)].toFixed(1)+' said '+(pm.reduce((a,x)=>a+x,0)/pm.length).toFixed(1):''))}S.hole=0;return out.join(' || ')})()'''))
    print('grid px per 5 yds vs true',await J(pg,"(()=>{S.hole=4;zoom='green';shown='';view=null;gps={p:path()[0],acc:4};render();const w=p=>{const a=wrap(p,view.v);return[(a[0]-view.x0)/view.k,(a[1]-view.y0)/view.k]};const s=sheet(green()),A=axis(),q=move(green(),A,s.lo+s.depth/2+5,5),z=w(q),g=document.getElementById('grid').getCTM(),c=5/YD/view.k,x=g.a*c-g.c*c+g.e,y=g.b*c-g.d*c+g.f;return [Math.abs(x-z[0]).toFixed(2),Math.abs(y-z[1]).toFixed(2)].join()})()"))
    await pg.screenshot(path='out/r5.png')
    # through the screen: two spots
    await J(pg,'go(2)');await J(pg,"gps={p:move(green(),axis()+180,150,0),acc:4};render()");t=await J(pg,"(()=>{const t=move(green(),axis(),4,-5);window.__t0=t;return JSON.stringify([inside(t,greenPoly()),dist(pos(),t)])})()");print('truth',t);d=json.loads(t)[1]
    await pg.click('#pinb');await pg.fill('#pd',f'{d:.0f}');await pg.press('#pd','Enter');print('1:',await pg.inner_text('#ped'),'miss',await J(pg,'dist(flag(),window.__t0)'))
    await pg.click('#pdone');await J(pg,"gps={p:move(green(),axis()+250,55,0),acc:4};render()");await pg.click('#pinb');print('moved:',await pg.inner_text('#ped'));await pg.screenshot(path='out/r1.png');d=await J(pg,"dist(pos(),window.__t0)");await pg.fill('#pd',f'{d:.0f}');await pg.press('#pd','Enter');await pg.wait_for_timeout(100);print('2:',await pg.inner_text('#toast'),'|',await pg.inner_text('#ped'),'miss',await J(pg,'dist(flag(),window.__t0)'),'dist',await J(pg,'dist(pos(),flag())'),'typed',round(d));await pg.screenshot(path='out/r2.png')
    await pg.wait_for_timeout(4800);await pg.click('#pdone');await pg.screenshot(path='out/r3.png');print('sheet',await pg.inner_text('#psh'))
    await pg.click('#pinb');await pg.click('#pclr');print('cleared',await J(pg,'JSON.stringify([S.pins,S.reads])'))
    for h in range(18):
      await J(pg,f"S.hole={h};clearShot();S.pins={{}};gps={{p:path()[0],acc:4}};zoom='green';shown='';view=null;render()")
      x=await J(pg,"(()=>{const b=document.getElementById('map').getBoundingClientRect(),q=greenPoly().map(p=>{const w=wrap(p,view.v);return[(w[0]-view.x0)/view.k,(w[1]-view.y0)/view.k]});const t=document.getElementById('sugg').offsetHeight+8,u=document.getElementById('psh').offsetTop;return JSON.stringify([Math.min(...q.map(a=>a[0]))<0||Math.max(...q.map(a=>a[0]))>b.width||Math.min(...q.map(a=>a[1]))<t-1||Math.max(...q.map(a=>a[1]))>u+1,sheet(green()).depth.toFixed(0)])})()")
      print(h+1,x,end='; ')
    print();print('errs',pg.errs);await b.close()
asyncio.run(main())
