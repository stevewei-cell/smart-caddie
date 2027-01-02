"""golden.py save|check : every number and word the player sees, over every hole of every course, in fixed calm weather."""
from common import *
JS=r'''(()=>{const O={},$t=i=>{const e=$(i);return e&&!e.hidden?e.textContent:''},ids=['dl','dist','fb','mx','cv','pl','plw','plh','sl','sg','aim','fing','why','lie','dpt','brk','aimb','alts','win','pdep','poff','ppos'];
const snap=k=>{shown='';view=null;render();const c={};document.querySelectorAll('#map [class]').forEach(e=>{const a=e.getAttribute('class');c[a]=(c[a]||0)+1});O[k]={t:ids.map($t),psh:$('psh').hidden,v:view&&[view.v.b,view.k,view.x0,view.y0].map(x=>+x.toFixed(3)),c}};
for(const C of COURSES){loadCourse(C.id);wx={speed:0,from:0,temp:70,alt:COURSE.alt,src:'manual',at:Date.now()};gps=null;S.speeds={};for(let h=0;h<COURSE.holes.length;h++){S.hole=h;S.pins={};S.full=false;S.tour=false;mode='target';clearShot();const k=C.id+(h+1);zoom='hole';snap(k+' tee');
for(const d of [210,130,45]){clearShot();me=move(green(),axis()+180,d,3);zoom=d>200?'hole':'green';snap(k+' '+d)}S.full=true;snap(k+' full');S.full=false;
const p=move(green(),axis(),5,-3);if(inside(p,greenPoly()||[])){S.pins={[h]:p};clearShot();me=move(green(),axis()+180,140,-4);snap(k+' pin140');me=move(p,axis()+200,8,0);snap(k+' putt up');me=move(p,axis()+20,5,0);snap(k+' putt down');wx={...wx,speed:12,from:200};me=move(green(),axis()+180,150,0);snap(k+' wind');wx={...wx,speed:0}}
S.tour=true;snap(k+' tour');S.tour=false}}return JSON.stringify(O)})()'''
async def main(b):
  pg=await page(b);g=json.loads(await pg.evaluate("a=>__t(a)",JS));assert not pg.errs,pg.errs
  if sys.argv[1]=='save':json.dump(g,open('tests/golden.json','w'));print('saved',len(g));return
  o=json.load(open('tests/golden.json'));bad=[k for k in o if o[k]!=g.get(k)];print('golden:',len(o)-len(bad),'of',len(o),'match;',len(set(g)-set(o)),'new')
  for k in bad[:12]:print(k,[(a,c) for a,c in zip(o[k]['t'],g[k]['t']) if a!=c][:4],o[k]['v'],g[k]['v'],{x:(o[k]['c'].get(x),g[k]['c'].get(x)) for x in {*o[k]['c'],*g[k]['c']} if o[k]['c'].get(x)!=g[k]['c'].get(x)})
  sys.exit(bool(bad))
run(main)
