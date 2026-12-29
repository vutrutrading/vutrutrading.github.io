(()=>{
const screen=$('#space'),sky=$('.sky'),clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
let shortcut=false,lastIdle=0;
let target=0,pos=0,start=0,from=0,duration=0,lock=0,clock=0,last=0;
const small=()=>innerWidth<=920;
const gl=window.THREE&&screen.getContext('webgl2',{alpha:true,antialias:true});
let draw,resize;
let seed=772;
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const dust=Array.from({length:3200},()=>[random()*3-1.5,random()*2-1,random()*2.65-.2,random()]);
function orbit(blue){
 const phase=(blue?.19:2.31)+.026*clock;
 const u=Math.cos(phase),v=Math.sin(phase);
 return blue?[1.54*u,.27+.38*v,1.53*v]:[1.94*u,.08+.87*v,1.83*v]
}
function framing(){
 const m=small(),aspect=innerWidth/innerHeight;
 // Shared apparent radius in viewport heights, with room for rings and satellites.
 const radius=m?Math.min(.068,.082*aspect):Math.min(.114,.069*aspect);
 return {
  gold:m?[.819,.154,radius]:[.849,.17,radius],
  blue:m?[.135,.914,radius]:[.117,.833,radius],
  jupiter:m?[.158,.194,radius]:[.139,.19,radius],
  mars:m?[.796,.18,radius]:[.846,.21,radius]
 }
}
// Gold rises out of the bright arm. Blue passes close to the camera before banking left.
function bluePass(u,origin){
 const {blue}=framing(),lead=smooth(u/.65),bank=smooth((u-.53)/.47);
 const cx=origin[0]+(.59-origin[0])*lead-.09*bank;
 const cy=origin[1]+(.37-origin[1])*lead+.13*bank;
 const x=cx+(blue[0]-cx)*bank;
 const y=cy+(blue[1]-cy)*bank-.105*Math.sin(Math.PI*bank);
 const r=blue[2]*(1+1.42*Math.sin(Math.PI*bank)**2)/(1+6*(1-u)**2+37*(1-u)**4);
 return {second:[x,y,r],cx,cy}
}
function fundRoute(u,base){
 const e=smooth(u),end=framing().mars;
 const x=.63+(.5-.63)*e,y=.62-.12*e;
 const approach=smooth((u-.41)/.59);
 const third=[x+(end[0]-x)*approach,y+(end[1]-y)*approach-.14*Math.sin(Math.PI*approach),
 end[2]*(1+1.4*Math.sin(Math.PI*approach)**2)/(1+30*(1-u)**3)];
 const previous=route(base);
 if(base===2)previous.first=[0,0,0];
 if(base===1)previous.second=[0,0,0];
 for(const point of [previous.first,previous.second]){
  point[0]+=(base===1?1:-1)*u*1.65;point[1]+=u*.63;point[2]*=(1+u*2)*(1-smooth((u-.6)/.32));
 }
 return {...previous,third,cx:x,cy:y,travel:base+(3-base)*e,speed:Math.sin(Math.PI*u)**2}
}
function journalRoute(u,base){
 u=clamp(u);
 const previous=route(base),e=smooth(u),bank=smooth((u-.37)/.63);
 const end=framing().jupiter;
 const key=['','first','second','third'][base];
 const departing=previous[key];
 const invisible=()=>[0,0,0];
 const path={first:invisible(),second:invisible(),third:invisible()};
 if(departing){
  const dir=base===2?-1:1;
  path[key]=[departing[0]+dir*.88*e,departing[1]+.42*e,departing[2]*(1+3*e)*(1-smooth(u/.7))]
 }
 const cx=.35+.23*Math.sin(Math.PI*e),cy=.62-.12*e;
 path.fourth=[cx+(end[0]-cx)*bank,cy+(end[1]-cy)*bank-.25*Math.sin(Math.PI*bank),
  end[2]*smooth(u/.25)*(1+1.48*Math.sin(Math.PI*bank)**2)/(1+26*(1-u)**3)];
 return {...path,cx,cy,travel:base+(4-base)*e,speed:Math.sin(Math.PI*u)**2}
}
function route(p){
 if(p>3)return journalRoute(p-3,3);
 if(p>2)return fundRoute(p-2,2);
 const k=Math.floor(Math.min(1,p)),u=p-k,e=smooth(u);
 const {gold,blue}=framing(),[a,h,r]=gold;
 const travel=k+e,speed=Math.sin(Math.PI*u)**2;
 if(k)return {...bluePass(u,[.29,.34]),first:[a+u*1.6,h-u*.25,r*(1+u*3.2)],travel,speed};
 const side=smooth((u-.57)/.43),lead=smooth(u/.63);
 const x=.72-.26*lead,y=.51+.08*lead;
 const first=[x+(a-x)*side,y+(h-y)*side-.105*Math.sin(Math.PI*side),
 r*(1+1.15*Math.sin(Math.PI*side)**2)/(1+9*(1-u)**2+34*(1-u)**5)];
 const shift=smooth((u-.65)/.35);
 return {first,second:[.29,.34,blue[2]/44*smooth((u-.8)/.2)],cx:x-.17*shift,cy:y-.25*shift,travel,speed}
}
// Solar System Scope texture maps, CC BY 4.0. See planet-credits.txt.
const maps=['2k_earth_daymap.jpg','2k_mars.jpg','2k_earth_clouds.jpg'].map(url=>{
 const img=new Image();
 img.decoding='async';
 img.onload=()=>{if(reduce&&draw)paint()};
 img.src=url;
 return img
});
if(gl){
 const renderer=new THREE.WebGLRenderer({canvas:screen,context:gl,alpha:true,antialias:true});
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(52,1,.01,1000);
 const noise=new Uint8Array(256*256);for(let i=0;i<noise.length;i++)noise[i]=random()*255;
 const map=new THREE.DataTexture(noise,256,256,THREE.RedFormat);
 map.wrapS=map.wrapT=THREE.RepeatWrapping;map.minFilter=map.magFilter=THREE.LinearFilter;map.needsUpdate=true;
 const surfaces=maps.map(img=>{
  const surface=new THREE.Texture(img);
  surface.wrapS=THREE.RepeatWrapping;
  surface.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  img.addEventListener('load',()=>{surface.needsUpdate=true;if(reduce)paint()});
  return surface
 });
 function world(blue,fund=false,jove=false,ice=false){
 const group=new THREE.Group();scene.add(group);
 const uniforms={ice:{value:ice?1:0},jove:{value:jove?1:0},offsetNDC:{value:new THREE.Vector2()},surface:{value:surfaces[fund?1:0]},cloudMap:{value:surfaces[2]},tex:{value:map},t:{value:0},blue:{value:blue?1:0},fund:{value:fund?1:0}};
 // Project on-axis first, then shift the whole system without stretching the globe.
 const vs=`varying vec3 v;uniform vec2 offsetNDC;
 void main(){
  v=position;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  gl_Position.xy+=offsetNDC*gl_Position.w;
 }`;
 const sphere=new THREE.Mesh(new THREE.SphereGeometry(1,112,80),new THREE.ShaderMaterial({uniforms,vertexShader:vs,fragmentShader:`
 varying vec3 v;uniform sampler2D tex,surface,cloudMap;uniform float t,blue,fund,jove,ice;
 float n(vec2 p){return texture2D(tex,p/256.).r-.5;}
 float fb(vec2 p){return n(p)*.56+n(p*2.13)*.25+n(p*4.3)*.12+n(p*8.7)*.07;}
 void main(){
 vec3 N=normalize(v);
 vec3 col;
 if(ice>.5){
  float a=atan(N.x,N.z)-t*.095;
  vec2 p=vec2(sin(a),cos(a))*length(N.xz);
  vec2 q=p*vec2(4.,3.)+N.y*vec2(1.6,24.);
  float f=fb(q)+.32*fb(4.*q);
  float h=N.y+.055*f+.016*sin(7.*a+12.*N.y)*length(p);
  float bands=.44+.27*sin(8.*h)+.06*sin(52.*h)+.044*sin(123.*h)+.32*f;
  col=mix(vec3(.018,.17,.31),vec3(.33,1.1,.88),bands);
  col+=vec3(.40,.55,.48)*smoothstep(.64,.97,h);
  col+=vec3(.28,.45,.51)*smoothstep(.21,.38,fb(q*3.))*smoothstep(.0,.5,abs(h));
 }else if(jove>.5){
  float a=atan(N.x,N.z)-.115*t+.48;
  float lat=N.y;
  vec2 p=vec2(sin(a),cos(a))*sqrt(max(0.,1.-lat*lat));
  vec2 q=vec2(p.x*6.+lat*2.,p.y*4.+lat*38.);
  float turbulence=fb(q)+.25*fb(q*4.);
  vec2 d=vec2(2.*sin(.5*a)*3.9,(lat+.31)*7.8);
  float r=length(d);
  float y=lat+.042*turbulence+.014*sin(9.*a+24.*lat)*length(p)
    +.07*d.y*exp(-.75*r*r);
  float belts=smoothstep(.05,.1,abs(y))*(1.-smoothstep(.22,.3,abs(y)));
  float fine=sin(120.*y+5.*turbulence)+.42*sin(245.*y);
  float shade=.64-.39*belts-.19*abs(y)+.15*sin(39.*y)+.07*fine+.31*turbulence;
  col=mix(vec3(.32,.16,.14),vec3(1.18,1.03,.84),clamp(shade,0.,1.));
  col=mix(col,vec3(.38,.43,.54),smoothstep(.62,.93,abs(y))*.65);
  float swirl=sin(19.*r-atan(d.y,d.x)*2.+turbulence*4.);
  vec3 spot=mix(vec3(.71,.19,.085),vec3(1.17,.88,.65),smoothstep(.38,1.2,r)+.095*swirl);
  col=mix(col,spot,1.-smoothstep(1.,1.35,r+.17*turbulence));
 }else if(blue>.5){
  float u=atan(N.x,N.z)/6.2831853;
  float vlat=asin(clamp(N.y,-1.,1.))/3.14159265+.5;
  vec2 uv=vec2(u+mix(.78,.328,fund)-t*mix(.010,.012,fund),vlat);
  vec3 rock=texture2D(surface,uv).rgb;
  if(fund>.5){
   col=max(vec3(0.),(rock-vec3(.55,.32,.21))*1.48+vec3(.66,.285,.155));
  }else{
   float ocean=smoothstep(.01,.11,rock.b-rock.r);
   col=rock*mix(vec3(1.24,1.29,1.16),vec3(.50,1.02,1.40),ocean);
   float clouds=texture2D(cloudMap,uv-vec2(t*.0014,0.)).r;
   col=mix(col,vec3(1.05,1.12,1.2),smoothstep(.1,.91,clouds)*.92);
  }
 }else{
  // Rotate the surface coordinates around the local polar axis. Lighting stays in place.
  float theta=t*.17;
  vec2 meridian=mat2(cos(theta),sin(theta),-sin(theta),cos(theta))*N.xz;
  float lon=atan(meridian.x,meridian.y);
  vec2 cloud=meridian*vec2(4.,3.)+vec2(1.8,14.)*N.y;
  float f=fb(cloud);
  float y=N.y+.095*f+.018*sin(9.*lon+f*5.)*length(meridian);
  // Unevenly spaced oval storms embedded in the rotating bands.
  float phase=4.*lon+.8*sin(lon)+.44;
  float latitude=.24+.19*sin(lon+.34)+.055*cos(3.*lon);
  vec2 delta=vec2(2.*sin(phase*.5), (N.y-latitude)*9.);
  float r=length(delta)+.12*f;
  float storm=1.-smoothstep(.48,1.42,r);
  y+=storm*(N.y-latitude)*.72;
  float band=.52+.25*sin(y*23.+f)+.14*sin(y*53.)+.09*sin(y*128.)+.055*sin(y*234.)+.32*fb(cloud*2.5);
  col=mix(vec3(.44,.19,.09),vec3(1.05,.89,.65),band);
  vec3 swirl=mix(vec3(.53,.18,.065),vec3(1.,.82,.54),smoothstep(.16,.95,r)+.14*sin(17.*r+5.*f));
  col=mix(col,swirl,storm*.91);
 }
 vec3 L=normalize(vec3(mix(-.82,.86,blue),.73,.16));
 if(ice>.5)L=normalize(vec3(.7,.7,.27));
 else if(jove>.5)L=normalize(vec3(.92,.4,.5));
 else if(blue>.5)L=normalize(vec3(mix(.63,-.83,fund),.61,.47));
 float light=max(dot(N,L),0.);
 float rim=pow(1.-max(0.,N.z),3.);
 vec3 air=mix(vec3(1.,.66,.34),vec3(.25,.73,1.),blue);
 vec3 c=col*(.046+.99*pow(light,.72))+vec3(.012,.018,.046)+air*rim*(.11+light*1.45);
 if(blue<.5){float shadow=smoothstep(.005,.025,abs(N.y+.42*N.z-.09));c*=.6+.4*shadow;}
 if(blue>.5){
  vec3 edge=mix(vec3(.22,.67,1.),vec3(1.,.43,.2),fund);
  if(ice>.5)edge=vec3(.28,1.,.87);
  else if(jove>.5)edge=vec3(1.,.77,.54);
  float day=smoothstep(-.32,.65,dot(N,L));
  c=col*(.065+day*.51+.43*light)+vec3(.008,.012,.036)+edge*rim*(.13+light*.75);
 }
 gl_FragColor=vec4(c,1.);}`}));
 group.add(sphere);
 const moon=new THREE.Mesh(new THREE.SphereGeometry(.134,40,24),new THREE.ShaderMaterial({
   uniforms,vertexShader:vs,fragmentShader:`
   varying vec3 v;uniform sampler2D tex;uniform float blue;
   void main(){vec3 normal=normalize(v);float l=max(0.,dot(normal,normalize(vec3(mix(-.75,.75,blue),.8,.26))));
   float rock=.68+.26*texture2D(tex,normal.xy*.11).r;
   gl_FragColor=vec4(vec3(.042,.071,.126)+mix(vec3(1.,.83,.62),vec3(.76,.88,1.),blue)*rock*pow(l,.7),1.);}`}));
 group.add(moon);
 if(!blue){
 const ring=new THREE.Mesh(new THREE.RingGeometry(1.23,2.05,240),new THREE.ShaderMaterial({uniforms,side:THREE.DoubleSide,transparent:true,depthWrite:false,vertexShader:vs,fragmentShader:`
 varying vec3 v;void main(){float r=length(v.xy);
 float grain=.59+.10*sin(84.*r)+.08*sin(263.*r)+.1*sin(417.*r);
 float d=smoothstep(1.23,1.47,r)*(1.-smoothstep(1.93,2.05,r));
 if(r>1.72&&r<1.78)d*=.13;if(r>1.89)d*=.47;
 float lit=1.-.87*smoothstep(.0,.48,v.x)*(1.-smoothstep(.68,.93,abs(v.y)));
 gl_FragColor=vec4(vec3(1.,.83,.61)*lit,grain*d);}`}));
 ring.rotation.x=-1.28;group.add(ring)
 }
 const halo=new THREE.Mesh(new THREE.PlaneGeometry(5,5),new THREE.ShaderMaterial({uniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexShader:vs,fragmentShader:`
 varying vec3 v;uniform float blue,fund,jove,ice;void main(){float r=length(v.xy);float d=max(0.,r-1.);
 vec3 a=mix(vec3(1.,.54,.18),vec3(.2,.66,1.),blue);
 if(ice>.5)a=vec3(.06,.83,.72);
 else if(jove>.5)a=vec3(1.,.69,.42);
 else if(fund>.5)a=vec3(1.,.34,.12);
 float s=clamp(.42+dot(v.xy,vec2(blue-fund-.5,.38)),.1,1.);
 gl_FragColor=vec4(a,s*(.36*exp(-d*30.)+.13*exp(-d*3.8)));}`}));
 halo.position.z=-.02;group.add(halo);
 const moons=[moon];
 if(jove){
  // The rear arc passes behind the globe. Match the moons' orbital plane.
  const orbitPath=new THREE.Mesh(new THREE.RingGeometry(1.62,1.644,256),
   new THREE.ShaderMaterial({uniforms,vertexShader:vs,side:THREE.DoubleSide,transparent:true,depthWrite:false,fragmentShader:`
    varying vec3 v;
    void main(){float r=length(v.xy);
     float edge=abs(r-1.632);
     float aa=max(.001,fwidth(r));
     float line=1.-smoothstep(.002,.002+aa,edge);
     gl_FragColor=vec4(1.,.82,.58,.65*line);
    }`}));
  orbitPath.rotation.x=1.22;group.add(orbitPath);
  for(let k=1;k<4;k++){const m=moon.clone();group.add(m);moons.push(m)}
 }
 return {group,uniforms,moon,moons}
 }
 const planets=[world(false),world(true),world(true,true),world(true,false,true),world(true,false,false,true)];
 const firstView=[0,null,null,null,null];
 // Both ends of every streak share the same seed. Project them on the GPU.
 const geo=new THREE.BufferGeometry(),seeds=new Float32Array(dust.length*8);
 dust.forEach((row,i)=>{seeds.set(row,i*8);seeds.set(row,i*8+4)});
 geo.setAttribute('position',new THREE.BufferAttribute(seeds,4));
 const flight={center:{value:new THREE.Vector2()},travel:{value:0},speed:{value:0},fade:{value:0}};
 const lines=new THREE.LineSegments(geo,new THREE.RawShaderMaterial({glslVersion:THREE.GLSL3,uniforms:flight,
 transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,
 vertexShader:`precision highp float;
 in vec4 position;uniform vec2 center;uniform float travel,speed,fade;out float brightness;
 void main(){
  float d=mod(position.z-travel*1.08+2.65,2.65)+.06;
  float endPoint=float(gl_VertexID%2);
  float depth=d*(1.+endPoint*(.0015+.036*speed/(d+.24)));
  vec2 xy=position.xy/depth+center;
  float alpha=(.14+.84*position.w)*smoothstep(0.,.5,2.68-d)*smoothstep(0.,.2,d-.06)*fade;
  brightness=alpha*mix(1.,.24,endPoint);
  gl_Position=vec4(xy*2.-1.,1.00002-.02/(depth*14.),1.);
 }`,
 fragmentShader:`precision highp float;in float brightness;out vec4 outputColor;void main(){outputColor=vec4(.78,.86,1.,brightness*.82);}`}));
 lines.frustumCulled=false;scene.add(lines);
 resize=()=>{renderer.setPixelRatio(Math.min(1.6,devicePixelRatio,Math.sqrt(1850000/(innerWidth*innerHeight))));renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()};
 draw=(p,path)=>{
 const {first,second,cx,cy,speed,travel}=path;
 const H=2*Math.tan(camera.fov*Math.PI/360);
 camera.position.z=-travel*1.08;
 planets.forEach(({group,uniforms,moon,moons},i)=>{
 const [x,y,r]=i===4?(path.ice||[0,0,0]):i===3?(path.fourth||[0,0,0]):i===2?(path.third||[0,0,0]):i?second:first;
 group.visible=r>.0001&&x<1.65&&x>-.65;
 if(!group.visible)return;
 if(firstView[i]===null)firstView[i]=clock;
 uniforms.t.value=clock-firstView[i];
 // A unit sphere projects to radius 1/(H*sqrt(depth²-1)).
 const depth=Math.hypot(1,1/(r*H));
 uniforms.offsetNDC.value.set(2*x-1,1-2*y);
 group.position.set(0,0,camera.position.z-depth);
 group.quaternion.identity();group.rotateZ(i===4?-.53:i?.14:.28);
 if(i===3){
  group.quaternion.identity();group.rotateZ(-.24);
  moons.forEach((body,k)=>{
   const a=[.14,2.76,4.95,3.42][k]+clock*[.19,.118,.074,.046][k],r=1.36+.32*k;
   body.scale.setScalar([.43,.32,.55,.48][k]);
   body.position.set(r*Math.cos(a),r*.344*Math.sin(a),r*.939*Math.sin(a))
  })
 }else if(i===4){
  // Orbit along the header, clear of the controls and price rows.
  const a=.18*clock+.6,x=1.74*Math.cos(a),y=.36*Math.sin(a)+.16*x;
  moon.scale.setScalar(.65);
  moon.position.set(.863*x-.506*y,.506*x+.863*y,1.68*Math.sin(a));
 }else moon.position.set(...orbit(i));
 });
 flight.center.value.set(cx-.5,.5-cy);
 flight.speed.value=speed;flight.travel.value=travel;flight.fade.value=smooth(p*3);
 renderer.render(scene,camera)
 };
}else{
 const ctx=screen.getContext('2d');
 resize=()=>{screen.width=innerWidth;screen.height=innerHeight};
 draw=(p,path)=>{
 const w=screen.width,h=screen.height;ctx.clearRect(0,0,w,h);
 ctx.fillStyle='#ccddee';ctx.globalAlpha=smooth(p*3);
 for(const [x,y,z,q] of dust){let d=(z+2.65-path.travel*1.08)%2.65+.06;ctx.fillRect((path.cx+x/d)*w,(path.cy+y/d)*h,q*2,q*2)}
 ctx.globalAlpha=1;
 [path.first,path.second,path.third||[0,0,0],path.fourth||[0,0,0],path.ice||[0,0,0]].forEach(([x,y,r],i)=>{
 if(!r)return;
 ctx.save();ctx.translate(x*w,y*h);ctx.rotate(-.32);ctx.scale(r*h,r*h);
 const g=ctx.createRadialGradient(i?.7:-.7,-.65,0,0,0,1.22);
 [i?'#ddffff':'#fff7df',i===4?'#16c6b8':i===2?'#cf552d':i?'#229fdb':'#d89953','#0a0d24','#010212'].forEach((c,j)=>g.addColorStop(j/3,c));
 const [mx,my,mz]=i===4?[1.68*Math.cos(clock*.18),.35*Math.sin(clock*.18),1.65*Math.sin(clock*.18)]:orbit(i);
 const satellite=()=>{ctx.fillStyle=i?'#9dbbd7':'#e1bd91';ctx.beginPath();ctx.arc(mx,-my,.134,0,Math.PI*2);ctx.fill()};
 if(mz<0)satellite();
 ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,1,0,Math.PI*2);ctx.fill();
 if(i===3){
  ctx.strokeStyle='#ffdcab99';ctx.lineWidth=.016;ctx.beginPath();ctx.ellipse(0,0,1.63,.57,0,0,Math.PI*2);ctx.stroke();
  ctx.beginPath();ctx.arc(0,0,1,0,Math.PI*2);ctx.save();ctx.clip();
  for(let k=-50;k<50;k++){
   ctx.fillStyle='hsl(29 50% '+(61+14*Math.sin(.45*k)+6*Math.sin(2.1*k))+'%)';
   ctx.fillRect(-1,k/50,2,.023)
  }
  const a=.115*clock-.48;
  if(Math.cos(a)>0){ctx.beginPath();ctx.fillStyle='#c66343';ctx.ellipse(Math.sin(a)*.93,.31,.22*Math.cos(a),.108,0,0,Math.PI*2);ctx.fill()}
  ctx.globalAlpha=.63;ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
  ctx.beginPath();ctx.ellipse(0,0,1.63,.57,0,Math.PI,Math.PI*2);ctx.stroke()
 }else if(i && maps[i-1]?.naturalWidth){
  ctx.save();ctx.clip();
  const off=(((i===2?.328:.78)-clock*(i===2?.012:.01))%1+1)%1;
  for(let j=-1;j<=1;j++)ctx.drawImage(maps[i-1],(j-off)*4,-1,4,2);
  const shade=ctx.createLinearGradient(-1,-.6,1,.6);
  shade.addColorStop(0,'#04061500');shade.addColorStop(.55,'#04061522');shade.addColorStop(1,'#040615ed');
  ctx.fillStyle=shade;ctx.fillRect(-1,-1,2,2);ctx.restore()
 }
 if(!i){ctx.strokeStyle='#ffdb9977';ctx.lineWidth=.10;ctx.beginPath();ctx.ellipse(0,0,1.73,.45,0,-.5,Math.PI+.5);ctx.stroke()}
 if(mz>=0)satellite()
 ctx.restore()})
 }
}
// Direct home / blue-planet leg. Its progress never indexes the price scene.
function blueRoute(u){
 return {...bluePass(u,[.32,.71]),first:[0,0,0],speed:Math.sin(Math.PI*u)**2,travel:2*smooth(u)};
}
const layers=document.querySelectorAll(".atmosphere i");
const atmospheres=[layers[0],layers[4],layers[1],layers[2],layers[3]];
// The stocks scene sits between Forex and the intermarket view.
function scenePath(p,skip){
 const lo=skip?skip.base:Math.floor(p),hi=skip?skip.end:Math.min(5,lo+1);
 const u=clamp(p-lo),e=smooth(u);
 const original=i=>i>2?i-1:i;
 if(lo===2||hi===2){
  const other=lo===2?hi:lo;
  const t=lo===2?1-u:u,fly=smooth(t);
  const path=route(original(other));
  for(const k of ['first','second','third','fourth']){
   const point=path[k];
   if(!point)continue;
   point[0]+=(point[0]>.5?1:-1)*fly*.86;
   point[2]*=(1+2*t)*(1-smooth(t/.7));
  }
  const aspect=innerWidth/innerHeight;
  const end=small()?[.83,.158,Math.min(.061,.093*aspect)]:
    [.5+Math.min(.30,530/innerWidth),.208,Math.min(.105,.071*aspect)];
  const bank=smooth((t-.22)/.78);
  path.ice=[.52+(end[0]-.52)*bank,.46+(end[1]-.46)*bank-.24*Math.sin(Math.PI*bank),end[2]*smooth(t/.25)*(1+1.25*Math.sin(Math.PI*bank)**2)/(1+17*(1-t)**3)];
  return {...path,cx:.5-.22*fly,cy:.5+.11*fly,travel:lo+(hi-lo)*e,speed:Math.sin(Math.PI*u)**2}
 }
 const a=original(lo),b=original(hi);
 const path=!skip||b-a<=1?route(a+(b-a)*u):b===4?journalRoute(u,a):b===3?fundRoute(u,a):blueRoute(u);
 path.travel=lo+(hi-lo)*e;
 return path;
}
function paint(){
 const flyingDirect=shortcut&&duration>0;
 const travelPos=flyingDirect?(pos-shortcut.base)/(shortcut.end-shortcut.base)+shortcut.base:pos;
 const path=scenePath(travelPos,flyingDirect?shortcut:null);
 const zoom=smooth(travelPos/.87);
 sky.style.transformOrigin=flyingDirect?'32% 71%':'72% 51%';
 sky.style.transform='scale('+ (1+zoom*2.8) +')';
 sky.style.opacity=1-smooth((travelPos-.12)/.66);
 document.body.classList.toggle('away',travelPos>=.79);
 sky.style.visibility=travelPos>=.79?'hidden':'visible';
 pages.forEach((page,i)=>{
 const d=flyingDirect?(i===shortcut.base||i===shortcut.end?Math.abs((i-shortcut.base)/(shortcut.end-shortcut.base)+shortcut.base-travelPos):1):Math.abs(i-pos);
 if(i){
  const layer=atmospheres[i-1],alpha=1-smooth(d/.55);
  layer.style.opacity=alpha;
  layer.style.visibility=alpha?'visible':'hidden';
  layer.style.animationPlayState=alpha?'running':'paused';
 }
 const opacity=1-smooth(d/(i?.20:.24));
 page.style.opacity=opacity;
 page.style.visibility=opacity>0?'visible':'hidden';
 page.inert=d>.06;
 });
 draw(travelPos,path);
}
function tick(now){
 if(!document.hidden){
 clock+=last?Math.min(.06,(now-last)/1000):0;
 if(duration){
 const v=clamp((now-start)/duration);
 pos=from+(target-from)*(.5-.5*Math.cos(Math.PI*v));
 if(v>=1){pos=target;duration=0;shortcut=false}
 }
 if(duration||last===0||from!==target){paint();if(!duration)from=target}
 else if(pos>0&&now-lastIdle>=32){draw(pos,scenePath(pos));lastIdle=now}
 }
 last=now;
 if(!reduce)requestAnimationFrame(tick)
}
function go(n,direct=false){
 if(n<0||n>=pages.length||n===target)return;
 const origin=Math.round(pos);
 history.replaceState(null,'','#'+pages[n].id);
 shortcut=Math.abs(n-origin)>1?{base:Math.min(n,origin),end:Math.max(n,origin)}:null;
 from=pos;target=n;start=performance.now();
 duration=reduce?0:direct||shortcut?1650:Math.max(480,Math.abs(n-pos)*2850);
 if(!duration)pos=target;
 if(direct)lock=performance.now()+150;
 document.querySelectorAll('nav a,aside a').forEach(a=>a.classList.toggle('on',a.hash===('#'+pages[target].id)));
 paint()
}
function step(dir){
 if(duration&&Math.sign(target-from)===dir)return;
 if(duration&&shortcut){go(dir<0?shortcut.base:shortcut.end,true);return}
 go(duration?(dir<0?Math.floor(pos):Math.ceil(pos)):target+dir)
}
function canScroll(el,dir){
 const a=el.closest('article');return a&&(dir>0?a.scrollTop+a.clientHeight<a.scrollHeight-1:a.scrollTop>1)
}
document.querySelectorAll('a[href^="#"]').forEach(a=>a.onclick=e=>{e.preventDefault();go(pages.indexOf($(a.hash)),!a.matches('.next'))});
let lastDir=0;
document.addEventListener('wheel',e=>{
 if(e.ctrlKey||!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
 const dir=Math.sign(e.deltaY);
 if(canScroll(e.target,dir))return;
 e.preventDefault();
 if(Math.abs(e.deltaY)<2)return;
 const now=performance.now(),ok=now>lock||dir!==lastDir;
 lock=now+150;
 if(ok&&Math.abs(e.deltaY)>=2){lastDir=dir;step(dir)}
},{passive:false});
let touch=null;
document.addEventListener('touchstart',e=>{
 const t=e.touches[0];touch=!e.target.closest('#plot,#rail')&&e.touches.length===1?[t.clientX,t.clientY,canScroll(e.target,1),canScroll(e.target,-1)]:null
},{passive:true});
document.addEventListener('touchend',e=>{
 if(!touch)return;
 const t=e.changedTouches[0],dy=touch[1]-t.clientY;
 if(Math.abs(dy)>Math.max(42,Math.abs(t.clientX-touch[0]))&&!touch[dy>0?2:3])step(Math.sign(dy));
 touch=null;
},{passive:true});
document.onkeydown=e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||e.repeat||e.target.matches('button,input,select,textarea'))return;
 if(['Home','End'].includes(e.key)){e.preventDefault();go(e.key==='Home'?0:pages.length-1,true);return}
 const d={ArrowDown:1,PageDown:1,ArrowUp:-1,PageUp:-1,' ':e.shiftKey?-1:1}[e.key];
 if(d){e.preventDefault();const a=pages[target].querySelector('article');if(a&&canScroll(a,d))a.scrollBy(0,d*a.clientHeight*.7);else step(d)}
};
window.addEventListener('resize',()=>{resize();paint()});
resize();document.querySelectorAll('a[href="#home"]').forEach(a=>a.classList.add('on'));tick(performance.now());
go(pages.findIndex(page=>'#'+page.id===location.hash),true);
})();
