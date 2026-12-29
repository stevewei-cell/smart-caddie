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
    print('grid symmetry (front/back, left/right yds from centre), depth:')
    print(await J(pg,'''(()=>{const o=[];for(let h=0;h<18;h++){S.hole=h;const s=sheet(green()),q=spanOf(greenPoly(),green(),axis());o.push((h+1)+': '+q.map(x=>Math.round(Math.abs(x))).join('/')+' d'+Math.round(s.depth)+(inside(green(),greenPoly())?'':' OUT'))}S.hole=0;return o.join(' | ')})()'''))
    print('gps at hole 1, view each hole: start from');r=[]
    for h in range(18):
      r.append(f"{h+1}:{await J(pg,'here()?1:0')}/{await pg.inner_text('#dist')}/{'+'.join(await pg.locator('.dl').all_text_contents())}/{'+'.join(await pg.locator('.dc').all_text_contents())}")
      if h in(0,4,9,12,14): await pg.screenshot(path=f'w{h+1}.png')
      await pg.click('#next')
    print('  '.join(r));await pg.click('#gear');print(await pg.inner_text('#gpsline'));await pg.click('#dMenu [data-close]')
    # labels agree with the maths; club hidden over 225
    print('label check',await J(pg,'''(()=>{let bad=[],N=0;for(let h=0;h<18;h++){S.hole=h;for(const cl of [null,'7 iron','5 wood']){me=null;gps=null;target=null;mid=false;mode='target';sel=cl;zoom='hole';render();const r=last,G=greenPoly(),L=[...document.querySelectorAll('.dl')].map(e=>+e.textContent),c=[...document.querySelectorAll('.dc')].map(e=>e.textContent);const left=dist(r.mid,goal());N++;const on=inside(r.mid,G);if(!on){if(!L.includes(Math.round(left)))bad.push([h+1,cl,'left']);if((left<=225)!==(c.length===1))bad.push([h+1,cl,'club',left])}else if(c.length)bad.push([h+1,cl,'onclub']);if(!L.includes(Math.round(r.fin))&&H().par>3)bad.push([h+1,cl,'hit',L,r.fin]);const b=document.getElementById('map').getBoundingClientRect(),s=document.getElementById('sugg').getBoundingClientRect();for(const e of document.querySelectorAll('.dl,.dc')){const q=e.getBoundingClientRect();if(q.left<b.left-1||q.right>b.right+1||q.top<s.bottom-3||q.bottom>b.bottom-50)bad.push([h+1,cl,'place',Math.round(q.top-s.bottom)])}}}S.hole=0;sel=null;render();return JSON.stringify([N,bad.length,bad.slice(0,8)])})()'''))
    await J(pg,"S.pins={6:fromSheet(12,40,6,'L').p};1");await J(pg,"S.hole=6;S.pins={6:(()=>fromSheet(12,40,6,'L').p)()};zoom='green';shown='';view=null;gps=null;render()");await pg.wait_for_timeout(100);await pg.screenshot(path='out/w7.png')
    await J(pg,"S.hole=2;zoom='green';shown='';view=null;render()");await pg.screenshot(path='out/w3.png')
    await J(pg,"S.tees={kiahuna:2};S.hole=0;S.pins={};clearShot();{const T=path();me=dirPt(T[0],T[1],15)};zoom='hole';shown='';view=null;target=dirPt(me,H().path[1],224);render()");await pg.screenshot(path='out/w0.png');print('like GolfShot (344 / 224 / 133):',await J(pg,'dist(me,green()).toFixed(0)'),await pg.locator('.dl').all_text_contents(),await pg.inner_text('#fb'))
    await J(pg,"S.tour=true;render()");print('tournament',await pg.locator('.dl').all_text_contents(),await pg.locator('.dc').all_text_contents());print('errs',pg.errs);await b.close()
asyncio.run(main())
