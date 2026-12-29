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

    await J(pg,"loadCourse('pgcc');gps=null;S.hole=0;clearShot();render()")
    # independent forward roll with small steps from the ball, using only the answer (aim + pace)
    print(await J(pg,'''(()=>{const Y=.9144,g=9.81;let n=0,bad=[],none=0,worst=0,ms=0;for(const st of [9,10.5])for(let h=0;h<18;h++){S.speeds={pgcc:{by:'s',v:st}};S.hole=h;const f=green();for(let a=0;a<360;a+=45)for(const d of [3,7,11]){const p=move(f,a,d,0);if(!inside(p,greenPoly()))continue;const t=performance.now(),q=putt(p,f);ms=Math.max(ms,performance.now()-t);if(q.none){none++;continue}n++;
      const mu=1.8288**2/(2*g*st*.3048),b=bear(p,f)*DEG,D=d*Y,al=b+Math.atan2(q.off*.0254,D);let v=Math.sqrt(2*mu*g*(q.plays*.3048+.4572)),vx=v*Math.sin(al),vy=v*Math.cos(al),x=0,y=0,best=1e9,bv=0;const at=(x,y)=>elev(ll([xy(p)[0]+x/Y/YD,xy(p)[1]+y/Y/YD])),hx=D*Math.sin(b),hy=D*Math.cos(b);
      for(let k=0;k<4000;k++){const s=Math.hypot(vx,vy);if(s<.02)break;const e=.9144,gx=(at(x+e,y)-at(x-e,y))/(2*e),gy=(at(x,y+e)-at(x,y-e))/(2*e);vx-=(mu*g*vx/s+5/7*g*gx)*.005;vy-=(mu*g*vy/s+5/7*g*gy)*.005;x+=vx*.005;y+=vy*.005;const m=Math.hypot(x-hx,y-hy);if(m<best){best=m;bv=s}}
      worst=Math.max(worst,best);if(best>.08)bad.push([h+1,a,d,(best/.0254).toFixed(1)+'in',q.plays.toFixed(0),q.off.toFixed(0)])}}S.stimp=10;return JSON.stringify({n,none,worstInches:(worst/.0254).toFixed(1),ms:ms.toFixed(0),bad:bad.length,ex:bad.slice(0,8)})})()'''))
    await b.close()
asyncio.run(main())
