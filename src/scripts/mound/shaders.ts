const HEAD = `#version 300 es
precision highp float;precision highp int;
const vec3 NIGHT=vec3(.051,.067,.075),ICE=vec3(.647,.831,.902);
vec3 unfold(vec2 e){vec3 v=vec3(e,1.-abs(e.x)-abs(e.y));if(v.z<0.)v.xy=(1.-abs(v.yx))*vec2(v.x<0.?-1.:1.,v.y<0.?-1.:1.);return normalize(v);}`;

/** Turns light into screen colour, then fades to the colour of the page when the journey ends. */
const FINISH = `
uniform float uExposure,uReveal;
vec3 develop(vec3 c){c*=uExposure;c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);return pow(clamp(c,0.,1.),vec3(1./2.2));}
vec3 finish(vec3 c){return mix(NIGHT,c,uReveal);}`;

const SKY = `
uniform vec3 uSun,uSunColour;
vec3 skyLight(vec3 d){float up=max(d.y,0.),near=max(0.,dot(normalize(vec3(d.x,0.,d.z)+1e-5),normalize(vec3(uSun.x,0.,uSun.z))));
 return mix(vec3(.40,.36,.36),vec3(.15,.20,.29),pow(up,.45))+vec3(.75,.42,.19)*pow(near,3.)*exp(-up*5.);}
vec3 haze(vec3 d){return skyLight(vec3(d.x,.02,d.z))*.42;}`;

/** Rings that spread from a tap, and the trail of contour lines they leave for a moment. */
const WAVES = `
uniform float uTime;uniform int uTapCount;uniform vec4 uTaps[4];uniform float uStrength[4];
vec2 waves(vec3 p){vec2 sum=vec2(0.);for(int i=0;i<uTapCount;i++){float age=uTime-uTaps[i].w;if(age<0.||age>6.)continue;float d=distance(p,uTaps[i].xyz),b=d-age*.95;
 sum+=uStrength[i]*vec2(exp(-b*b/.0081),smoothstep(.03,-.05,b)*exp(b*2.6)*smoothstep(.75,1.,uStrength[i]))*exp(-d*.7-age*.35);}return sum;}`;

export const SOLID_VERTEX = `${HEAD}
layout(location=0) in vec3 aPlace;layout(location=1) in vec2 aKind;layout(location=2) in vec4 aTurn;layout(location=3) in vec4 aLight;layout(location=4) in vec3 aMore;
uniform mat4 uCamera;uniform vec4 uBox;
out vec3 vPlace,vNormal,vFrom,vGlow,vMore;out vec2 vSun;flat out int vKind;
void main(){vPlace=uBox.xyz+aPlace*uBox.w;vKind=int(aKind.x*255.+.5);vNormal=unfold(aTurn.xy);vFrom=unfold(aTurn.zw);vGlow=aLight.rgb;vSun=vec2(aLight.a,aKind.y);vMore=aMore;gl_Position=uCamera*vec4(vPlace,1.);}`;

