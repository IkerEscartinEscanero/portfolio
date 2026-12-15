/* ---------- shaders ---------- */
export const FLOWER_VS = /* glsl */`
uniform float uTime,uProj,uDisperse,uAspect,uIntro,uTree,uMirror,uDim,uCover;
uniform vec2 uMouse;
uniform vec3 uCam;
attribute vec3 aColor;
attribute vec4 aData;   // size, phase, type (0 flower / 1 leaf), random
attribute vec3 aDir;
attribute vec3 aTree;   // destination in the tree
varying vec3 vColor;
varying float vAlpha,vType,vGlow,vRot,vDisp,vTr;
void main(){
  vec3 p=position;
  float type=aData.z, rnd=aData.w, ph=aData.y;
  vec3 q=p;
  // gentle sway
  q.x+=sin(uTime*.7+ph*40.)*.07*(1.-type*.5);
  q.z+=cos(uTime*.6+ph*31.)*.07*(1.-type*.5);
  // dispersal into floating particles
  vec3 disp=aDir*(3.+rnd*9.)+vec3(0.,1.+rnd*3.,0.)
           +vec3(sin(uTime*.5+ph*30.),cos(uTime*.4+rnd*30.),sin(uTime*.35+ph*17.))*(.8+rnd);
  q+=disp*uDisperse;
  // valley -> tree: staggered per point, spiral swirl around the trunk axis, strongest half-way
  float e=sstep0(0.,1.,clamp((uTree-rnd*.25)/.75,0.,1.));
  vec3 tq=aTree+vec3(sin(uTime*.6+ph*40.),cos(uTime*.5+rnd*30.),sin(uTime*.45+ph*23.))*.06;
  float sw=sin(e*3.14159);
  q=mix(q,tq,e);
  float ang=sw*(1.8+rnd*1.4), ca=cos(ang), sa=sin(ang);
  q.xz=mat2(ca,sa,-sa,ca)*q.xz;
  q.y+=sw*(2.+rnd*7.);
  q.y*=1.-2.*uMirror; // reflection copy: flipped over the water plane (y=0)
  // growth with distance to camera: flowers bloom close, leaves grow in further back
  float dc=distance(mix(p,aTree,e),uCam);
  float g=type<.5 ? 1.-sstep0(10.,42.,dc) : 1.-sstep0(24.,80.,dc);
  float sc=type<.5 ? mix(.12,1.,g) : g;
  sc=mix(sc,max(sc,.45),uDisperse);
  sc=mix(sc,type<.5?.75:.6,e); // tree: crown points a bit bigger so they read as foliage
  sc*=uIntro;
  vec4 mv=modelViewMatrix*vec4(q,1.);
  float depth=-mv.z;
  vec4 clip=projectionMatrix*mv;
  // screen-space mouse push
  vec2 ndc=clip.xy/clip.w;
  vec2 d=ndc-uMouse; d.x*=uAspect;
  float dist=length(d);
  float f=exp(-dist*dist*7.)*(1.-uTree); // en el árbol el ratón no empuja
  vec2 push=normalize(d+vec2(1e-5))*f*.12; push.x/=uAspect;
  ndc+=push;
  clip.xy=ndc*clip.w;
  gl_Position=clip;
  float glow=exp(-dist*dist*16.)*(1.-uTree);
  float size=aData.x*sc*mix(1.,.4,uDisperse)*(1.+glow*.3);
  gl_PointSize=depth<.5?0.:min(size*uProj/depth,320.);
  float fogA=1.-sstep0(type<.5?40.:48., type<.5?86.:100., depth);
  float near=sstep0(.5,2.6,depth)*mix(.3,1.,sstep0(2.,16.,depth));
  vAlpha=fogA*near*(type<.5?.55:.16)*mix(1.,.3,sstep0(14.,55.,depth));
  float td=mix(.7,.34,sstep0(5.,13.,aTree.y)); // la copa acumula muchos puntos: menos opacidad cuanto más arriba, para que no se funda en blanco
  vAlpha=mix(vAlpha,near*(type<.5?.3:.38)*mix(1.,td,uDim),e)*mix(1.,.22,uMirror);
  vAlpha*=1.-uCover*(1.-e); // portada: flores más tenues para que se lea el texto (uCover baja a 0 al entrar al árbol)
  // tree palette: cyan-blue wood, blue-violet crown
  vec3 tc=type<.5 ? mix(vec3(.3,.4,1.),vec3(.62,.36,1.),rnd) : mix(vec3(.22,.62,1.),vec3(.36,.46,1.),rnd);
  vColor=mix(aColor,tc,e)*(1.+glow*.55);
  vType=type; vGlow=glow; vDisp=uDisperse; vTr=e*uDim;
  vRot=ph*6.2831+uTime*.2*(rnd-.5);
}`.replace('void main(){', 'float sstep0(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}\nvoid main(){');

