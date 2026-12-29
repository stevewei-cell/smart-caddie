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
    a,z=H[2]['path'][0],H[2]['path'][-1]
    c,pg=await page(393,714,a);await pg.click('#play');await pg.wait_for_timeout(1800)
    views=[]
    for i in range(18): views.append((H[i]['par'],await J(pg,'zoom')));await pg.click('#next')
    print('par3 green, others hole:',all((v=='green')==(q==3) for q,v in views),'| pin button only in green')
    await pg.click('#next');await pg.click('#next');await pg.wait_for_timeout(200)
    print('hole',await J(pg,'S.hole+1'),'gps dist to middle',await J(pg,'dist(pos(),green())'),await pg.inner_text('#fb'));await pg.screenshot(path='out/q1.png')
    await pg.click('#pinb');await pg.wait_for_timeout(150);await pg.screenshot(path='out/q2.png');print('panel',(await pg.inner_text('#pinp')).replace('\n',' '))
    F=await J(pg,'frontBack(pos(),green())');D=round((F[0]+F[1])/2)-5
    await pg.fill('#pd',str(D));await pg.press('#pd','Enter');await pg.wait_for_timeout(100);print('typed',D,'->',await J(pg,'dist(pos(),flag())'),await pg.inner_text('#dist'))
    for t in ('Left','Right'):
      await pg.click(f'.eq >> text={t}');print(t,await pg.inner_text('#ped'),'| inside',await J(pg,'inside(flag(),greenPoly())'))
    for _ in range(3): await pg.click('[data-f=".5"]')
    print('fingers',await pg.inner_text('#pf'),await pg.inner_text('#ped'),'yd in from side',await J(pg,'dist(pos(),flag())*Math.tan(turn(bear(pos(),flag()),sides(pos())[1])*DEG)'))
    bx=await pg.locator('#pdot').bounding_box();cd=await c.new_cdp_session(pg)
    async def drag(x,y,dx,dy,k=8,cd=cd):
      T=lambda t,pts:cd.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':pts})
      await T('touchStart',[{'x':x,'y':y}])
      for i in range(1,k+1): await T('touchMove',[{'x':x+dx*i/k,'y':y+dy*i/k}]);await pg.wait_for_timeout(25)
      await T('touchEnd',[]);await pg.wait_for_timeout(150)
    await drag(60,500,-40,30);b2=await pg.locator('#pdot').bounding_box();print('slid px',round(b2['x']-bx['x']),round(b2['y']-bx['y']),'dist kept',await J(pg,'dist(pos(),flag())'));await pg.screenshot(path='out/q3.png')
    # GPS wobble must not change the distance
    await c.set_geolocation({'latitude':a[0]+.00004,'longitude':a[1],'accuracy':5});await pg.evaluate("a=>__t(a)","gps={p:[%f,%f],acc:5};render()"%(a[0]+.00004,a[1]));print('after 5 yd GPS wobble',await pg.inner_text('#dist'))
    await pg.click('#pdone');await pg.wait_for_timeout(120);await pg.screenshot(path='out/q4.png');print('done: target is pin',await J(pg,'dist(last.t,flag())'),await pg.inner_text('#fb'))
    await pg.click('#reset');print('reset',await J(pg,'dist(last.t,green())'),await pg.inner_text('#fb'),'|',await pg.inner_text('#toast'));await pg.click('#reset');print('again',await J(pg,'dist(last.t,flag())'))
    await pg.click('#pinb')
    for v in (F[1]+7,F[1]+30,F[0]-9,F[1]+75):
      await pg.fill('#pd',str(round(v)));await pg.press('#pd','Enter');await pg.wait_for_timeout(80);print('typed',round(v),'front/back',[round(x) for x in F],'-> dist',await pg.inner_text('#dist'),'inside',await J(pg,'inside(flag(),greenPoly())'),'|',await pg.inner_text('#toast'))
    await pg.click('#pclr');print('removed',await J(pg,'JSON.stringify(S.pins)'),pg.errs)
    # every hole: laser number across the green keeps distance exact and flag inside
    bad=await J(pg,'''(()=>{let bad=[],N=0;const h0=S.hole;for(let h=0;h<18;h++){S.hole=h;for(const back of [40,90,150,200]){me=null;const g=green(),pb=bear(g,path()[0]);for(const da of [-35,0,35]){me=move(g,pb+da,back,0);lock=null;S.pins={};const F=frontBack(pos(),g);if(!F)continue;for(const t of [0,.25,.5,.75,1]){lock=null;const V=greenPoly().map(q=>dist(base(),q)),a=Math.min(...V)+2,D=a+(Math.max(...V)-2-a)*t,x=setPin(D);N++;const e=x?Math.abs(dist(pos(),flag())-D):99;if(e>.15||x.miss||!inside(flag(),greenPoly()))bad.push([h+1,back,da,t,x,e])}}}}S.hole=h0;clearShot();S.pins={};return JSON.stringify([N,bad.length,bad.slice(0,6)])})()''');print('all greens',bad)
    await c.close()
    # BALL, with a simulated phone turning
    q=H[4]['path'][1];gp=H[4]['green']
    c,pg=await page(393,714,(q[0],q[1]));await pg.click('#play')
    await J(pg,'go(4)');await pg.wait_for_timeout(2500)
    async def aim(al,be=20,ga=3):
      await pg.evaluate("([a,b,g])=>{clearInterval(window.__iv);window.__iv=setInterval(()=>{dispatchEvent(new DeviceOrientationEvent('deviceorientation',{alpha:a+Math.random()*.6,beta:b,gamma:g}))},30)}",[al,be,ga]);await pg.wait_for_timeout(800)
    await pg.click('#mB');await pg.wait_for_timeout(150);await pg.screenshot(path='out/q5.png');print('prefilled',await pg.input_value('#bfl'),await pg.inner_text('#bfn'))
    await pg.click('#bgo');print('msg:',await pg.inner_text('#bmsg'))
    pre=float(await pg.input_value('#bfl'))
    await pg.fill('#bbl','40');await pg.evaluate("window.__perm='denied'");await pg.click('#bgo');await pg.wait_for_timeout(100);print('denied:',await pg.inner_text('#bmsg'));await pg.evaluate("window.__perm='granted'");await pg.click('#bgo');await aim(100);await pg.screenshot(path='out/q6.png');await pg.click('#bf');await aim(160,35,-4);await pg.wait_for_timeout(100);await pg.screenshot(path='out/q7.png');print(await pg.inner_text('#bturn'));await pg.click('#bb');await pg.wait_for_timeout(100);print('RESULT',await pg.inner_text('#bres'),await pg.inner_text('#bdet'),'expect',round(math.sqrt(pre*pre+1600-2*pre*40*.5),1),'left (alpha grows turning left)');await pg.screenshot(path='out/q8.png')
    await pg.click('#bmap');await pg.wait_for_timeout(200);await pg.screenshot(path='out/q9.png');print('map: ball-flag',await J(pg,'dist(pos(),flag())'),'you-ball',await J(pg,'dist(ball.o,me)'),'turn',await J(pg,'turn(bear(ball.o,flag()),ball.b)'),await pg.inner_text('#dist'),await pg.inner_text('#fb'),await pg.inner_text('#sg'))
    m0=await pg.locator('#mdot').bounding_box();await drag(200,430,25,40,cd=await c.new_cdp_session(pg));m1=await pg.locator('#mdot').bounding_box();print('ball slid',round(m1['x']-m0['x']),round(m1['y']-m0['y']),'you-ball',await J(pg,'dist(ball.o,me)'));await pg.wait_for_timeout(4700);await pg.screenshot(path='out/q10.png');print('toast',await pg.inner_text('#toast'))
    await pg.click('#mT');await pg.click('#toast');print('back to gps',await J(pg,'[me,ball,mode].join()'))
    # new flag number too, by map only
    await pg.click('#mB');print('pin number prefilled',await pg.input_value('#bfl'));nf=float(await pg.input_value('#bfl'))-6;await pg.fill('#bfl',str(nf));await pg.fill('#bbl','55');await pg.click('#bskip');await pg.wait_for_timeout(150);print('map only: you-flag',await J(pg,'dist(ball.o,flag())'),'want',nf,'you-ball',await J(pg,'dist(ball.o,me)'),pg.errs)
    await pg.click('#usegps');await pg.click('#mB');await pg.fill('#bfl','30');await pg.fill('#bbl','20');await pg.click('#bskip');print('no fit:',await pg.inner_text('#bmsg'));await pg.click('#dBall [data-close]')
    await pg.click('#next');print('next hole clears',await J(pg,'[me,ball,lock].join()'),'pin kept',await J(pg,'Object.keys(S.pins).join()'))
    print('keys',await pg.evaluate("Object.keys(localStorage).join()"));print('errs',pg.errs)
    # heading maths
    print('heading',await J(pg,'JSON.stringify([[0,0,0],[90,0,0],[0,90,0],[90,90,0],[0,45,0],[270,60,0],[30,20,10]].map(a=>Math.round(heading(...a))))'));await c.close()
    over="(()=>{const o=[],B=document.getElementById('mapbox').getBoundingClientRect();if(document.documentElement.scrollHeight>innerHeight)o.push('page scroll');for(const e of document.querySelectorAll('.rail button,#pinp button,#pinp input,#pinb')){const r=e.getBoundingClientRect();if(!r.width)continue;if(r.bottom>innerHeight+.5||r.right>innerWidth+.5||e.scrollWidth>e.clientWidth+1)o.push(e.id+e.innerText+Math.round(r.bottom))}return o.join(';')})()"
    for w,h in ((375,553),(375,667),(393,714),(430,820)):
      c,pg=await page(w,h,a);await pg.click('#play');await pg.wait_for_timeout(300);await pg.click('#next');await pg.click('#next');await pg.click('#pinb');await pg.wait_for_timeout(150);print('size',w,h,'!!',await pg.evaluate(over));await pg.screenshot(path=f's{h}.png');await c.close()
    await b.close()
asyncio.run(main())
