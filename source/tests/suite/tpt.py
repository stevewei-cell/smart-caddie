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
    a=H[0]['path'][0]
    c,pg=await page(393,714,a);await pg.click('#play');await pg.wait_for_timeout(1500)

    await J(pg,"loadCourse('kiahuna');gps=null;S.stimp=10;S.hole=0;clearShot();render()")
    sh="shown='';view=null;S.full=false;render()"
    T="document.body.innerText.slice(0,700).replace(/\\n+/g,' | ')"
    P="shown='';view=null;S.full=false;render()"
    C="['dist','fb','pl','plw','aim','fing','why'].map(i=>$(i).textContent).join(' | ')+' || '+$('aimb').innerText.replace(/\\n+/g,' ')"
    async def go(n,js):
      await J(pg,js+";zoom='green';"+P);await pg.wait_for_timeout(100);print(n,await J(pg,C));await pg.screenshot(path='out/'+n+'.png')
    await J(pg,"loadCourse('pgcc')")
    pin="S.pins={[S.hole]:move(green(),axis(),%s,%s)};clearShot();me=move(green(),axis(),%s,%s)"
    await go('k1',"S.hole=7;S.pins={7:fromSheet(24,30,9,'L').p};clearShot();me=move(green(),axis(),-9,2)")
    await go('k2',"S.hole=7;"+pin%(-6,0,9,2))
    await go('k3',"S.hole=10;"+pin%(-2,2,6,0))
    await go('k4',"S.hole=15;"+pin%(5,-4,8,3))
    await J(pg,"mode='me'");await go('k5',"S.hole=2;"+pin%(3,-3,-8,-6));
    await J(pg,"mode='target'");await go('k6',"S.hole=17;"+pin%(-4,-3,-2,5))
    await J(pg,"S.hole=2;S.pins={};clearShot();me=move(green(),axis()+180,150,0);zoom='hole';shown='';view=null;render()");await pg.screenshot(path='out/k7.png')
    await pg.set_viewport_size({'width':375,'height':667});await pg.emulate_media(color_scheme='dark');await go('k8',"S.hole=0;S.pins={};clearShot();me=move(green(),axis()+180,150,0)")
    # is the flag always clear of the card, and the ball clear of the buttons, on every green, from every side?
    print('framing',await J(pg,'''(()=>{let n=0,bad=[],w=[0,0];const M=$('map').getBoundingClientRect();for(const c of ['pgcc','kiahuna']){loadCourse(c);for(let h=0;h<18;h++){S.hole=h;for(const [u,v] of [[0,0],[8,0],[-8,0],[0,6]]){const f=move(green(),axis(),u,v);if(!inside(f,greenPoly()))continue;S.pins={[h]:f};for(let a=0;a<360;a+=45)for(const d of [2,6,14]){me=move(f,a,d,0);if(!inside(me,greenPoly()))continue;mode=a%90?'me':'target';render();const X=p=>{const q=wrap(p,view.v);return[(q[0]-view.x0)/view.k,(q[1]-view.y0)/view.k]},F=X(f),B=X(me),C=$('sugg').getBoundingClientRect().bottom-M.top,bt=$('views').getBoundingClientRect().top-M.top;n++;if(last.putt)w[last.putt.long?1:0]++;if(F[1]-40<C||B[1]>bt-34||F[0]<12||F[0]>M.width-12||B[0]<6||B[0]>M.width-6)bad.push([c,h+1,a,d,F.map(Math.round),B.map(Math.round),Math.round(C),Math.round(bt)])}}}}return JSON.stringify({n,bad:bad.length,ex:bad.slice(0,4),putts:w})})()'''))
    print('errs',pg.errs);await b.close()
asyncio.run(main())
