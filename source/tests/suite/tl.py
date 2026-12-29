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

    print('KIAHUNA driver roll by hole (flat 10):',await J(pg,'''(()=>{gps=null;const o=[];for(let h=0;h<18;h++){S.hole=h;clearShot();const r=solve();if(H().par>3)o.push((h+1)+':'+Math.round(r.flat)+'>'+Math.round(r.roll))}S.hole=0;return o.join(' ')})()'''))
    print('slope curve, flat 10:',await J(pg,'''(()=>{const E0=elev;const o=[];for(const g of[-10,-7,-5,-3,-1,0,1,3,5,7,10]){const t=Math.tan(g*DEG);elev=p=>dist(p,[21.9,-159.47])*0+(p[0]*111320)*t;const a=run([21.885,-159.462],0,150,10),b=run([21.885,-159.462],0,150,4);o.push(g+'deg:'+a.toFixed(1)+'/'+b.toFixed(1))}elev=E0;return o.join('  ')})()'''))
    await J(pg,"loadCourse('pgcc');S.tees={...S.tees,pgcc:1};S.hole=17;gps=null;clearShot();zoom='hole';shown='';view=null;setWx({...wx,speed:0,gust:0,temp:60,alt:158});render()")
    print('PGCC driver by hole:',await J(pg,'''(()=>{const o=[];for(let h=0;h<18;h++){S.hole=h;clearShot();const r=solve();if(H().par>3)o.push((h+1)+': '+r.club[0]+' '+Math.round(r.land)+'+'+Math.round(r.flat)+'>'+Math.round(r.roll))}return o.join(' | ')})()'''))
    P=json.load(open('courses/pgcc.json'))['holes']
    for h in(3,13,18):
      print('--- hole',h)
      for y in ((300,220,160,120,100,80,60) if h==18 else (300,240,200,160,130,100,70)):
        for s in((0,-10) if h==18 else (0,)):
          print(y,s,await J(pg,f'''(()=>{{S.hole={h-1};clearShot();zoom='hole';shown='';view=null;const T=path(),a=T[T.length-1];let left={y},k=T.length-1;while(k>1&&dist(T[k],T[k-1])<left){{left-=dist(T[k],T[k-1]);k--}}const b=bear(T[k],T[k-1]);me=move(T[k],b,left,{-s});const t=performance.now();render();const ms=performance.now()-t,r=last;return [$('lie').textContent,'plays '+$('pl').textContent,$('sg').textContent,'aim '+$('aim').textContent,$('why').textContent,'dE '+r.dE?.toFixed(1),'dL '+r.dL?.toFixed(1),'push '+r.push?.toFixed(1),'roll '+r.flat?.toFixed(1)+'>'+r.roll?.toFixed(1),ms.toFixed(0)+'ms'].join(' | ')}})()'''))
    for nm,h,y,s in(('l1',18,100,-10),('l2',13,0,0),('l3',3,200,0),('l4',18,112,-20)):
      await J(pg,f"S.hole={h-1};clearShot();zoom='hole';shown='';view=null;"+(f"me=move(green(),bear(green(),path()[path().length-2]),{y},{-s});" if y else "")+"render()");await pg.wait_for_timeout(80);await pg.screenshot(path='out/'+nm+'.png')
    await pg.click('#plbox');await pg.wait_for_timeout(300);await pg.screenshot(path='out/l5.png');print(await pg.inner_text('#dPL'))
    print('errs',pg.errs);await b.close()
asyncio.run(main())
