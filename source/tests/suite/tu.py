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
    c,pg=await page(393,714,a);await pg.click('.course[data-id=pgcc]')

    print(await pg.inner_text('#courses'));print((await pg.inner_text('#tees')).replace('\n',' '));await pg.click('#play');await pg.wait_for_timeout(900)
    for _ in range(17): await pg.click('#next')
    print(await pg.inner_text('#gpsline') if await pg.locator('#gpsline').count() else '', '| lie on tee:',repr(await pg.inner_text('#lie')))
    b0=await J(pg,"(()=>{const q=xy(move(green(),bear(green(),path()[0]),105,0));return 0})()")
    await J(pg,"me=move(green(),bear(green(),path()[0]),105,0);target=null;shown='';view=null;render()");print('at 105:',await pg.inner_text('#lie'),await pg.inner_text('#why'));
    await J(pg,"S.tour=true;render()");print('tournament:',repr(await J(pg,"document.getElementById('lie').textContent")),await J(pg,"JSON.stringify(last.c&&last.c.L||null)"));await J(pg,"S.tour=false;S.slope=false;render()");print('slope off:',repr(await pg.inner_text('#lie')),await J(pg,'last.roll-last.flat'));await J(pg,"S.slope=true;render()")
    await pg.set_viewport_size({'width':375,'height':553});await pg.wait_for_timeout(300);await pg.screenshot(path='out/m1.png');await pg.emulate_media(color_scheme='dark');await pg.set_viewport_size({'width':393,'height':690});await pg.wait_for_timeout(300);await pg.screenshot(path='out/m2.png')
    print('errs',pg.errs);await b.close()
asyncio.run(main())