export const SOLID_FRAGMENT = `${HEAD}
in vec3 vPlace,vNormal,vFrom,vGlow,vMore;in vec2 vSun;flat in int vKind;out vec4 colour;
uniform vec3 uEye,uLampAt[3],uLampColour[3];uniform float uGlowMax,uHead,uClip;uniform sampler2D uSoil,uRelief;
${FINISH}${SKY}${WAVES}
// Projects the soil texture from the two sides that face the surface best.
void soil(vec3 p,vec3 n,float size,out vec3 tone,out vec3 bend,out float open){
 vec3 q=p/size,dx=dFdx(q),dy=dFdy(q),a=abs(n);ivec3 ma=(a.x>a.y&&a.x>a.z)?ivec3(0,1,2):(a.y>a.z)?ivec3(1,2,0):ivec3(2,0,1),mi=(a.x<a.y&&a.x<a.z)?ivec3(0,1,2):(a.y<a.z)?ivec3(1,2,0):ivec3(2,0,1),me=ivec3(3)-mi-ma;
 vec2 w=vec2(a[ma.x],a[me.x]);w=clamp((w-.5773)/(1.-.5773),0.,1.);w=pow(w,vec2(.7))+vec2(1e-4,0.);w/=w.x+w.y;
 vec2 u=vec2(q[ma.y],q[ma.z]),v=vec2(q[me.y],q[me.z])+.37,ux=vec2(dx[ma.y],dx[ma.z]),uy=vec2(dy[ma.y],dy[ma.z]),vx=vec2(dx[me.y],dx[me.z]),vy=vec2(dy[me.y],dy[me.z]);
 vec3 c=textureGrad(uSoil,u,ux,uy).rgb*w.x+textureGrad(uSoil,v,vx,vy).rgb*w.y,r=textureGrad(uRelief,u,ux,uy).rgb,s=textureGrad(uRelief,v,vx,vy).rgb;
 tone=c*c*3.3;open=r.b*w.x+s.b*w.y;bend=vec3(0.);bend[ma.y]+=(r.r*2.-1.)*w.x;bend[ma.z]+=(r.g*2.-1.)*w.x;bend[me.y]+=(s.r*2.-1.)*w.y;bend[me.z]+=(s.g*2.-1.)*w.y;}
float contour(float h,float width){float d=abs(fract(h-.5)-.5)/max(fwidth(h),1e-4);return 1.-smoothstep(width-.5,width+.7,d);}
void main(){
 if(vPlace.y<uClip)discard;
 vec3 N=normalize(vNormal),toEye=uEye-vPlace;float range=length(toEye);vec3 V=toEye/range;
 float sun=vSun.x,tint=vSun.y,open=vMore.x,inner=vMore.y,sketch=vMore.z;vec3 base,D=N;float shine=.0,rough=22.,cover=1.;
 if(vKind<2||vKind==9){
  // Outside: weathered crust. Inside: finer pellets. The two are blended only where they meet.
  float cave=smoothstep(.05,.40,inner),close=smoothstep(4.5,1.2,range);vec3 t1=vec3(0.),t2=vec3(0.),b1=vec3(0.),b2=vec3(0.);float o1=0.,o2=0.;vec3 t,b;float o;
  if(cave<1.){float k=1.-cave;soil(vPlace,N,.55,t,b,o);t1+=t*k;b1+=b*.70*k;o1+=o*k;soil(vPlace+3.1,N,.125,t,b,o);t2+=mix(vec3(1.),t,close)*k;b2+=b*close*k;o2+=mix(1.,o,close)*k;}
  if(cave>0.){soil(vPlace,N,.085,t,b,o);t1+=t*cave;b1+=b*.88*cave;o1+=o*cave;soil(vPlace+3.1,N,.36,t,b,o);t2+=mix(vec3(1.),t,.55)*cave;b2+=b*.45*cave;o2+=mix(1.,o,.4)*cave;}
  D=normalize(N+b1+b2*.8);cover=o1*mix(1.,o2,.8);
  base=mix(vec3(.385,.240,.152),vec3(.312,.202,.138),inner)*mix(vec3(1.),t1,mix(.62,.78,inner))*t2;
  base*=mix(mix(vec3(.72,.66,.62),vec3(1.32,1.34,1.36),tint),mix(vec3(.70,.66,.64),vec3(1.28,1.25,1.20),tint),inner);
  if(vKind==9)base=vec3(.30,.26,.22)*t1;shine=mix(.02,.16,inner);
 }else if(vKind==2){vec3 t,b;float o;soil(vPlace,N,.07,t,b,o);D=normalize(N+b*.55);cover=mix(1.,o,.7);base=mix(vec3(.47,.34,.20),vec3(.62,.52,.36),tint)*mix(vec3(1.),t,.7);shine=.05;}
 else if(vKind==3){base=vec3(.86,.84,.76);shine=.25;rough=40.;}
 else if(vKind==4){base=vec3(.62,.42,.16);shine=1.6;rough=70.;}
 else if(vKind==5){base=vec3(.74,.72,.67);shine=.20;rough=30.;}
 else if(vKind==6){base=vec3(.46,.035,.025);shine=.5;rough=50.;}
 else if(vKind==7){base=vec3(.022,.022,.024);shine=.35;rough=40.;}
 else if(vKind==8){base=vec3(.40,.42,.43);shine=.3;rough=34.;}
 else{base=vec3(.05,.09,.16);shine=.3;rough=34.;}
 vec3 glow=vGlow*vGlow*uGlowMax,F=normalize(vFrom);
 float lean=(.45+.75*max(dot(D,F),0.))/(.45+.75*max(dot(N,F),0.));
 vec3 light=glow*mix(1.,lean,.85)*cover+uSunColour*sun*max(dot(D,uSun),0.)*smoothstep(-.02,.12,dot(N,uSun))*mix(.72,1.,cover);
 // A small lamp carried with the camera.
 vec3 H=uEye+vec3(.02,.035,0.)-vPlace;float h2=dot(H,H);vec3 L=H/sqrt(h2);float head=uHead/(h2+.012)*mix(open,1.,.25)*cover;
 light+=vec3(1.,.80,.58)*head*max(dot(D,L),0.);
 vec3 c=base*light;
 // Damp soil, metal and glaze catch the lamps.
 float s=shine*mix(.3,1.,cover);c+=vec3(1.,.82,.62)*head*s*pow(max(dot(D,normalize(L+V)),0.),rough)*.9;
 for(int i=0;i<3;i++){vec3 l=uLampAt[i]-vPlace;float d2=dot(l,l);l/=sqrt(d2);c+=uLampColour[i]/(d2+.004)*s*open*pow(max(dot(D,normalize(l+V)),0.),rough)*.8;}
 c+=uSunColour*sun*s*.25*pow(max(dot(D,normalize(uSun+V)),0.),rough);
 if(vKind==4)c+=base*glow*.6*pow(1.-max(dot(D,V),0.),2.);
 float far=1.-exp(-max(range-4.,0.)*.085);c=mix(c,haze(-V),far*(1.-inner));
 vec3 o=develop(c);
 // A tap draws contour lines for a moment as the ring passes.
 if(uTapCount>0){vec2 w=waves(vPlace);float lines=contour(vPlace.y*22.+w.x*.8,.55)*.75+contour(vPlace.y*4.4+w.x*.16,1.1)*.8;
 o=mix(o,NIGHT*1.4+ICE*lines,clamp(w.y*1.25,0.,.86));o+=ICE*w.x*.75;}
 // Past the last finished chamber there is only a drawing.
 if(sketch>.001){float a=contour(vPlace.y*62.,.5)*.34+contour(vPlace.y*12.4,1.)*.5,rim=pow(1.-max(dot(N,V),0.),2.2),fade=exp(-range*2.2);
  vec3 plan=NIGHT*1.15+ICE*(a*(.35+.65*fade)+rim*.16);float edge=smoothstep(.42,.5,sketch)*smoothstep(.62,.5,sketch);o=mix(o,plan,smoothstep(.40,.56,sketch))+ICE*edge*.55;}
 colour=vec4(finish(o),1.);}`;

