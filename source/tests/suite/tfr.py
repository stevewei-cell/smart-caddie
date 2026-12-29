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

    hits=[];mode=['fail']
    async def w(rt):
      hits.append(1)
      if mode[0]=='fail': await rt.abort()
      else: await rt.fulfill(json=WX,headers={'Access-Control-Allow-Origin':'*'})
    await pg.route('**/api.open-meteo.com/**',w)
    await J(pg,"wx={...NOWX,alt:100};S.wx=null;weather()");await pg.wait_for_timeout(500);n0=len(hits);mode[0]='ok';await pg.wait_for_timeout(13000);n1=len(hits);await pg.wait_for_timeout(3000);print('weather: tries',n0,n1,len(hits),'now',await pg.inner_text('#wspd'))
    await J(pg,"document.getElementById('toStart').click()");n=len(hits);await pg.click('.course[data-id=pgcc]');await pg.click('#play');await pg.wait_for_timeout(800);print('course change asks at once:',len(hits)-n,await pg.inner_text('#wspd'))
    # his spot on 3
    await J(pg,"S.hole=2;clearShot();zoom='hole';me=move(green(),bear(green(),path()[1]),0,0);{const T=path(),b=bear(T[1],T[0]);me=move(T[1],b,278-dist(T[1],T[2]),0)}target=dirPt(me,T1=path()[1],60);shown='';view=null;render();0") if False else None
    await J(pg,"(()=>{S.hole=2;clearShot();zoom='hole';const T=path(),b=bear(T[1],T[0]);me=move(T[1],b,Math.max(0,278-dist(T[1],T[2])),0);target=move(me,bear(me,green())-12,171,0);shown='';view=null;render()})()")
    print('card:',repr(await pg.inner_text('#why')),await pg.inner_text('#lie'),'h',await J(pg,"$('sugg').offsetHeight"));await pg.screenshot(path='out/f1.png')
    # free flag
    await J(pg,"loadCourse('kiahuna');S.hole=0;S.pins={};S.reads={};clearShot();zoom='green';shown='';view=null;mode='target';render()");await pg.click('#pinb');await pg.wait_for_timeout(150);await pg.screenshot(path='out/f2.png');print('help:',await pg.inner_text('#ped'))
    async def drag(dx,dy):
      bx=await pg.locator('#pdot').bounding_box();x=bx['x']+bx['width']/2;y=bx['y']+bx['height']/2
      await pg.mouse.move(x,y);await pg.mouse.down();await pg.mouse.move(x+dx/2,y+dy/2,steps=4);await pg.wait_for_timeout(60);await pg.mouse.move(x+dx,y+dy,steps=4);await pg.wait_for_timeout(60);await pg.mouse.up();await pg.wait_for_timeout(100)
      return await J(pg,"[dist(pos(),flag()).toFixed(1),dist(green(),flag()).toFixed(1),inside(flag(),greenPoly()),$('ppos').textContent]")
    print('start',await J(pg,"[dist(pos(),flag()).toFixed(1),$('ppos').textContent]"));print('drag up',await drag(0,-30));print('drag down-right',await drag(25,45));print('drag way off',await drag(300,-300))
    d=await J(pg,"Math.round(dist(pos(),green()))");await pg.fill('#pd',str(d));await pg.press('#pd','Enter');await pg.wait_for_timeout(100);print('typed',d,'then drag:',await drag(20,-40));await pg.screenshot(path='out/f3.png');await pg.click('#pdone')
    # old practice pins vanish, today's stay
    L=open('testlink.txt').read().strip().split('#')[-1]
    await J(pg,"readSheet("+json.dumps('#'+L)+")");print('today:',await J(pg,"Object.keys(S.pins).length"),await J(pg,"!!sheetOn()"))
    await J(pg,"S.pins[0]=[1,1];S.sheet.at='2020-01-01';save()");
    await pg.reload();await pg.wait_for_timeout(700);print('next day: pins kept',await J(pg,"JSON.stringify(Object.keys(S.pins))"),'sheet',await J(pg,'S.sheet'))
    print('errs',pg.errs);await b.close()
asyncio.run(main())
