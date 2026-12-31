import asyncio,json,sys
from playwright.async_api import async_playwright
C=json.load(open('courses/kiahuna.json'));H=C['holes']
WX={"current":{"temperature_2m":78.3,"wind_speed_10m":14.2,"wind_direction_10m":65,"wind_gusts_10m":23.5}}
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    async def page(w,h,wx=True,geo=(37,-122),ls=None):
      c=await b.new_context(viewport={'width':w,'height':h},device_scale_factor=2,geolocation={'latitude':geo[0],'longitude':geo[1]},permissions=['geolocation'],has_touch=True,is_mobile=True)
      pg=await c.new_page();pg.errs=[];pg.on('pageerror',lambda e:pg.errs.append(str(e)));pg.nwx=0
      async def rw(r):
        pg.nwx+=1
        await (r.fulfill(json=WX,headers={'Access-Control-Allow-Origin':'*'}) if wx else r.abort())
      await pg.route('**/api.open-meteo.com/**',rw)
      await pg.route('**/index.html',lambda r:r.fulfill(path='dist/index.html',content_type='text/html'))
      await pg.route('**/courses/*.json*',lambda r:r.fulfill(path='dist/courses/'+r.request.url.split('/')[-1].split('?')[0],content_type='application/json'))  # the published page fetches each course file
      if ls: await pg.add_init_script("if(!localStorage.windcaddie1)localStorage.windcaddie1="+json.dumps(json.dumps(ls)))
      await pg.goto('https://caddie.test/index.html');await pg.wait_for_timeout(400);return c,pg
    st="(()=>['hn','hp','dist','fb','pl','plw','sl','sg','aim','fing','why','toast'].map(i=>{const e=document.getElementById(i);return e.hidden?'':e.innerText}).join(' | ').replace(/\\s+/g,' ')+' | dots '+document.getElementById('wdot').className+'/'+document.getElementById('gdot').className)()"
    # old saved data from the previous version, with edits, must survive
    old=dict(hole=4,shots='2026-12-27c',gap50=True,gapYds=True,bag=[['Driver',228],['3 wood',220],['5 wood',205],['7 wood',195],['5 iron',183],['6 iron',168],['7 iron',155],['8 iron',138],['9 iron',128],['PW',115]],wedges=[['50°',45,68,79,90],['54°',41,58,68,78],['58°',31,48,55,62]],fix={'3':[21.8932,-159.4633]},wx=dict(speed=10,src='placeholder',at=0))
    c,pg=await page(390,844,ls=old)
    await pg.screenshot(path='out/v_start.png');print('START',await pg.inner_text('#courses'),'|',(await pg.inner_text('#tees')).replace('\n',' '))
    await pg.click('#addc');await pg.screenshot(path='out/v_add.png',full_page=True);await pg.click('#addc')
    await pg.click('#play');await pg.wait_for_timeout(700);print(await pg.evaluate(st))
    print('migrated',await pg.evaluate("(()=>{const s=JSON.parse(localStorage.windcaddie1);return [s.bag[0],s.wedges[1],s.fixes,s.tees,s.fix].map(x=>JSON.stringify(x)).join(' ')})()"))
    over="(()=>{const W=innerWidth,H=innerHeight,o=[];if(document.documentElement.scrollWidth>W||document.documentElement.scrollHeight>H)o.push('page scrolls '+document.documentElement.scrollHeight);for(const e of document.querySelectorAll('#app button,#app small,#app span,#app b')){if(!e.offsetParent||e.className==='h')continue;const r=e.getBoundingClientRect();if(r.right>W+1||r.bottom>H+1||e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline')o.push((e.id||e.innerText)+' '+Math.round(r.right)+','+Math.round(r.bottom)+' sw'+e.scrollWidth+'/'+e.clientWidth)}const s=document.getElementById('sugg').getBoundingClientRect(),a=document.getElementById('aim').getBoundingClientRect(),f=document.getElementById('fing').getBoundingClientRect();if(Math.max(a.right,f.right)>s.right-4)o.push('aim spills');const T=document.getElementById('tdot').getBoundingClientRect(),M=document.getElementById('mdot').getBoundingClientRect(),m=document.getElementById('map').getBoundingClientRect();if(T.top<s.bottom-2)o.push('target under box');if(M.bottom>m.bottom-50)o.push('me low');return o.join('; ')})()"
    for h in range(1,19):
      print(await pg.evaluate(st),'  !!',await pg.evaluate(over));await pg.screenshot(path=f'v{h}.png')
      await pg.click('#next');await pg.wait_for_timeout(40)
    print('errs',pg.errs,'wx calls',pg.nwx)
    # interactions
    cd=await c.new_cdp_session(pg)
    async def touch(ty,pts): await cd.send('Input.dispatchTouchEvent',{'type':ty,'touchPoints':[{'x':x,'y':y,'id':i} for i,(x,y) in enumerate(pts)]})
    async def drag(a,b,k=8):
      await touch('touchStart',[a])
      for i in range(1,k+1): await touch('touchMove',[(a[0]+(b[0]-a[0])*i/k,a[1]+(b[1]-a[1])*i/k)]);await pg.wait_for_timeout(20)
      await touch('touchEnd',[]);await pg.wait_for_timeout(120)
    ctr=lambda i:pg.evaluate("i=>{const r=document.getElementById(i).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}",i)
    async def show(l): print(l,'|',await pg.evaluate(st))
    async def hole(h): await pg.evaluate("h=>{while(parseInt(document.getElementById('hn').textContent.slice(5))!==h)document.getElementById('next').click()}",h);await pg.wait_for_timeout(80)
    await hole(18);a=await ctr('tdot');await drag(a,(a[0]-20,a[1]-90));q=await ctr('tdot');print('target moved',round(q[0]-a[0]),round(q[1]-a[1]),'wanted -20 -90');await show('18 dragged')
    await pg.select_option('#club','7 iron');await show('pick 7i');await pg.screenshot(path='out/i1.png')
    a=await ctr('tdot');await drag(a,(a[0]+10,a[1]+10));await show('drag clears pick')
    await pg.click('#reset');await pg.click('#mM');a=await ctr('mdot');await drag(a,(150,430));q=await ctr('mdot');print('me at',[round(v) for v in q],'wanted 150,430');await show('me');await pg.screenshot(path='out/i2.png')
    await touch('touchStart',[(120,500),(200,500)])
    for i in range(1,9): await touch('touchMove',[(120-i*5,500),(200+i*5,500)]);await pg.wait_for_timeout(16)
    await touch('touchEnd',[]);await pg.wait_for_timeout(100);q=await ctr('mdot');await show('pinched, me unchanged? at '+str([round(v) for v in q]))
    await pg.click('#views [data-v=green]');await pg.click('#mT');await pg.wait_for_timeout(80);await show('green view');await pg.screenshot(path='out/i3.png')
    await pg.mouse.click(120,430);await show('tap in green view')
    await pg.click('#plbox');await pg.wait_for_timeout(150);await pg.screenshot(path='out/i4.png');print('SHEET',(await pg.inner_text('#dPL')).replace('\n',' ')[:620])
    await pg.click('#dPL [data-close]');await pg.click('#gear');await pg.wait_for_timeout(100);await pg.screenshot(path='out/i5.png');await pg.click('#dMenu summary >> nth=1');await pg.click('#cy0');[await pg.click(f'#padg [data-k="{k}"]') for k in '231'];await pg.click('#padd');await pg.click('#dMenu summary >> nth=3');await pg.click('#tm');await pg.click('#dMenu [data-close]');await pg.wait_for_timeout(80);await show('tournament');await pg.screenshot(path='out/i6.png')
    await pg.click('#gear');await pg.click('#tm');await pg.click('#dMenu [data-close]')
    await pg.click('#info');await pg.click('#tees2 .tee >> nth=2');await pg.wait_for_timeout(100);await show('white tee')
    await pg.reload();await pg.wait_for_timeout(500);await show('after reload, still in round')
    print('errs',pg.errs)
    await pg.click('#gear');await pg.click('#toStart');await pg.wait_for_timeout(80);print('lobby resume:',await pg.inner_text('#resume'));await c.close()
    # GPS on the course + battery behaviour, with a fake clock and counted GPS use
    c,pg=await page(390,844,geo=H[4]['path'][0]);await pg.evaluate("(()=>{window.__s=0;window.__on=0;const g=navigator.geolocation,w=g.watchPosition.bind(g),k=g.clearWatch.bind(g);g.watchPosition=(...a)=>{__s++;__on++;return w(...a)};g.clearWatch=i=>{__on--;return k(i)}})()")
    await pg.click('#play');await pg.wait_for_timeout(2500);await show('GPS at hole 5 tee, on hole 1');await pg.screenshot(path='out/i7.png');await pg.click('#toast');await pg.wait_for_timeout(100);await show('switched')
    log=[]
    for i in range(24): await pg.wait_for_timeout(1000);log.append(await pg.evaluate("__on"))
    print('gps on each second:',''.join(map(str,log)),'starts',await pg.evaluate("__s"))
    await c.set_geolocation({'latitude':H[4]['path'][1][0],'longitude':H[4]['path'][1][1]});await pg.click('#usegps');await pg.wait_for_timeout(9000);await show('walked')
    await pg.evaluate("(()=>{Object.defineProperty(document,'hidden',{get:()=>true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))})()");s0=await pg.evaluate("__s");await pg.wait_for_timeout(18000);print('locked: gps on',await pg.evaluate("__on"),'new starts',await pg.evaluate("__s")-s0)
    # stale weather
    print('errs',pg.errs);await c.close()
    c,pg=await page(390,844,wx=False,ls=dict(course='kiahuna',shots='2026-12-27c',gap50=True,gapYds=True,hole=2,round=9e15,wx=dict(speed=12,**{'from':67},temp=78,alt=100,src='live',at=0,course='kiahuna')))
    await pg.evaluate("(()=>{const s=JSON.parse(localStorage.windcaddie1);s.wx.at=Date.now()-25*6e4;s.wx.src='live';s.wx.speed=12;localStorage.windcaddie1=JSON.stringify(s)})()") ;await pg.reload();await pg.wait_for_timeout(600);await show('no signal, 25 min old')
    await c.close();c,pg=await page(390,844,wx=False);await pg.click('#play');await pg.wait_for_timeout(500);await show('no wind ever');await pg.screenshot(path='out/i8.png');print('errs',pg.errs);await c.close()
    c,pg=await page(390,844);await pg.emulate_media(color_scheme='dark');await pg.click('#play');await pg.wait_for_timeout(500);await pg.screenshot(path='out/dk.png');await c.close()
    # small phone
    c,pg=await page(375,667);await pg.click('#play');await pg.wait_for_timeout(500)
    for h in range(1,19):
      x=await pg.evaluate(over)
      if x: print('SE hole',h,x)
      if h in(3,15): await pg.screenshot(path=f'se{h}.png')
      await pg.click('#next')
    print('errs',pg.errs);await c.close()
    await b.close()
asyncio.run(main())