/** Writes the distance to the nearest surface, to find what was tapped. */
export const PICK_FRAGMENT = `${HEAD}
in vec3 vPlace;out vec4 colour;uniform vec3 uEye;
void main(){float d=clamp(distance(uEye,vPlace)/16.,0.,.9999);vec3 e=fract(d*vec3(1.,255.,65025.));colour=vec4(e.x-e.y/255.,e.y-e.z/255.,e.z,1.);}`;

export const SKY_VERTEX = `${HEAD}
out vec2 vScreen;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vScreen=p*2.-1.;gl_Position=vec4(vScreen,.99999,1.);}`;
/** Clear at the top, so that the name behind the canvas shows through. Haze and a line of trees gather at the horizon. */
export const SKY_FRAGMENT = `${HEAD}
in vec2 vScreen;out vec4 colour;uniform vec3 uRight,uUp,uForward;uniform vec4 uLens;
${FINISH}${SKY}
float h1(float n){return fract(sin(n*127.1)*43758.5453);}float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}
void main(){vec2 q=(vScreen-uLens.zw)*uLens.xy;vec3 d=normalize(uForward+uRight*q.x+uUp*q.y);float az=atan(d.x,-d.z),up=d.y;
 vec3 air=develop(skyLight(d)*.55);float veil=exp(-max(up,0.)*13.);
 float far=.012+.014*n1(az*9.)+.008*n1(az*31.)+.004*n1(az*90.),near=.004+.040*pow(n1(az*5.+7.),2.2)+.013*n1(az*24.)+.007*n1(az*77.)+.004*n1(az*210.);
 float a=clamp(veil*.95,0.,1.);vec3 c=air*a;
 float e=fwidth(up)+.0008,f=1.-smoothstep(far-e,far+e,up),g=1.-smoothstep(near-e,near+e,up);
 c=mix(c,develop(haze(d)*.72),f);a=mix(a,1.,f);c=mix(c,develop(haze(d)*.30),g);a=mix(a,1.,g);
 colour=vec4(c,a)*uReveal;}`;

