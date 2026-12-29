import asyncio,json,os,sys
from playwright.async_api import async_playwright
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
H=json.load(open('courses/kiahuna.json'))['holes']
WX={"current":{"temperature_2m":76,"wind_speed_10m":14,"wind_direction_10m":60,"wind_gusts_10m":20}}
async def page(b,w=393,h=714,file='dist/test.html',play=True):
  c=await b.new_context(viewport={'width':w,'height':h},device_scale_factor=2,geolocation={'latitude':H[0]['path'][0][0],'longitude':H[0]['path'][0][1],'accuracy':5},permissions=['geolocation'],has_touch=True,is_mobile=True)
  pg=await c.new_page();pg.errs=[];pg.on('pageerror',lambda e:pg.errs.append(str(e)))
  await pg.route('**/api.open-meteo.com/**',lambda r:r.fulfill(json=WX,headers={'Access-Control-Allow-Origin':'*'}))
  await pg.route('**/index.html',lambda r:r.fulfill(path=file,content_type='text/html'))
  await pg.goto('https://caddie.test/test/index.html');await pg.wait_for_timeout(300)
  if play:await pg.click('#play');await pg.wait_for_timeout(1500)
  return pg
def run(main):
  async def go():
    async with async_playwright() as p:
      b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--enable-precise-memory-info','--js-flags=--expose-gc']);await main(b);await b.close()
  asyncio.run(go())