export const FLOWER_FS = /* glsl */`
varying vec3 vColor;
varying float vAlpha,vType,vGlow,vRot,vDisp,vTr;
void main(){
  vec2 uv=gl_PointCoord*2.-1.;
  float c=cos(vRot),s=sin(vRot);
  vec2 u=mat2(c,-s,s,c)*uv;
  float r=length(u), a=atan(u.y,u.x);
  // flower: five petals + hot core
  float edge=(.6+.4*cos(a*5.))*.95;
  float fl=smoothstep(edge,edge-.3,r);
  float core=exp(-r*r*16.);
  vec3 fcol=vColor*(.55+.6*(1.-r))+vec3(1.,.88,.65)*core*.9*(1.-.85*vTr); // en el árbol casi sin núcleo cálido: si no, suma y se funde en blanco
  // leaf: soft elongated blade
  float lf=smoothstep(1.,.3,length(vec2(u.x*1.9,u.y*.85)));
  vec3 lcol=vColor*.8;
  // dispersed particle: round glowing orb
  float pr=exp(-r*r*5.);
  vec3 pcol=vColor*1.25+vec3(.25)*core;
  vec3 col=mix(vType<.5?fcol:lcol,pcol,vDisp);
  float al=mix(vType<.5?fl:lf,pr,vDisp)*vAlpha;
  if(al<.004) discard;
  gl_FragColor=vec4(col,al);
}`;

export const DUST_VS = /* glsl */`
uniform vec3 uCam,uBox; uniform float uTime,uProj;
attribute float aS;
varying float vA;
void main(){
  vec3 p=position+vec3(sin(uTime*.1+aS*50.),uTime*.12*(.3+aS),cos(uTime*.12+aS*30.));
  p=mod(p-uCam+uBox*.5,uBox)-uBox*.5+uCam;
  vec4 mv=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*mv;
  float depth=-mv.z;
  gl_PointSize=depth<.3?0.:clamp((.05+.09*aS)*uProj/depth,1.,22.);
  vA=(.25+.5*aS)*(.6+.4*sin(uTime*(.8+aS*2.)+aS*90.))*smoothstep(.3,2.,depth)*(1.-smoothstep(30.,48.,depth));
}`;
export const DUST_FS = /* glsl */`
varying float vA;
void main(){ vec2 u=gl_PointCoord*2.-1.; float a=exp(-dot(u,u)*4.)*vA; if(a<.004)discard; gl_FragColor=vec4(.7,.88,1.,a); }`;

export const SKY_VS = `varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
export const SKY_FS = /* glsl */`
varying vec3 vD;
float h(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
void main(){
  float y=vD.y;
  vec3 top=vec3(.012,.018,.055), mid=vec3(.03,.06,.12), hor=vec3(.07,.11,.17);
  vec3 col=mix(hor,mid,smoothstep(0.,.3,y)); col=mix(col,top,smoothstep(.25,.9,y));
  col=mix(col,vec3(.015,.025,.04),smoothstep(0.,-.25,y));
  // sparse stars
  vec3 sp=floor(vD*220.); float s=h(sp);
  float star=step(.9965,s)*smoothstep(.0,.35,y)*(.4+.6*h(sp+3.));
  col+=vec3(.8,.9,1.)*star*.8;
  gl_FragColor=vec4(col,1.);
}`;

export const RAY_VS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
export const RAY_FS = /* glsl */`
varying vec2 vUv; uniform float uOp,uTime,uSeed;
void main(){
  float x=1.-abs(vUv.x*2.-1.);
  float a=pow(x,2.2)*pow(vUv.y,1.6)*(1.-smoothstep(.85,1.,vUv.y)*0.)*uOp;
  a*=.75+.25*sin(uTime*.35+uSeed*10.);
  gl_FragColor=vec4(.45,.72,1.,a);
}`;

export const POST_FS = /* glsl */`
uniform sampler2D tDiffuse; uniform float uTime,uVig,uSplit; uniform vec2 uRes;
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){
  vec2 dir=vUv-.5; float d=length(dir);
  float sp=(.0011+uSplit*.0042)*(.35+d*2.2);
  vec3 col;
  col.r=texture2D(tDiffuse,vUv+dir*sp).r;
  col.g=texture2D(tDiffuse,vUv).g;
  col.b=texture2D(tDiffuse,vUv-dir*sp).b;
  col+=(hash(vUv*uRes+fract(uTime)*91.)-.5)*.03;
  float nd=d*1.414;
  float v=1.-smoothstep(.5-uVig*.2,1.08-uVig*.18,nd);
  col=1.-exp(-col*1.5); // soft tone-map so additive overlap never clips to white
  col*=mix(.22,1.,v);
  gl_FragColor=vec4(col,1.);
}`;
