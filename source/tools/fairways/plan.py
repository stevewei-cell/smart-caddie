import json,math,base64,numpy as np,cv2,urllib.parse as u
R=6378137;YD=1.0936
d=json.load(open('../final.json'));C=math.cos(math.radians(d['center'][0]))
mx=lambda lo:R*math.radians(lo);my=lambda la:R*math.log(math.tan(math.pi/4+math.radians(la)/2))
E=d['elev'];b=base64.b64decode(E['d']);G=np.frombuffer(b,np.uint8).reshape(E['ny'],E['nx'])*E['step']+E['min']
W,H=1900,972;PX=.54;MARG=52/YD/C
# corridor mask on a 4 m mercator raster
X0,X1=mx(E['nw'][1]),mx(E['se'][1]);Y1,Y0=my(E['nw'][0]),my(E['se'][0]);q=4;m=np.zeros((int((Y1-Y0)/q)+1,int((X1-X0)/q)+1),np.uint8)
for h in d['holes']:
  P=np.array([[(mx(p[1])-X0)/q,(Y1-my(p[0]))/q] for p in h['path']],np.float32)
  cv2.polylines(m,[np.round(P).astype(int)],False,1,int(2*MARG/q))
g=cv2.resize(G.astype(np.float32),(m.shape[1],m.shape[0]))
ys,xs=np.nonzero(m);print('extent m',(xs.max()-xs.min())*q,(ys.max()-ys.min())*q)
xa,ya=X0+xs.min()*q,Y1-ys.min()*q;tw,th=W*PX,H*PX;nx=math.ceil((xs.max()-xs.min())*q/tw);ny=math.ceil((ys.max()-ys.min())*q/th)
O=[]
for j in range(ny):
  for i in range(nx):
    bb=[xa+i*tw,ya-(j+1)*th,xa+(i+1)*tw,ya-j*th];a=[int((bb[0]-X0)/q),int((Y1-bb[3])/q),int((bb[2]-X0)/q),int((Y1-bb[1])/q)]
    s=(slice(max(0,a[1]),max(0,a[3])),slice(max(0,a[0]),max(0,a[2])));z=g[s][m[s]>0]
    if z.size<20:continue
    lo,hi=max(-1,z.min()-4),z.max()+4;n=math.ceil((hi-lo)/14);st=(hi-lo)/n
    print(i,j,z.size,round(float(lo)),round(float(hi)),n)
    for k in range(n):
      l,t=round(float(lo+k*st-.7),1),round(float(lo+(k+1)*st+.7),1)
      if ((z>l-3)&(z<t+3)).sum()<12:continue
      O.append(dict(bb=[round(v,2) for v in bb],lo=l,hi=t))
json.dump(O,open('fplan.json','w'));print(len(O))
for o in O:print(','.join(map(str,o['bb'])),o['lo'],o['hi'])
