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

    for c in('pgcc','kiahuna'):
      await J(pg,f"loadCourse('{c}');S.hole=0;S.pins={{}};S.full=false;clearShot();render()")
      print(c,await J(pg,'''(()=>{const o=[];for(let h=0;h<18;h++){S.hole=h;const t=performance.now(),m=drops(),ms=performance.now()-t;o.push((h+1)+': '+m.map(d=>d.side.join('+')+' '+d.ft.toFixed(1)+'ft x'+d.q.length).join(', ')+(ms>40?' '+ms.toFixed(0)+'ms':''))}return o.join(' | ')})()'''))
      for h in range(1,19):
        await J(pg,f"S.hole={h-1};S.pins={{}};clearShot();zoom='green';shown='';view=null;me=move(green(),axis()+180,130,0);render()");await pg.wait_for_timeout(40);await pg.screenshot(path=f'/tmp/sp_{c}_{h}.png')
    print('errs',pg.errs);await b.close()
asyncio.run(main())
