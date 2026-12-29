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

    await J(pg,"loadCourse('pgcc');S.tees={...S.tees,pgcc:1};gps=null;S.hole=17;clearShot();render()")
    print('symmetry',await J(pg,'''(()=>{const o=[];for(let h=0;h<18;h++){S.hole=h;const s=sheet(green()),q=spanOf(greenPoly(),green(),axis());o.push((h+1)+': d'+Math.round(s.depth)+' w'+Math.round(q[3]-q[2])+(inside(green(),greenPoly())?'':' OUT'))}return o.join(' | ')})()'''))
    print('lie at 120 out, 10 left; ms',await J(pg,'''(()=>{const o=[];for(let h=0;h<18;h++){S.hole=h;clearShot();zoom=opening();shown='';view=null;const T=path();me=H().par===3?null:move(green(),bear(green(),T[T.length-2]),120,0);const t=performance.now();render();const ms=performance.now()-t;o.push((h+1)+' '+$('lie').textContent.replace('Lie: ','')+' ['+document.querySelectorAll('.sa').length+' arrows '+ms.toFixed(0)+'ms]')}return o.join('\\n')})()'''))
    for h,z,n in((18,'hole','a1'),(3,'hole','a2'),(13,'hole','a3'),(18,'green','a4'),(5,'green','a5'),(12,'green','a6'),(6,'green','a7')):
      await J(pg,f"S.hole={h-1};clearShot();zoom='{z}';shown='';view=null;"+("me=move(green(),bear(green(),path()[path().length-2]),110,0);" if z=='green' else '')+"render()");await pg.wait_for_timeout(80);await pg.screenshot(path='out/'+n+'.png')
    await J(pg,"S.tour=true;render()");print('tournament arrows',await pg.locator('.sa').count());await J(pg,"S.tour=false;S.arrows=false;render()");print('off',await pg.locator('.sa').count());await J(pg,"S.arrows=true;render()")
    # slope check vs survey samples on 18
    print('fall at 100:',await J(pg,"(()=>{S.hole=17;const p=move(green(),bear(green(),path()[0]),100,10);return JSON.stringify([fall(p),bear(green(),path()[0])])})()"))
    await pg.emulate_media(color_scheme='dark');await J(pg,"S.hole=17;clearShot();zoom='hole';shown='';view=null;render()");await pg.screenshot(path='out/a8.png')
    print('errs',pg.errs);await b.close()
asyncio.run(main())
