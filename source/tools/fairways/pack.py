import json,math,base64,glob,numpy as np,cv2
R=6378137;YD=1.0936
d=json.load(open('../final.json'));C=math.cos(math.radians(d['center'][0]));P=json.load(open('fplan.json'))
T={0: '0kquzm', 1: 'hcf5hy', 2: 'ewt54j', 3: 'o62zbe', 4: 'l9xvci', 5: 'lnkepo', 6: 'cy47gz', 7: 'sqse2p', 8: 'd9mu6w', 9: 'ols47m', 10: 't80pc3', 11: 'f77ale', 12: 'ynzl06', 13: 'r41m96', 14: '99jmwy'}
mx=lambda lo:R*math.radians(lo);my=lambda la:R*math.log(math.tan(math.pi/4+math.radians(la)/2))
bb=np.array([o['bb'] for o in P]);X0,Y0,X1,Y1=bb[:,0].min(),bb[:,1].min(),bb[:,2].max(),bb[:,3].max()
q=.7;W=int((X1-X0)/q);H=int((Y1-Y0)/q);S=np.zeros((H,W),np.float32);N=S.copy();D=[]
for k,t in T.items():
  o=P[k];f=glob.glob(f'/tmp/claude-tool-results/*/*-{t}-*')[0];im=cv2.imread(f,0).astype(np.float32);s=im.shape[1]/1920;m=10*s
  b=o['bb'];a=int(round((b[0]-X0)/q));c=int(round((Y1-b[3])/q));w=int(round((b[2]-b[0])/q));h=int(round((b[3]-b[1])/q))
  u=(np.arange(w)+.5)/w*1900*s+m-.5;v=(np.arange(h)+.5)/h*972*s+m-.5
  ok=cv2.erode(((im>3)&(im<250)).astype(np.uint8),np.ones((7,7)));z=im/255*(o['hi']-o['lo'])+o['lo']
  U,V=np.meshgrid(u.astype(np.float32),v.astype(np.float32));z=cv2.remap(z,U,V,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE);ok=cv2.remap(ok,U,V,cv2.INTER_NEAREST,borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
  z,ok=z[:H-c,:W-a],ok[:H-c,:W-a];e=np.minimum(im[0:1,0:1]*0+1,1)
  wt=ok*np.clip(np.minimum(z-o['lo'],o['hi']-z)/.6,.02,1);sl=(slice(c,c+z.shape[0]),slice(a,a+z.shape[1]))
  both=(N[sl]>.3)&(wt>.3)
  if both.sum()>500:D.append((k,round(float(np.median((S[sl]/np.maximum(N[sl],1e-6)-z)[both])),3)))
  S[sl]+=z*wt;N[sl]+=wt
print('overlap offsets m',D)
Z=S/np.maximum(N,1e-6);ok=(N>0).astype(np.float32)
sg=1.3/q  # ~1.2 m smoothing
G=cv2.GaussianBlur(Z*ok,(0,0),sg)/np.maximum(cv2.GaussianBlur(ok,(0,0),sg),1e-4)
E=d['elev'];cg=(np.frombuffer(base64.b64decode(E['d']),np.uint8).reshape(E['ny'],E['nx'])*E['step']+E['min']).astype(np.float32)
def coarse(la,lo):
  x=np.clip((lo-E['nw'][1])/(E['se'][1]-E['nw'][1])*(E['nx']-1),0,E['nx']-1.001);y=np.clip((la-E['nw'][0])/(E['se'][0]-E['nw'][0])*(E['ny']-1),0,E['ny']-1.001)
  return cv2.remap(cg,x.astype(np.float32),y.astype(np.float32),cv2.INTER_LINEAR)
SX,SY=1.5,-1.5  # yds: same map-to-survey shift as the greens
MY=np.vectorize(my)
def smp(A,la,lo,i=cv2.INTER_LINEAR):
  x=(np.radians(lo)*R+SX/YD/C-X0)/q-.5;y=(Y1-(MY(la)+SY/YD/C))/q-.5
  return cv2.remap(A,x.astype(np.float32),y.astype(np.float32),i,borderMode=cv2.BORDER_CONSTANT)
# check against greens
r=[]
for g in d['greens']:
  b=np.frombuffer(base64.b64decode(g['d']),np.uint8).astype(int).reshape(g['ny'],g['nx'])-128;b=b.copy();b[:,0]=np.cumsum(b[:,0]);z=g['min']+np.cumsum(b,1)*g['step']
  la,lo=np.meshgrid(np.linspace(g['nw'][0],g['se'][0],g['ny']),np.linspace(g['nw'][1],g['se'][1],g['nx']),indexing='ij');k=smp(ok,la,lo)>.99;e=(smp(G,la,lo)-z)[k];r.append((g['hole'],round(float(k.mean()),2),round(float(np.median(e)),2),round(float(np.std(e)),2)))
print('greens: hole, covered, offset m, spread m',r)
# one residual field, fading to nothing outside the playing corridors, cut into a box per hole
Mm=52;F=[];pic=[]
for i,h in enumerate(d['holes']):
  p=h['path'];dl=Mm/YD/111320;dn=dl/C;F.append([max(a[0] for a in p)+dl,min(a[1] for a in p)-dn,min(a[0] for a in p)-dl,max(a[1] for a in p)+dn])
gl=2.3/111320;ga=gl/C;la0,lo0=max(f[0] for f in F),min(f[1] for f in F);ny=int((la0-min(f[2] for f in F))/gl)+2;nx=int((max(f[3] for f in F)-lo0)/ga)+2
la,lo=np.meshgrid(la0-np.arange(ny)*gl,lo0+np.arange(nx)*ga,indexing='ij');k=(smp(ok,la,lo)>.99).astype(np.uint8);res=smp(G,la,lo)-coarse(la,lo)
# small holes in the survey (under about 16 yds across) are filled from the ground around them, not from the rough grid
k0=k.copy();k=cv2.morphologyEx(cv2.copyMakeBorder(k,9,9,9,9,cv2.BORDER_REPLICATE),cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(7,7)))[9:-9,9:-9]
res0=res.copy();todo=(k>0)&(k0==0);cur=(res*k0).astype(np.float32);have=k0.astype(np.float32)
while todo.any():
  b=cv2.blur(have,(3,3));v=cv2.blur(cur*have,(3,3));e=todo&(b>1e-3)
  if not e.any():break
  cur[e]=(v/np.maximum(b,1e-6))[e];have[e]=1;todo&=~e
