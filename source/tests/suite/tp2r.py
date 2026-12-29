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
    P=lambda:pg.inner_text('#ped')
    async def spot(d,o,same=False,err=0):
        await J(pg,f"gps={{p:move(green(),axis()+180+{o},{d},0),acc:4}};lock=null;render()")
        await pg.click('#pinb');before=await P();v=await J(pg,"dist(pos(),window.__t0)")
        if same: v=float(await pg.input_value('#pd'))
        await pg.click('#pd');await pg.keyboard.press('Control+A');await pg.keyboard.type(str(round(v+err)))
        await pg.keyboard.press('Enter') if o<90 else await pg.click('#pdone')
        if o<90: a=await P();await pg.click('#pdone')
        else: await pg.click('#pinb');a=await P();await pg.click('#pdone')
        print('  before:',before,'\n  after :',a,'| miss',round(await J(pg,'dist(flag(),window.__t0)'),1),'readings',await J(pg,'(S.reads[S.hole]||[]).length'))
    async def fresh(): await J(pg,"S.pins={};S.reads={};lock=null;S.hole=6;zoom='green';mode='target';shown='';window.__t0=fromSheet(20,33,8,'R').p;render()")
    print('good side angle');await fresh();await spot(150,0);await spot(60,75)
    await pg.wait_for_timeout(6000);await pg.click('#pinb');print('  6 s later:',await P(),'| toast',repr(await pg.inner_text('#toast')));await pg.screenshot(path='out/p1.png');await pg.click('[data-y=\"1\"]');print('  nudged:',await P());await pg.click('#pdone')
    print('blur by Done');await fresh();await spot(150,0);await spot(45,95)
    print('in line');await fresh();await spot(150,0);await spot(100,0)
    print('conflict');await fresh();await spot(150,0);await spot(60,75,err=12)
    print('same number as shown');await fresh();await spot(150,0);await spot(60,75,same=True)
    print('open and Done without typing');await fresh();await pg.click('#pinb');await pg.click('#pd');await pg.click('#pdone');print('  readings',await J(pg,'(S.reads[S.hole]||[]).length'))
    print('errs',pg.errs);await b.close()
asyncio.run(main())
