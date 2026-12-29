const Flight=(()=>{
// Golf ball: 45.93 g, 42.67 mm. Yards out, mph/deg F/ft in.
const M=.04593,R=.021335,A=Math.PI*R*R,G=9.81,YD=1.09361,MPH=.44704;
const table=(xs,ys)=>x=>{let i=0;while(i<xs.length-2&&x>xs[i+1])i++;const t=(x-xs[i])/(xs[i+1]-xs[i]);return ys[i]+t*(ys[i+1]-ys[i])};
// Launch angle and spin by stock carry (typical amateur launch-monitor numbers)
const LX=[20,80,90,115,130,140,150,160,185,210,235,280];
const launch=table(LX,[31,30,28.5,25,22.5,20.5,18.8,17,14.5,12.8,13,12]);
const spin=table(LX,[5500,8800,8800,8300,7800,7300,6700,6100,4600,3700,2800,2500]);
const density=(tF,altFt)=>{const T=(tF-32)/1.8+273.15,p=101325*Math.pow(1-2.25577e-5*altFt*.3048,5.25588);return p/(287.05*T)};
const cd=S=>.215+.3*S, cl=S=>Math.min(.30,.06+1.05*S);
// wind = {along, cross} in mph at 10 m. along>0 helps, cross>0 pushes right.
// rise = metres the landing point sits above (+) or below (-) the ball
function fly(v0,la,rpm,rho,along,cross,shear,rise=0){
  let x=0,y=0,z=0,a=la*Math.PI/180,vx=v0*Math.cos(a),vz=v0*Math.sin(a),vy=0,t=0,px=0,py=0,pz=0,top=0;const dt=.01,k=.5*rho*A/M;
  while(t<15){px=x;py=y;pz=z;
    const f=shear?Math.pow(Math.max(z,1)/10,.14):1,wx=along*MPH*f,wy=cross*MPH*f;
    const acc=(vx,vy,vz)=>{const ux=vx-wx,uy=vy-wy,u=Math.hypot(ux,uy,vz)||1e-6,w=rpm*Math.PI/30*Math.exp(-t/25),S=w*R/u,D=k*cd(S)*u,L=k*cl(S)*u;
      // spin axis: horizontal, square to the starting line (0,-1,0): lift = axis x u
      return[-D*ux-L*vz,-D*uy,-D*vz+L*ux-G]};
    const a1=acc(vx,vy,vz),a2=acc(vx+a1[0]*dt/2,vy+a1[1]*dt/2,vz+a1[2]*dt/2);
    x+=(vx+a1[0]*dt/2)*dt;y+=(vy+a1[1]*dt/2)*dt;z+=(vz+a1[2]*dt/2)*dt;
    vx+=a2[0]*dt;vy+=a2[1]*dt;vz+=a2[2]*dt;t+=dt;top=Math.max(top,z);
    if(vz<0&&z<=rise||z<-60)break}
  const s=Math.max(0,Math.min(1,(pz-rise)/(pz-z||1)));return{carry:(px+(x-px)*s)*YD,side:(py+(y-py)*s)*YD,top:top*YD,t}}
// ball speed that gives a stock carry in the player's "normal" conditions, calm
let key='',grid=[];
function speed(c,base){const k=base.temp+'|'+base.alt;if(k!==key){key=k;grid=[];const rho=density(base.temp,base.alt);
    for(let d=10;d<=330;d+=10){let lo=4,hi=100;for(let i=0;i<26;i++){const m=(lo+hi)/2;fly(m,launch(d),spin(d),rho,0,0).carry<d?lo=m:hi=m}grid.push((lo+hi)/2)}}
  const i=Math.max(0,Math.min(grid.length-2,Math.floor(c/10)-1));return grid[i]+(c/10-1-i)*(grid[i+1]-grid[i])}
// a warm ball also leaves the face a touch faster: about 0.2% per 10 F
const shot=(c,cond,base,shear=true)=>{const r=fly(speed(c,base)*(1+.0002*(cond.temp-base.temp)),launch(c),spin(c),density(cond.temp,cond.alt),cond.along||0,cond.cross||0,shear,cond.rise||0);if(cond.eff)r.carry*=cond.eff;return r}; // eff = share of normal distance left on an uneven lie
// stock carry needed to fly D yards in these conditions
function playsLike(D,cond,base){let lo=10,hi=330;for(let i=0;i<20;i++){const m=(lo+hi)/2;shot(m,cond,base).carry<D?lo=m:hi=m}return(lo+hi)/2}
return{fly,density,shot,playsLike,speed,launch,spin}})();
if(typeof module!=='undefined')module.exports=Flight;