export const GRASS_VERTEX = `${HEAD}
layout(location=0) in vec3 aRoot;layout(location=1) in vec4 aForm;layout(location=2) in vec4 aTone;
uniform mat4 uCamera;uniform vec3 uEye;uniform float uTime,uPixel;out vec3 vColour;out vec3 vPlace;
uniform vec3 uSunG,uSunColourG;uniform float uGlowMax;
void main(){int row=gl_VertexID>>1;float t=float(row)/5.,side=float(gl_VertexID&1)*2.-1.;
 float height=aForm.x*.7,width=aForm.y*.02,yaw=aForm.z*6.28318,bend=aForm.w*1.8;vec3 root=aRoot*vec3(32.,2.,32.)-vec3(16.,1.,16.);
 float sway=(sin(uTime*1.1+root.x*2.3+root.z*1.7)+.5*sin(uTime*2.3+root.x*5.))*.05*t*(bend<1.4?1.:0.);float a=bend*t+sway;
 vec3 lean=vec3(sin(yaw),0.,cos(yaw)),p=root+lean*(height*t*sin(a))+vec3(0.,height*t*cos(a),0.),across=normalize(vec3(cos(yaw),0.,-sin(yaw)));
 float away=distance(uEye,p);width=max(width*pow(1.-t*.94,.7),away*uPixel*.55*(1.-t*.6));p+=across*side*width;
 vec3 n=normalize(cross(across,normalize(lean*sin(a)+vec3(0.,cos(a),0.)))+across*side*.45),V=normalize(uEye-p);if(dot(n,V)<0.)n=-n;
 vec3 straw=mix(vec3(.175,.165,.062),vec3(.56,.42,.235),smoothstep(.05,.45,aTone.x))*mix(.8,1.25,aTone.x);straw=mix(straw*.55,straw,t);
 float hit=abs(dot(n,uSunG)),through=pow(max(dot(-V,uSunG),0.),4.);float glow=aTone.z*aTone.z*uGlowMax;
 vColour=straw*(uSunColourG*aTone.y*(hit*.62+.10+through*1.3)+vec3(.92,1.,1.1)*glow*mix(.35,1.,t));vPlace=p;gl_Position=uCamera*vec4(p,1.);}`;
export const GRASS_FRAGMENT = `${HEAD}
in vec3 vColour,vPlace;out vec4 colour;uniform vec3 uEye;
${FINISH}${SKY}
void main(){vec3 V=vPlace-uEye;float r=length(V);colour=vec4(finish(develop(mix(vColour,haze(V/r),1.-exp(-max(r-4.,0.)*.085)))),1.);}`;

export const TERMITE_VERTEX = `${HEAD}
layout(location=0) in vec3 aPlace;layout(location=1) in vec2 aTurn;layout(location=2) in vec2 aPart;
layout(location=3) in vec4 iPlace;layout(location=4) in vec3 iUp;layout(location=5) in vec3 iAhead;
uniform mat4 uCamera;out vec3 vPlace,vNormal;out float vPart;
void main(){vec3 p=aPlace*.005*1.5,n=unfold(aTurn);if(aPart.y>.1){float step=sin(iPlace.w+(aPart.y>.75?0.:3.1416));float reach=clamp(abs(p.x)/.0026,0.,1.);p.z+=step*.00085*reach;p.y+=max(0.,cos(iPlace.w+(aPart.y>.75?0.:3.1416)))*.0005*reach;}
 p.x+=sin(iPlace.w*.5)*.0002*smoothstep(.002,-.003,p.z);
 vec3 side=normalize(cross(iUp,iAhead));mat3 turn=mat3(side,iUp,iAhead);vPlace=iPlace.xyz+turn*p;vNormal=turn*n;vPart=aPart.x;gl_Position=uCamera*vec4(vPlace,1.);}`;
export const TERMITE_FRAGMENT = `${HEAD}
in vec3 vPlace,vNormal;in float vPart;out vec4 colour;uniform vec3 uEye,uLampAt[3],uLampColour[3];uniform float uHead,uDay,uClip;
${FINISH}${SKY}
void main(){if(vPlace.y<uClip)discard;vec3 N=normalize(vNormal),V=normalize(uEye-vPlace),base=vPart<.1?vec3(.50,.215,.055):vPart<.3?vec3(.52,.33,.16):vPart<.6?vec3(.66,.54,.40):vec3(.56,.33,.13);
 vec3 light=vec3(.10,.075,.055)+uSunColour*uDay*max(dot(N,uSun),0.)*.8+vec3(.2,.22,.27)*uDay;vec3 H=uEye+vec3(.02,.035,0.)-vPlace;float h2=dot(H,H);vec3 L=H/sqrt(h2);
 float gloss=pow(max(dot(N,normalize(L+V)),0.),38.);light+=vec3(1.,.8,.58)*uHead/(h2+.012)*max(dot(N,L)*.8+.2,0.);vec3 c=base*light+vec3(1.,.85,.68)*uHead/(h2+.012)*gloss*.35;
 for(int i=0;i<3;i++){vec3 l=uLampAt[i]-vPlace;float d2=dot(l,l);l/=sqrt(d2);c+=uLampColour[i]/(d2+.006)*(base*max(dot(N,l)*.75+.25,0.)+.3*pow(max(dot(N,normalize(l+V)),0.),38.));}
 colour=vec4(finish(develop(c)),1.);}`;

