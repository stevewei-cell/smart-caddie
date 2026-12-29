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
    await go('k1',"S.hole=7;S.pins={7:fromSheet(24,30,9,'L').p};clearShot();me=move(green(),axis(),-9,2)")
    await go('k2',"S.hole=15;S.pins={15:move(green(),axis(),5,-4)};clearShot();me=move(green(),axis(),-2,6)")
    await go('k3',"S.hole=2;S.pins={2:move(green(),axis(),3,-3)};clearShot();me=move(green(),axis(),-1,-1)")
    await go('k4',"S.hole=15;S.pins={};clearShot();me=move(green(),axis()+180,130,0)")
    await J(pg,"S.hole=7;S.pins={7:fromSheet(24,30,9,'L').p};clearShot();me=move(green(),axis(),-9,2);S.full=true;shown='';view=null;render()");await pg.screenshot(path='out/k5.png');await J(pg,"S.full=false")
    await pg.click('#pl');await pg.wait_for_timeout(200);await pg.screenshot(path='out/k6.png');await pg.click('#gsgo');await pg.wait_for_timeout(300);await pg.screenshot(path='out/k7.png')
    async def ent(i,v):
      await pg.fill('#'+i,v);await J(pg,"$('%s').dispatchEvent(new Event('change'))"%i);return await J(pg,"[stimp(),$('stp').value,$('stpp').value,$('gsn').textContent].join(' ')")
    print(await ent('stpp','14.5'));print(await ent('stp','40'));print(await ent('stp','10'))
    await pg.click('.course[data-id=kiahuna]');await pg.wait_for_timeout(100);print(await J(pg,"$('stp').value+$('gsn').textContent"));print(await ent('stpp','10'));await pg.click('.course[data-id=pgcc]');print(await J(pg,"$('gsn').textContent"))
    await pg.evaluate("document.querySelector('#play').click()");await pg.click('#gear');await pg.click('#dMenu summary >> nth=1');await J(pg,"$('toe').scrollIntoView({block:'center'})");await pg.wait_for_timeout(200);await pg.screenshot(path='out/k8.png')
    print('errs',pg.errs);await b.close()
asyncio.run(main())