res=np.where(k0>0,res,np.where(k>0,cur,res)).astype(np.float32)
U=np.zeros((ny,nx),np.uint8);B=[]
for f in F:
  a=(int((la0-f[0])/gl),int((f[1]-lo0)/ga),int(math.ceil((la0-f[2])/gl)),int(math.ceil((f[3]-lo0)/ga)));B.append(a);U[a[0]:a[2]+1,a[1]:a[3]+1]=1
fade=np.clip(cv2.distanceTransform(cv2.copyMakeBorder(U*k,1,1,1,1,cv2.BORDER_CONSTANT,value=0),cv2.DIST_L2,5)[1:-1,1:-1]/4-.25,0,1);print('unsurveyed inside boxes',round(float(1-k[U>0].mean()),3),'residual pct',np.round(np.percentile((res*k)[U>0],[.1,1,50,99,99.9]),2))
res=res*fade;d['fine']=[];tot=0
for i,a in enumerate(B):
  z=res[a[0]:a[2]+1,a[1]:a[3]+1];l,t=np.percentile(z,.05),np.percentile(z,99.95);l,t=max(l,-4.5),min(t,4.5);st=max(.015,(t-l)/254);v=np.clip(np.round((z-l)/st),0,255).astype(np.uint8);tot+=v.size
  d['fine'].append(dict(nw=[round(la0-a[0]*gl,7),round(lo0+a[1]*ga,7)],se=[round(la0-a[2]*gl,7),round(lo0+a[3]*ga,7)],nx=z.shape[1],ny=z.shape[0],min=round(float(l),3),step=round(float(st),5),d=base64.b64encode(v.tobytes()).decode()))
print('bytes',tot,'steps',[f['step'] for f in d['fine']])
json.dump(d,open('../fine.json','w'),separators=(',',':'),ensure_ascii=False)
gy,gx=np.gradient(coarse(la,lo)+res,2.3);s=np.clip(150-(gx-gy)*450,0,255).astype(np.uint8);s[U==0]=40;s=cv2.cvtColor(s,cv2.COLOR_GRAY2BGR);TT=lambda p:np.array([[(a[1]-lo0)/ga,(la0-a[0])/gl] for a in p]).round().astype(int)
for x in d['feat']['green']:cv2.polylines(s,[TT(x)],True,(0,170,0),1)
for x in d['feat']['bunker']:cv2.polylines(s,[TT(x)],True,(0,140,255),1)
for h in d['holes']:cv2.polylines(s,[TT(h['path'])],False,(255,80,80),1)
cv2.imwrite('fcheck.png',cv2.resize(s,None,fx=1.5,fy=1.5))