export const WATER_VERTEX = `${HEAD}
uniform mat4 uCamera;uniform vec3 uCentre;out vec3 vPlace;
void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vPlace=uCentre+vec3(p.x*.34,0.,p.y*.34);gl_Position=uCamera*vec4(vPlace,1.);}`;
export const WATER_FRAGMENT = `${HEAD}
in vec3 vPlace;out vec4 colour;uniform vec3 uEye,uCentre;uniform vec2 uScreen;uniform float uTime;uniform vec3 uRipples[4];uniform sampler2D uMirror;
${FINISH}
// Each ripple is where a drop fell, and when. The same drops make the sound.
vec2 ripple(vec2 p){vec2 g=vec2(0.);for(int i=0;i<4;i++){float age=uTime-uRipples[i].z;if(age<0.||age>5.)continue;
  vec2 d=p-uRipples[i].xy;float r=length(d)+1e-4,b=r-age*.055;g+=d/r*cos(b*330.)*exp(-b*b*2600.)*exp(-age*.9)*1.25;}
 g+=.05*vec2(sin(p.x*90.+uTime*.7)+sin(p.y*63.-uTime*.5),sin(p.y*84.+uTime*.6)+sin(p.x*57.+uTime*.8));return g;}
void main(){vec2 g=ripple(vPlace.xz);vec3 N=normalize(vec3(-g.x*.10,1.,-g.y*.10)),V=normalize(uEye-vPlace);float f=.035+.965*pow(1.-max(dot(N,V),0.),4.2);
 vec3 mirror=texture(uMirror,gl_FragCoord.xy/uScreen+N.xz*.35).rgb;vec3 deep=finish(vec3(.030,.052,.056));float a=mix(.80,1.,f);colour=vec4(mix(deep,mirror,clamp(.20+f*2.1,0.,1.)),1.)*a;}`;

/** aData: size, kind (0 dust in the sun, 1 dust in a lamp) and a random value. */
export const DUST_VERTEX = `${HEAD}
layout(location=0) in vec3 aPlace;layout(location=1) in vec3 aData;uniform mat4 uCamera;uniform float uTime,uPixels;out float vStrength;
void main(){vec3 p=aPlace+vec3(sin(uTime*.21+aData.z*40.),sin(uTime*.17+aData.z*70.),cos(uTime*.13+aData.z*90.))*(aData.y>.5?.022:.16);gl_Position=uCamera*vec4(p,1.);float w=gl_Position.w;
 float size=aData.x*uPixels/max(w,.02);gl_PointSize=clamp(size,1.,14.);vStrength=min(1.,size)*(aData.y>.5?smoothstep(.02,.10,w)*smoothstep(.9,.2,w)*.42:.26);}`;
export const DUST_FRAGMENT = `${HEAD}
in float vStrength;out vec4 colour;uniform float uReveal;
void main(){float a=(1.-smoothstep(.1,1.,length(gl_PointCoord-.5)*2.))*vStrength*uReveal;if(a<.01)discard;colour=vec4(vec3(1.,.82,.58)*a,a*.4);}`;

export const LINE_VERTEX = `${HEAD}
layout(location=0) in vec4 aPlace;uniform mat4 uCamera;uniform vec3 uCentre;uniform float uTurn;out float vAlong;
void main(){float s=sin(uTurn),c=cos(uTurn);vec3 p=aPlace.xyz;p=vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c);float a=.50,ca=cos(a),sa=sin(a);p=vec3(p.x*ca-p.y*sa,p.x*sa+p.y*ca,p.z);vAlong=aPlace.w;gl_Position=uCamera*vec4(uCentre+p,1.);}`;
export const LINE_FRAGMENT = `${HEAD}
in float vAlong;out vec4 colour;uniform float uStrengthL;
void main(){if(fract(vAlong*150.)>.62)discard;colour=vec4(ICE*uStrengthL,uStrengthL);}`;
