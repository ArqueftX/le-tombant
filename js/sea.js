// L'eau : lumière, brouillard sous-marin, caustiques, surface, ciel, image finale.
import * as THREE from '../lib/three.module.min.js';
import { noiseTexture } from './geo.js';

const V3 = (...a) => new THREE.Vector3(...a), u = (value) => ({ value });
export const U = {
  uTime: u(0), uWaterY: u(0), uTorch: u(0), uNight: u(0), uOut: u(0), uSil: u(0), uExpo: u(1),
  uSunDir: u(V3(0, 1, 0)), uSunRefr: u(V3(0, 1, 0)), uSunCol: u(V3(1, 1, 1)), uAmb: u(V3(1, 1, 1)),
  uSkyTop: u(V3(0, 0, 1)), uSkyHor: u(V3(1, 1, 1)), uCloud: u(V3(1, 1, 1)), uWater: u(V3(0, 0.3, 0.4)),
  // Absorption : le rouge disparaît d'abord, le bleu en dernier. D'où l'intérêt de la lampe.
  uKd: u(V3(0.047, 0.0185, 0.0125)), uKc: u(V3(0.078, 0.041, 0.035)),
  uTorchDir: u(V3(0, 0, -1)), uPlayer: u(V3(0, 0, 0)),
  uCaust: u(null), uNoise: u(null), uOmbA: u(null), uOmbB: u(null), uOmbMA: u(new THREE.Matrix4()), uOmbMB: u(new THREE.Matrix4()), uOmb: u(1), uFete: u(new THREE.Vector4(0, 0, 0, 0)), uSillage: u(new THREE.Vector4(0, 0, 0, 0)), uGene: u(1), uOnde: u(new THREE.Vector4(0, 0, 0, -1)), uFeux: u([0, 1, 2, 3].map(() => new THREE.Vector4(0, 999, 0, 0))), uHMap: u(null), uHBox: u(new THREE.Vector4(-320, -320, 640, 640)),
  // tempête : force (0..1), hauteur des grandes vagues (m), dérive des nuages, éclair (direction, force), écume autour de ce qui sort de l'eau
  uCoque: u(1), uOrage: u(0), uGros: u(0), uNuage: u(0), uEclair: u(new THREE.Vector4(0, 1, 0, 0)), uRemous: u(Array.from({ length: 9 }, () => new THREE.Vector4(0, 0, 0, 0))), uBosse: u(new THREE.Vector4(0, 0, 9, 0)), uAnneau: u(new THREE.Vector4(0, 0, 0, 0)),
};
// Sur téléphone, on garde les mêmes images avec moins de calculs par point.
export const MINI = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
// Trains de la grosse houle : nombre d'onde (x, z), vitesse, part de la hauteur.
const GROS = [[1.9, 52, 1], [2.55, 33, 0.5], [1.15, 21, 0.26]].map(([a, L, h]) => { const k = 6.28318 / L; return [Math.cos(a) * k, Math.sin(a) * k, Math.sqrt(9.8 * k) * 0.8, h]; });
export const HEAD = /* glsl */ `${MINI ? '#define LEGER\n' : ''}
precision highp float;
uniform float uTime,uWaterY,uTorch,uNight,uOut,uSil;
uniform vec3 uSunDir,uSunRefr,uSunCol,uAmb,uSkyTop,uSkyHor,uCloud,uWater,uKd,uKc,uTorchDir,uPlayer;
uniform vec4 uHBox,uFete,uFeux[4],uSillage,uOnde,uEclair,uBosse,uAnneau; uniform float uGene,uOrage,uGros,uNuage,uCoque;
uniform sampler2D uCaust,uNoise,uHMap;
uniform sampler2D t_planche,t_planche_r,t_tresse,t_tresse_r,t_chaume,t_chaume_r,t_ecorce,t_ecorce_r,t_metal,t_metal_r,t_herbe,t_herbe_r,t_feuille,t_feuille_r,t_toile_r,t_palme;
uniform sampler2D t_roche,t_sable,t_polype,t_meandre,t_eponge,t_ecaille,t_peau,t_bois,t_croute,t_croute_r;
float ground(vec2 p){ return texture2D(uHMap,(p-uHBox.xy)/uHBox.zw).r; }
float hash(float n){ return fract(sin(n*127.1)*43758.5453); }
// Les grandes vagues de tempête : trois trains, xy = pente, z = hauteur. Elles s'éteignent avant le récif.
vec3 houle(vec2 p){ if(uGros<.01) return vec3(0.); vec3 r=vec3(0.);
  ${[0, 1, 2].map((i) => `{ float x=dot(p,vec2(${GROS[i][0].toFixed(5)},${GROS[i][1].toFixed(5)}))+uTime*${GROS[i][2].toFixed(5)},w=exp(sin(x)-1.)*${GROS[i][3].toFixed(3)}; r+=vec3(vec2(${GROS[i][0].toFixed(5)},${GROS[i][1].toFixed(5)})*w*cos(x),w-${(0.466 * GROS[i][3]).toFixed(5)}); }`).join(' ')}
  r*=uGros*1.2*smoothstep(-95.,10.,p.y);
  if(abs(uBosse.w)>.004){ vec2 d=p-uBosse.xy; float k=1./(uBosse.z*uBosse.z),e=uBosse.w*exp(-dot(d,d)*k); r+=vec3(-2.*k*e*d,e); } // l'eau que la bête soulève en montant
  if(uAnneau.w>.004){ vec2 d=p-uAnneau.xy; float l=length(d)+1e-3,x=(l-uAnneau.z)/2.6,e=uAnneau.w*exp(-x*x); r+=vec3(-.769*x*e*d/l,e); } // la vague ronde d'une chute
  return r; }
`;
// Même calcul que waveHeight() plus bas : la houle vue et la houle sentie sont la même.
export const WAVE = /* glsl */ `
#define AMP .95
vec3 wave(vec2 p,int n,float fp){ // xy = pente, z = hauteur ; fp : taille d'un pixel sur l'eau, on efface les rides plus fines
  float a=1.,f=.105,s=0.,h=0.,an=.35; vec2 g=vec2(0.);
  for(int i=0;i<24;i++){ if(i>=n) break;
    vec2 d=vec2(cos(an),sin(an)); float x=dot(d,p)*f+uTime*sqrt(9.8*f)*.72;
    float w=exp(sin(x)-1.); float e=f*fp; e=exp(-e*e*.9); h+=w*a; g+=d*(w*cos(x)*f*a*e); s+=a; a*=.79; f*=1.31; an+=2.39996; }
  return vec3(g/s*AMP,(h/s-.466)*AMP)+houle(p);
}
// Les rides pour l'image seulement : même houle, puis un clapot plus creusé, tordu par les vagues qui le portent.
vec3 rides(vec2 p,int n,float fp){
  float a=1.,f=.105,s=0.,h=0.,an=.35; vec2 g=vec2(0.);
  for(int i=0;i<24;i++){ if(i>=n) break;
    vec2 d=vec2(cos(an),sin(an)); float j=float(i),x=dot(d,p)*f+uTime*sqrt(9.8*f)*.72+(i>8?j*j*1.7:0.);
    float w=exp(sin(x)-1.),k=w*cos(x),e=f*fp; e=exp(-e*e*.9); h+=w*a; g+=d*(k*f*a*e*(1.+2.6*smoothstep(3.,11.,j)*smoothstep(25.,15.,j))); s+=a; if(i>7) p-=d*k*.34/f; a*=.79; f*=1.31; an+=2.39996; }
  return vec3(g/s*AMP,(h/s-.466)*AMP);
}`;
export function waveHeight(x, z, t) {
  let a = 1, f = 0.105, s = 0, h = 0, an = 0.35;
  for (let i = 0; i < 9; i++) {
    h += Math.exp(Math.sin((Math.cos(an) * x + Math.sin(an) * z) * f + t * Math.sqrt(9.8 * f) * 0.72) - 1) * a;
    s += a; a *= 0.79; f *= 1.31; an += 2.39996;
  }
  h = (h / s - 0.466) * 0.95; const G = U.uGros.value; if (G < 0.01) return h;
  let q = 0; for (const [kx, kz, w, p] of GROS) q += (Math.exp(Math.sin(kx * x + kz * z + w * t) - 1) - 0.466) * p; const e = Math.min(1, Math.max(0, (z + 95) / 105)); h += q * G * 1.2 * e * e * (3 - 2 * e); const B = U.uBosse.value, A = U.uAnneau.value; if (Math.abs(B.w) > 0.004) h += B.w * Math.exp(-((x - B.x) ** 2 + (z - B.y) ** 2) / (B.z * B.z)); if (A.w > 0.004) h += A.w * Math.exp(-(((Math.hypot(x - A.x, z - A.y) - A.z) / 2.6) ** 2)); return h;
}
export const LIGHT = /* glsl */ `
#define PORT .34
// Ligne d'eau sur le masque : un pixel est « sous l'eau » si son rayon démarre sous la surface.
float portF(vec3 rd){ return uWaterY-(cameraPosition.y+rd.y*PORT)+.0055*sin(dot(rd.xz,vec2(3.1,2.2))+uTime*.8)+.0026*sin(dot(rd.xz,vec2(-6.7,8.3))-uTime*1.4)+.0011*sin(dot(rd.xz,vec2(19.,-14.))+uTime*2.6); }
float phase(vec3 rd,float d){ float m=max(dot(rd,uSunRefr),0.); return .82+(.55*pow(m,5.)+1.5*pow(m,36.))*exp(-d*.035); }
vec3 inscatter(vec3 rd,float d,float L){
  vec3 a=max(uKc-uKd*rd.y,vec3(.004));
  return uWater*uKc*phase(rd,d)*exp(-uKd*d)*(1.-exp(-a*L))/a;
}
vec3 sky(vec3 d,int q){
  float h=max(d.y,0.),s=max(dot(d,uSunDir),0.);
  vec3 c=mix(uSkyHor,uSkyTop,1.-exp(-h*3.4));
  c+=uSunCol*(pow(s,7.)*.055+pow(s,60.)*.13);
  if(q>0&&d.y>.015){
    vec2 p=d.xz/(d.y+.16)*.11+uNuage;
    float n=texture2D(uNoise,p).r*.62+texture2D(uNoise,p*3.1+.3).g*.27+texture2D(uNoise,p*9.+.1).b*.11;
    float m=texture2D(uNoise,p+uSunDir.xz*.03).r*.62+texture2D(uNoise,p*3.1+.3+uSunDir.xz*.05).g*.27+.055;
    float k=smoothstep(.54,.8,n)*smoothstep(.015,.16,d.y);
    vec3 cl=uCloud*(.72+clamp((n-m)*3.,-.35,.6))+uSunCol*pow(s,18.)*.25;
    if(uOrage>.01){ k=mix(k,smoothstep(-.03,.10,d.y),uOrage); float e=smoothstep(.36,.70,n); cl=mix(cl,uCloud*(.30+1.5*e*e),uOrage);
      cl+=uEclair.w*vec3(.52,.66,1.)*pow(max(dot(d,uEclair.xyz)*.5+.5,0.),9.)*(.10+1.5*e*e); }
    c=mix(c,cl,k*mix(.9,1.,uOrage));
  }
  if(q>1&&uNight>.01&&d.y>0.){
    vec2 g=d.xz/(1.+d.y)*170.; vec2 id=floor(g); float r=hash(id.x+id.y*57.3);
    float st=smoothstep(.06+.24*pow(hash(r*17.),5.),.0,length(fract(g)-.5-.5*vec2(hash(r*91.)-.5,hash(r*37.)-.5)))*step(.86,r)*2.4;
    c+=uNight*(1.-uOrage)*st*(.5+.5*sin(uTime*(1.+r*3.)+r*90.))*vec3(.8,.9,1.)*.9*smoothstep(0.,.25,d.y);
    c+=uNight*(1.-uOrage)*vec3(.09,.12,.2)*pow(texture2D(uNoise,vec2(d.x*.5+d.z*.35,d.z*.2-d.x*.3)).r,3.)*smoothstep(.55,.0,abs(d.x*.7-d.z*.7))*smoothstep(.02,.55,d.y);
  }
  if(q>0&&q<3) c+=uSunCol*smoothstep(mix(.9993,.99965,1.-uNight),mix(.9996,.9998,1.-uNight),s)*mix(26.,3.2,uNight)*(1.-uOrage);
  return c;
}
uniform highp sampler2DShadow uOmbA,uOmbB; uniform mat4 uOmbMA,uOmbMB; uniform float uOmb;
float tapA(vec3 q){ return texture(uOmbA,q); } float tapB(vec3 q){ return texture(uOmbB,q); }
// Ombre portée du soleil : carte fine autour du plongeur, carte large au-delà. Elle s'adoucit avec la profondeur.
float ombre(vec3 P,vec3 N,vec3 L){
  if(uOmb<.01) return 1.;
  float d=max(-P.y,0.),fade=uOmb*exp(-d*.022); if(fade<.03) return 1.;
  float nl=max(dot(N,L),0.); vec3 O=P+N*(.03+.09*(1.-nl))+L*.03;
  vec3 a=(uOmbMA*vec4(O,1.)).xyz; float an=6.2832*fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))); vec2 r=vec2(cos(an),sin(an)); float s=0.;
  vec2 e=abs(a.xy-.5); float m=max(e.x,e.y);
  if(m<.47){
    #ifdef LEGER
    for(int i=0;i<5;i++){ r=mat2(-.737,.676,-.676,-.737)*r; s+=tapA(vec3(a.xy+r*sqrt((float(i)+.5)/5.)*(.0012+.00008*d),a.z)); } s/=5.;
    #else
    // Qui fait de l'ombre, et de loin ou de près ? On teste trois distances : au contact l'ombre est nette, puis elle s'élargit.
    float o0=0.,o1=0.,o2=0.; for(int i=0;i<4;i++){ r=mat2(-.737,.676,-.676,-.737)*r; vec2 q=a.xy+r*sqrt((float(i)+.7)/4.)*.0072; o0+=1.-tapA(vec3(q,a.z)); o1+=1.-tapA(vec3(q,a.z-.0040)); o2+=1.-tapA(vec3(q,a.z-.0170)); }
    if(o0<.01) s=1.; else { float R=.00055+.00006*d+.0011*(o1/o0)+.0036*(o2/o0); for(int i=0;i<14;i++){ r=mat2(-.737,.676,-.676,-.737)*r; s+=tapA(vec3(a.xy+r*sqrt((float(i)+.5)/14.)*R,a.z)); } s/=14.; }
    #endif
    if(m<.42) return mix(1.,s,fade); }
  vec3 b=(uOmbMB*vec4(P+N*(.12+.3*(1.-nl)),1.)).xyz; vec2 f=abs(b.xy-.5); float w=max(f.x,f.y); if(w>.49) return 1.;
  float t=0.; for(int i=0;i<5;i++){ float k=(float(i)+.5)/5.; r=mat2(-.737,.676,-.676,-.737)*r; t+=tapB(vec3(b.xy+r*sqrt(k)*.0016,b.z)); } t/=5.; t=mix(t,1.,smoothstep(.40,.49,w));
  if(m<.47) t=mix(s,t,smoothstep(.42,.47,m));
  return mix(1.,t,fade);
}
float caustic(vec3 P,float d){
  vec2 q=P.xz+uSunRefr.xz/uSunRefr.y*d;
  float l=clamp(d*.09,0.,4.);
  float k=textureLod(uCaust,q*.115,l).r*.62+textureLod(uCaust,q*.061+.37,l).r*.38;
  return mix(1.,min(k,3.4),.9*exp(-d*.028));
}
vec3 fog(vec3 c,vec3 P){
  float yE=P.y-(uGros>.01?houle(P.xz).z:0.); vec3 v=P-cameraPosition; float D=length(v); vec3 rd=v/D; float d0=0.,L;
  if(portF(rd)>0.){ d0=max(uWaterY-cameraPosition.y,0.); L=D; if(P.y>uWaterY) L=min(D,d0/max(rd.y,1e-3)); }
  else {
    if(yE>=0.) return mix(c,mix(uSkyHor,uSkyTop,.12),1.-exp(-max(D-20.,0.)*mix(.0011,.0085,uOrage)));
    L=D*clamp(-yE/max(cameraPosition.y-P.y,1e-3),0.,1.); rd=refract(rd,vec3(0.,1.,0.),.75);
  }
  return c*exp(-uKc*L)+inscatter(rd,d0,L);
}
// Relief d'une matière (r = teinte, gb = pente) projetée sur trois plans ; rend la normale et la teinte.
vec3 relief(sampler2D t,vec3 p,vec3 n,float k,out float a){
  vec3 b=pow(abs(n),vec3(5.)); b/=b.x+b.y+b.z; vec3 x=texture2D(t,p.zy).rgb,y=texture2D(t,p.xz).rgb,z=texture2D(t,p.xy).rgb;
  a=x.r*b.x+y.r*b.y+z.r*b.z; vec3 g=vec3(0.,x.b-.5,x.g-.5)*b.x+vec3(y.g-.5,0.,y.b-.5)*b.y+vec3(z.g-.5,z.b-.5,0.)*b.z; return normalize(n+g*2.*k); }
float gAO=1.;
vec3 shade(vec3 alb,vec3 N,vec3 P,float gloss,float sss,vec3 emi){
  vec3 vv=cameraPosition-P; float D=length(vv); vec3 V=vv/D,c; float fr=pow(1.-max(dot(N,V),0.),3.),yE=P.y-(uGros>.01?houle(P.xz).z:0.);
  if(yE<0.){
    float d=-yE; vec3 T=exp(-uKd*d); float nl=dot(N,uSunRefr);
    float om=ombre(P,N,uSunRefr); vec3 sun=uSunCol*T*caustic(P,d)*om*mix(gAO,1.,.55);
    c=alb*(sun*max(mix(nl,nl*.5+.5,sss),0.)*.74+(uAmb*T*(.62+.38*N.y)+uWater*T*(.62-.2*N.y))*gAO*(.62+.38*om));
    c+=sun*gloss*pow(max(dot(N,normalize(V+uSunRefr)),0.),34.)*.9+uWater*T*fr*(.25+gloss*.7);
  } else {
    float nl=dot(N,uSunDir);
    float om=ombre(P,N,uSunRefr); c=alb*(uSunCol*om*max(mix(nl,nl*.5+.5,sss),0.)*.62+gAO*mix(uSkyHor*.42,uSkyTop*.6+uSkyHor*.25,N.y*.5+.5));
    c+=om*uSunCol*gloss*pow(max(dot(N,normalize(V+uSunDir)),0.),40.)*.7+uSkyHor*fr*gloss*.6;
  }
  if(uTorch>.001){
    float s=smoothstep(.82,.985,dot(-V,uTorchDir))*(yE>0.?.07+.93*smoothstep(1.,7.,D):1.); vec3 l=vec3(1.,.93,.8)*uTorch*s*(yE>0.?vec3(exp(-D*.045)):exp(-uKc*D))*(.35+.65*smoothstep(.3,4.,D))*3.4/(1.+D*D*.012);
    float nv=max(dot(N,V),0.); c+=alb*l*(nv*.85+.15)+l*gloss*pow(nv,30.)*.5;
  }
  // lanternes des cloches à plongeur
  for(int i=0;i<4;i++){ if(uFeux[i].w<.01) continue; vec3 q=uFeux[i].xyz-P; float e=length(q); if(e<26.) c+=alb*vec3(1.,.62,.26)*uFeux[i].w*(max(dot(N,q/e),0.)*.8+.2)*exp(-uKc*e*1.2)*5./(1.+e*e*.16)*(i==3?smoothstep(12.,2.,e)*.75:smoothstep(26.,16.,e)); }
  // l'onde du sonar qui balaie le fond
  if(uOnde.w>0.){ float e=distance(P,uOnde.xyz)-uOnde.w; emi+=vec3(.22,.85,.95)*(smoothstep(-5.,0.,e)*smoothstep(.5,0.,e)*.35+smoothstep(.45,0.,abs(e))*.6)*exp(-uOnde.w*.022)*step(P.y,0.); }
  // l'éclosion de lumière autour de Lune
  if(uFete.w>.01){ float e=distance(P,uFete.xyz),on=smoothstep(uFete.w,uFete.w-9.,e)*exp(-e*.013),fr=smoothstep(3.5,.0,abs(e-uFete.w)); float a1=texture2D(uNoise,P.xz*.045+P.y*.05).a,a2=texture2D(uNoise,P.xz*.11+P.y*.09+.3).b; float d1=texture2D(t_polype,P.xz*.16+P.y*.11).r,d2=texture2D(t_polype,P.xz*.47+P.y*.3+.4).r; float pt=smoothstep(.62,.92,d1)*smoothstep(.42,.70,a2)+.55*smoothstep(.70,.95,d2)*smoothstep(.45,.65,a1),pu=.6+.4*sin(uTime*1.1+a1*26.+e*.35);
    vec3 hue=mix(vec3(.05,.55,1.),mix(vec3(.10,1.,.62),vec3(.85,.35,1.),smoothstep(.55,.7,a1)),smoothstep(.38,.6,a2)); emi+=hue*(pt*pu*1.15*on+fr*(.30+pt)*1.5)+alb*(vec3(.16,.50,.78)*.5+vec3(.45,.95,1.)*1.7*exp(-e*.16))*on; }
  return c+emi;
}
vec3 tone(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
vec4 fin(vec3 c,vec3 P,float a){
  if(uOut>.5) return vec4(uSil>.5?vec3(.0):pow(tone(c*1.05),vec3(1./2.2)),a);
  return vec4(fog(c,P),a);
}`;

const VERT = (vpars, local, world) => `${HEAD}
      attribute vec4 aux;
      #ifdef IA
        attribute vec4 iA;
      #endif
      #ifdef IB
        attribute vec4 iB;
      #endif
      varying vec3 vP,vN,vL,vTint,vNl; varying mat3 vM; varying vec2 vUv; varying vec4 vAux,vI;
      ${vpars}
      void main(){
        vec3 p=position,n=normal; vUv=uv; vAux=aux; vL=position; vTint=vec3(1.); vI=vec4(0.);
        #ifdef USE_INSTANCING_COLOR
          vTint=instanceColor;
        #endif
        #ifdef IA
          vI=iA;
        #endif
        mat4 M=modelMatrix;
        #ifdef USE_INSTANCING
          M=modelMatrix*instanceMatrix;
        #endif
        ${local}
        vec3 w=(M*vec4(p,1.)).xyz, wn=normalize(mat3(M)*n);
        ${world}
        vNl=n; vM=mat3(normalize(M[0].xyz),normalize(M[1].xyz),normalize(M[2].xyz)); vP=w; vN=wn; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
        #ifdef DEVANT
          gl_Position.z=(gl_Position.z+gl_Position.w)*.05-gl_Position.w; // tenu en main : toujours devant le décor
        #endif
      }`;
// Fabrique de matériaux : les extraits décrivent la déformation et la couleur, le reste est commun.
export function seaMat({ vpars = '', local = '', world = '', fpars = '', frag = '', raw = '', cut = '', ombre = true, uniforms = {}, defines = {}, side = THREE.DoubleSide, ...rest }) {
  const vertexShader = VERT(vpars, local, world), un = { ...U, ...uniforms };
  const mat = new THREE.ShaderMaterial({
    uniforms: un, defines, side, ...rest, vertexShader,
    fragmentShader: `${HEAD}${LIGHT}
      varying vec3 vP,vN,vL,vTint,vNl; varying mat3 vM; varying vec2 vUv; varying vec4 vAux,vI;
      // relief collé à l'objet : on perturbe la normale locale puis on la tourne avec lui
      vec3 grain(sampler2D t,float s,float k,out float a){ vec3 n=relief(t,vL*s,normalize(vNl),k,a); return normalize(vM*n)*(gl_FrontFacing?1.:-1.); }
      // matière posée selon des coordonnées en mètres : le relief se passe de tangentes, il lit la pente des coordonnées à l'écran
      vec3 bosse(vec3 n,vec2 uv,vec3 r,float k){ vec3 a=dFdx(vP),b=dFdy(vP),p=cross(b,n),q=cross(n,a); vec2 c=dFdx(uv),d=dFdy(uv); vec3 T=p*c.x+q*d.x,B=p*c.y+q*d.y; float m=inversesqrt(max(dot(T,T),dot(B,B))+1e-20); vec2 g=(r.yz*2.-1.)*k; return normalize((T*g.x+B*g.y)*m+n*sqrt(max(1.-dot(g,g),.04))); }
      vec3 pose(sampler2D c,sampler2D r,vec2 uv,float k,inout vec3 n){ vec3 q=texture2D(r,uv).rgb,a=texture2D(c,uv).rgb; n=bosse(n,uv,q,k); gAO*=mix(1.,q.r,.85); return a*a; }
      // la même, projetée sur trois plans, dans le repère de l'objet
      vec3 pose3(sampler2D c,sampler2D r,float s,float k,inout vec3 n){ vec3 b=pow(abs(normalize(vNl)),vec3(5.)); b/=b.x+b.y+b.z; vec3 q=vL*s,rx=texture2D(r,q.zy).rgb,ry=texture2D(r,q.xz).rgb,rz=texture2D(r,q.xy).rgb,a=texture2D(c,q.zy).rgb*b.x+texture2D(c,q.xz).rgb*b.y+texture2D(c,q.xy).rgb*b.z; vec3 g=vec3(0.,rx.b-.5,rx.g-.5)*b.x+vec3(ry.g-.5,0.,ry.b-.5)*b.y+vec3(rz.g-.5,rz.b-.5,0.)*b.z; n=normalize(n+vM*g*2.*k); gAO*=mix(1.,rx.r*b.x+ry.r*b.y+rz.r*b.z,.85); return a*a; }
      vec2 dims(){ return vec2(floor(vAux.z)*.01,fract(vAux.z)*16.); } // longueurs rangées par pack()
      // corde torsadée : x le long (m), y autour (0..1)
      vec3 corde(vec2 q,float pas,inout vec3 n){ float t=fract(q.x/pas+q.y*2.)-.5,b=sqrt(max(1.-t*t*3.6,0.)),fi=texture2D(uNoise,vec2(q.x*40.+q.y*3.,q.y*1.7)).a; n=bosse(n,q*vec2(1.,.1),vec3(1.,.5+t*.62,.5+t*.25),1.); gAO*=.25+.75*b; return mix(vec3(.24,.16,.08),vec3(.74,.60,.38),fi*.6+b*.35)*(.55+.45*b); }
      ${fpars}
      void main(){
        vec3 P=vP,N=normalize(vN); if(!gl_FrontFacing) N=-N;
        vec3 alb=vec3(.5),emi=vec3(0.); float gloss=.12,sss=.25,al=1.;
        ${frag}
        ${raw || 'gl_FragColor=fin(shade(alb,N,P,gloss,sss,emi),P,al);'}
      }`,
  });
  if (ombre && !rest.transparent) mat.userData.ombre = new THREE.ShaderMaterial({ uniforms: un, defines, side: THREE.DoubleSide, vertexShader, colorWrite: false, fragmentShader: `${HEAD} varying vec3 vP,vN,vL,vTint,vNl; varying mat3 vM; varying vec2 vUv; varying vec4 vAux,vI; ${cut ? fpars : ''} void main(){ ${cut} gl_FragColor=vec4(1.); }` });
  return mat;
}

const FS_VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
const quadScene = new THREE.Scene(); quadScene.add(quad);
const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const pass = (fragmentShader, uniforms = {}) => new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: 'precision highp float; varying vec2 vUv;\n' + fragmentShader, uniforms, depthTest: false, depthWrite: false });

// Caustiques : on réfracte une grille de rayons à travers une houle périodique ;
// là où les mailles se resserrent, la lumière se concentre.
class Caustics {
  constructor() {
    const N = MINI ? 256 : 512; this.rt = new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
    const g = new THREE.PlaneGeometry(1.4, 1.4, MINI ? 110 : 170, MINI ? 110 : 170);
    const K = [[2, 1], [-1, 2], [3, -1], [1, 3], [-3, 2], [2, 4], [4, -3], [-4, -2], [5, 1], [-2, 5], [6, -2], [3, 6]];
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide,
      vertexShader: `uniform float uTime; varying vec2 o; void main(){ vec2 q=position.xy+.5; o=q; vec2 g=vec2(0.);
        ${K.map(([a, b], i) => { const l = Math.hypot(a, b); return `g+=vec2(${a}.,${b}.)*${(0.00235 / Math.pow(l, 1.25)).toFixed(6)}*cos(6.28318*dot(q,vec2(${a}.,${b}.))+uTime*${(Math.sqrt(l) * 0.62 * (i % 2 ? 1 : -1)).toFixed(3)}+${(i * 1.7).toFixed(1)});`; }).join('')}
        q-=g*6.28318; gl_Position=vec4(q*2.-1.,0.,1.); }`,
      fragmentShader: `precision highp float; varying vec2 o; void main(){ vec2 a=dFdx(o),b=dFdy(o); gl_FragColor=vec4(vec3(min(abs(a.x*b.y-a.y*b.x)*${N * N}.,9.)),1.); }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh);
    U.uCaust.value = this.rt.texture;
  }
  render(r) { r.setRenderTarget(this.rt); r.setClearColor(0, 0); r.clear(); r.render(this.scene, flat); }
}

class Ombres {
  constructor(n = 2048) {
    this.on = true; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 260); this.list = null; this.bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.maps = [[17, n, 'A'], [84, n, 'B']].map(([r, s, id]) => { const rt = new THREE.WebGLRenderTarget(s, s, { depthBuffer: true }); rt.depthTexture = new THREE.DepthTexture(s, s, THREE.UnsignedIntType); rt.depthTexture.compareFunction = THREE.LessEqualCompare; rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.LinearFilter; U['uOmb' + id].value = rt.depthTexture; return { r, s, rt, M: U['uOmbM' + id].value }; }); this.k = 0;
  }
  // Prépare d'avance les matériaux d'ombre, comme compileAsync le fait pour les autres.
  async prepare(r, scene) { const L = []; scene.traverse((o) => { const m = o.isMesh && o.material.userData?.ombre; if (m && o.userData.ombre !== false) { L.push([o, o.material]); o.material = m; } }); let w; try { r.setRenderTarget(this.maps[0].rt); w = r.compileAsync(scene, this.cam); } finally { for (const [o, m] of L) o.material = m; r.setRenderTarget(null); } await w; }
  render(r, scene, eye) {
    if (!this.on) return; const L = U.uSunRefr.value, c = this.cam, up = Math.abs(L.y) > 0.95 ? V3(1, 0, 0) : V3(0, 1, 0), list = []; this.k++;
    scene.traverseVisible((o) => { if (o.isMesh) { const m = o.material.userData.ombre; list.push([o, o.material, o.visible, m]); } });
    const x = new THREE.Vector3().crossVectors(up, L).normalize(), y = new THREE.Vector3().crossVectors(L, x);
    for (const [o, , , m] of list) if (m && o.userData.ombre !== false) o.material = m; 
    this.maps.forEach((q, i) => { if (i && this.k % 2 && this.k > 4) return; for (const [o, , , m] of list) { const l = o.userData.carte; o.visible = !!m && o.userData.ombre !== false && (l === undefined || l === 2 || l === i); } const t = (2 * q.r) / q.s, dx = Math.round(eye.dot(x) / t) * t, dy = Math.round(eye.dot(y) / t) * t, dz = eye.dot(L), p = new THREE.Vector3().addScaledVector(x, dx).addScaledVector(y, dy).addScaledVector(L, dz);
      c.left = c.bottom = -q.r; c.right = c.top = q.r; c.position.copy(p).addScaledVector(L, 130); c.up.copy(y); c.lookAt(p); c.updateProjectionMatrix(); c.updateMatrixWorld(); r.setRenderTarget(q.rt); r.setClearColor(0, 1); r.clear(); r.render(scene, c);
      q.M.copy(this.bias).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); });
    for (const [o, mat, vis] of list) { o.material = mat; o.visible = vis; }
  }
}

function surface() {
  // Anneaux serrés près du plongeur, larges au loin.
  const p = [], idx = [], A = 128, R = 150;
  for (let j = 0; j <= R; j++) { const r = 0.25 * (Math.pow(1.066, j) - 1) + j * 0.12; for (let i = 0; i < A; i++) { const a = (i + (j % 2) * 0.5) / A * 6.28318; p.push(Math.cos(a) * r, 0, Math.sin(a) * r); } }
  for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const k = j * A + i, k2 = j * A + ((i + 1) % A), l = k + A, l2 = k2 + A; idx.push(k, k2, l, k2, l2, l); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    uniforms: { ...U, tFond: u(null), uRes: u(new THREE.Vector2(1, 1)) }, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `${HEAD}${WAVE} varying vec3 vP; void main(){ vec3 w=(modelMatrix*vec4(position,1.)).xyz; float r=length(position.xz);
      w.y=wave(w.xz,9,0.).z*smoothstep(1400.,200.,r); vP=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `${HEAD}${LIGHT}${WAVE} varying vec3 vP; uniform sampler2D tFond; uniform vec2 uRes; uniform vec4 uRemous[9];
      // Vue d'en dessous, la surface est un miroir : on suit le rayon reflété jusqu'au fond.
      vec3 reflet(vec3 S,vec3 R){
        float t=0.,pt=0.,st=${MINI ? '1.4' : '.8'},hit=-1.;
        for(int i=0;i<${MINI ? 7 : 11};i++){ pt=t; t+=st; st*=${MINI ? '1.65' : '1.42'}; vec3 X=S+R*t; if(X.y<ground(X.xz)){ float a=pt,b=t; for(int j=0;j<${MINI ? 3 : 4};j++){ float m=(a+b)*.5; vec3 Y=S+R*m; if(Y.y<ground(Y.xz)) b=m; else a=m; } hit=b; break; } }
        if(hit<0.) return inscatter(R,.2,90.);
        vec3 X=S+R*hit; float d=max(-X.y,0.),rk,l; vec2 e=vec2(1.3,0.); vec3 n=normalize(vec3(ground(X.xz-e.xy)-ground(X.xz+e.xy),2.6,ground(X.xz-e.yx)-ground(X.xz+e.yx)));
        vec4 a=textureLod(uNoise,X.xz*.019,1.),b=textureLod(uNoise,X.xz*.071,1.); rk=smoothstep(.42,.60,.5+(.90-n.y)*3.4+(b.r-.5)*1.3);
        vec3 al=mix(vec3(.68,.57,.39)*(.80+.36*b.g),mix(vec3(.26,.20,.15),mix(vec3(.24,.27,.12),vec3(.36,.18,.24),smoothstep(.45,.6,b.b)),smoothstep(.4,.6,a.g))*(.55+.8*b.a),rk),T=exp(-uKd*d);
        vec3 c=al*(uSunCol*T*mix(1.,caustic(X,d),.55)*max(dot(n,uSunRefr),0.)*.74+uAmb*T*.95+uWater*T*.5);
        return c*exp(-uKc*hit)+inscatter(R,.2,hit);
      }
      void main(){
        vec3 v=vP-cameraPosition; float D=length(v); vec3 rd=v/D; bool under=portF(rd)>0.;
        if(gl_FrontFacing==under) discard;
        if(uCoque>.5&&!under&&D<16.){ vec2 q=vP.xz-uSillage.xy; float cs=cos(uSillage.z),sn=sin(uSillage.z),t=abs(q.x*sn+q.y*cs)/3.9,l=abs(q.x*cs-q.y*sn); if(t<1.&&l<.44*pow(1.-pow(t,2.6),.7)) discard; } // pas d'eau dans la pirogue
        ${MINI ? 'int n=D<14.?20:(D<60.?15:10);' : 'int n=D<40.?24:(D<160.?17:11);'}
        vec3 w=rides(vP.xz,n,D*.0016/max(abs(rd.y),.012)),gr=uGros>.01?houle(vP.xz):vec3(0.); vec3 N=normalize(vec3(-w.x,1.,-w.y)*vec3(under?1.:.62,1.,under?1.:.62));
        if(!under){
          float nv=max(dot(N,-rd),.0),F=.02+.98*pow(1.-nv,5.);
          vec3 R=reflect(rd,N); R.y=abs(R.y)+.01; R=normalize(R);
          float s=max(dot(R,uSunDir),0.);
          vec3 c=sky(R,D<260.?1:0)*F+uSunCol*(pow(s,900.)*22.+pow(s,140.)*.9)*(.25+F);
          vec3 T=uWater*(.16+max(w.z,0.)*.7+max(gr.z,0.)*.5)*pow(max(dot(rd,uSunDir)*.5+.5,0.),2.);
          c+=T; float a=F;
          float h=ground(vP.xz)+w.z*.0;
          float ns=texture2D(uNoise,vP.xz*.09+uTime*.012).g*.6+texture2D(uNoise,vP.xz*.31-uTime*.02).b*.4;
          float sh=smoothstep(-1.15,-.12,h-w.z*1.3)*(.55+.45*sin(h*7.+uTime*1.1+ns*5.));
          float fo=clamp(smoothstep(.62,.32,ns)*sh*1.5+smoothstep(.27,.42,w.z)*smoothstep(.66,.84,ns)*.55,0.,1.)*smoothstep(260.,60.,D);
          if(uGros>.01){ // crêtes blanches, traînées dans le vent, bouillons
            vec2 vq=vP.xz*mat2(.32,-.95,.95,.32); float tr=texture2D(uNoise,vq*vec2(.045,.21)+uTime*vec2(.0,.02)).g*.62+texture2D(uNoise,vq*vec2(.16,.62)).b*.38,cr=gr.z/uGros;
            fo=clamp(fo+uOrage*(smoothstep(.30,.86,cr+(tr-.5)*.9)*smoothstep(.40,.62,tr)*.95+smoothstep(.60,.80,tr)*.30),0.,1.);
            if(uAnneau.w>.01){ float e=abs(length(vP.xz-uAnneau.xy)-uAnneau.z)/2.8; if(e<1.) fo=clamp(fo+min(uAnneau.w,1.)*(1.-e)*smoothstep(.40,.70,tr+.16)*1.1,0.,1.); }
            for(int i=0;i<9;i++){ if(uRemous[i].w<.01) continue; float e=length(vP.xz-uRemous[i].xy)/uRemous[i].z; if(e<1.) fo=clamp(fo+uRemous[i].w*smoothstep(1.,.35,e)*smoothstep(.40,.70,tr+.20*(1.-e))*1.2,0.,1.); }
            fo*=smoothstep(230.,50.,D); }
          if(uSillage.w>.4){ vec2 q=vP.xz-uSillage.xy; float cs=cos(uSillage.z),sn=sin(uSillage.z),al=3.6-(q.x*sn+q.y*cs),la=abs(q.x*cs-q.y*sn),sp=uSillage.w; if(al>0.&&al<60.&&la<14.){ float br=smoothstep(.55+al*.03,.0,abs(la-.25-al*.17)),mi=smoothstep(.75+al*.02,.0,la)*smoothstep(5.,8.,al); fo=clamp(fo+(br*.75+mi*.9)*smoothstep(.0,1.2,al)*exp(-al/(2.+sp*2.1))*smoothstep(.4,4.,sp)*smoothstep(.62,.36,ns*.7+texture2D(uNoise,vP.xz*.8).a*.35)*1.5,0.,1.); } }
          vec3 fc=uSunCol*.42+uSkyHor*.4; c=mix(c,fc,fo); a=mix(a,1.,fo);
          if(uOrage>.01){ // la lampe et le fanal sur l'eau, puis le voile de pluie
            float li=uTorch*smoothstep(.82,.985,dot(rd,uTorchDir))*3.4/(1.+D*D*.012); c+=vec3(1.,.93,.8)*li*smoothstep(1.,8.,D)*(fo*.26+.016+.10*pow(nv,14.));
            vec3 q0=uFeux[0].xyz-vP; float e0=length(q0); c+=vec3(1.,.60,.25)*uFeux[0].w*(fo*1.3/(1.+e0*e0*.16)+pow(max(dot(R,q0/e0),0.),48.)*5./(1.+e0*e0*.02));
            float br=(1.-exp(-max(D-20.,0.)*.0085))*uOrage; c=mix(c,mix(uSkyHor,uSkyTop,.12),br); a=mix(a,1.,br); }
          // le fond vu à travers les rides : décalé, puis recouvert par le reflet
          vec2 q=gl_FragCoord.xy*uRes,o=vec2(w.x,-w.y)*clamp(-h*.35,0.,1.)*.036/(1.+D*.035); vec3 bg=texture2D(tFond,clamp(q+o,.002,.998)).rgb;
          gl_FragColor=vec4(c+bg*(1.-a),1.);
        } else {
          vec3 Nd=-N; float ci=max(dot(-rd,Nd),.02),d0=max(uWaterY-cameraPosition.y,0.);
          // le rond de ciel : chaque couleur sort de l'eau à un angle un peu différent, d'où le liseré irisé
          vec3 io=vec3(1.3305,1.334,1.339),k=1.-io*io*(1.-ci*ci),ct=sqrt(max(k,vec3(0.))),F=mix(vec3(1.),.02+.98*pow(1.-ct,vec3(5.)),step(vec3(0.),k));
          vec3 t=refract(rd,Nd,1.334); if(dot(t,t)<.01) t=normalize(vec3(rd.x,.02,rd.z)); t.y=max(abs(t.y),.012); t=normalize(t);
          float s=max(dot(t,uSunDir),0.); vec3 c=vec3(0.);
          if(min(F.r,min(F.g,F.b))<.995) c=sky(t,3)*1.04+uSunCol*(pow(s,mix(5200.,1500.,uNight))*mix(85.,9.,uNight)+pow(s,520.)*mix(1.1,.9,uNight)+pow(s,60.)*.12); // le soleil se brise en éclats sur les vagues
          // la lumière traverse les crêtes et les fait luire
          c+=uWater*uSunCol*(.02+.9*max(w.z+.03,0.))*(.35+.65*pow(max(dot(rd,uSunRefr),0.),2.));
          if(max(F.r,max(F.g,F.b))>.03){ vec3 R=reflect(rd,Nd); R.y=-abs(R.y)-.015; R=normalize(R); c=mix(c,reflet(vP,R)*.94,F); }
          c=c*exp(-uKc*D*.8)+inscatter(rd,d0,D);
          gl_FragColor=vec4(c,1.);
        }
      }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; return mesh;
}

function dome() {
  const m = new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d; void main(){ d=position; vec4 q=projectionMatrix*viewMatrix*vec4(position*2000.+cameraPosition,1.); gl_Position=q.xyww; }',
    fragmentShader: `${HEAD}${LIGHT} varying vec3 d; void main(){ vec3 rd=normalize(d);
      if(portF(rd)>0.){ float d0=max(uWaterY-cameraPosition.y,0.); gl_FragColor=vec4(inscatter(rd,d0,rd.y>.001?min(d0/rd.y,400.):400.),1.); }
      else if(rd.y<-.03) gl_FragColor=vec4(inscatter(refract(rd,vec3(0.,1.,0.),.75),0.,400.),1.);
      else gl_FragColor=vec4(sky(vec3(rd.x,max(rd.y,0.),rd.z),2),1.); }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), m); mesh.frustumCulled = false; mesh.renderOrder = -100; return mesh;
}

export class Sea {
  constructor(renderer, scene, samples = 4) {
    this.r = renderer; this.scene = scene; this.samples = samples; this.scale = 1;
    U.uNoise.value = noiseTexture();
    this.caustics = new Caustics();
    this.surface = surface(); this.dome = dome(); scene.add(this.surface, this.dome); this.ombres = new Ombres(samples > 2 ? 2048 : 1024); this.calque = new THREE.Layers(); this.calque.set(1); this.surface.layers.set(1);
    const C = `${HEAD}${LIGHT}`.replace(/precision highp float;/, '');
    this.uI = { uInv: u(new THREE.Matrix4()), tDepth: u(null), cam: u(V3()) };
    const cam = (s) => s.replace(/cameraPosition/g, 'cam');
    const ray = 'uniform mat4 uInv; uniform sampler2D tDepth; uniform vec3 cam;\nvec3 wpos(vec2 q,float z){ vec4 h=uInv*vec4(q*2.-1.,z*2.-1.,1.); return h.xyz/h.w; }\n';
    this.shafts = pass(cam(`${ray}${C}
      float ray(vec2 q){ float a=textureLod(uCaust,q*.0190+vec2(uTime*.0011,.13),1.6).r,b=textureLod(uCaust,q*.0430-vec2(.21,uTime*.0014),2.2).r; return min(pow(max(a*.62+b*.38-.62,0.),1.6)*1.9,4.); }
      void main(){ vec3 far=wpos(vUv,.5)-cam; vec3 rd=normalize(far); if(portF(rd)<=0.||uOut>.5){ gl_FragColor=vec4(0.); return; }
        float D=min(length(wpos(vUv,texture2D(tDepth,vUv).r)-cam),52.);
        float st=D/${MINI ? '11.' : '20.'},t=st*fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))); vec3 acc=vec3(0.); float mk=pow(max(dot(rd,uSunRefr),0.),6.); // face au soleil on regarde le long d'un rayon : il éblouirait
        for(int i=0;i<${MINI ? 11 : 20};i++){ vec3 S=cam+rd*t; float d=uWaterY-S.y; if(d>0.){ vec2 q=S.xz+uSunRefr.xz/uSunRefr.y*d;
            vec3 om=(uOmbMB*vec4(S,1.)).xyz; float k=mix(ray(q),.30,.72*mk)*(max(abs(om.x-.5),abs(om.y-.5))<.49?tapB(om):1.); acc+=exp(-uKd*d*1.25-uKc*t)*k; } t+=st; }
        float m=max(dot(rd,uSunRefr),0.);
        gl_FragColor=vec4(acc*st*uSunCol*uWater*(.016+.020*smoothstep(-.8,.05,dot(rd,uSunRefr))+.040*pow(m,3.)+.030*pow(m,14.)),1.); }`), { ...U, ...this.uI });
    this.copy = pass('uniform sampler2D t; void main(){ gl_FragColor=texture2D(t,vUv); }', { t: u(null) });
    // Occlusion ambiante : l'ombre douce des recoins, lue dans la profondeur de l'image.
    this.ssao = pass(`${ray} uniform vec2 uPx; void main(){ float z=texture2D(tDepth,vUv).r; if(z>.99999){ gl_FragColor=vec4(1.); return; } vec3 P=wpos(vUv,z),V=cam-P; float D=length(V); if(D>45.){ gl_FragColor=vec4(1.); return; }
        vec2 h=uPx*.5; vec3 r=wpos(vUv+vec2(h.x,0.),texture2D(tDepth,vUv+vec2(h.x,0.)).r)-P,l=P-wpos(vUv-vec2(h.x,0.),texture2D(tDepth,vUv-vec2(h.x,0.)).r),t=wpos(vUv+vec2(0.,h.y),texture2D(tDepth,vUv+vec2(0.,h.y)).r)-P,b=P-wpos(vUv-vec2(0.,h.y),texture2D(tDepth,vUv-vec2(0.,h.y)).r);
        vec3 N=normalize(cross(dot(r,r)<dot(l,l)?r:l,dot(t,t)<dot(b,b)?t:b)); if(dot(N,V)<0.) N=-N; float R=mix(.35,1.1,smoothstep(1.,14.,D)),sr=R/D*.8,an=6.2832*fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))),o=0.,nb=0.;
        for(int i=0;i<12;i++){ float k=(float(i)+.6)/12.,a=an+float(i)*2.39996; vec2 q=vUv+vec2(cos(a)*uPx.x/uPx.y,sin(a))*sr*k; if(q.x<0.||q.y<0.||q.x>1.||q.y>1.) continue; nb+=1.; vec3 d=wpos(q,texture2D(tDepth,q).r)-P; float e=length(d)+1e-4; o+=max(dot(d/e,N)-.17,0.)*smoothstep(R*1.7,R*.25,e); }
        gl_FragColor=vec4(vec3(clamp(1.-o/max(nb,1.)*2.6,0.,1.)),1.); }`, { ...this.uI, uPx: u(new THREE.Vector2()) });
    this.down = pass('uniform sampler2D t; uniform vec2 px; uniform float first; vec3 s(vec2 o){ return texture2D(t,vUv+o*px).rgb; } void main(){ vec3 c=s(vec2(0.))*.5+(s(vec2(1.))+s(vec2(-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.)))*.125; if(first>.5){ c=min(c,vec3(24.)); float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.95,2.6,l); } gl_FragColor=vec4(c,1.); }', { t: u(null), px: u(new THREE.Vector2()), first: u(0) });
    this.up = pass('uniform sampler2D t; uniform vec2 px; vec3 s(vec2 o){ return texture2D(t,vUv+o*px).rgb; } void main(){ gl_FragColor=vec4((s(vec2(1.))+s(vec2(-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.)))*.16+(s(vec2(1.4,0.))+s(vec2(-1.4,0.))+s(vec2(0.,1.4))+s(vec2(0.,-1.4)))*.09,1.); }', { t: u(null), px: u(new THREE.Vector2()) });
    this.up.transparent = true; this.up.blending = THREE.CustomBlending; this.up.blendSrc = THREE.OneFactor; this.up.blendDst = THREE.OneFactor;
    this.uF = { tScene: u(null), tShaft: u(null), tBloom: u(null), uExp: u(1), uWet: u(0), uAsp: u(1), uFade: u(1), uCalm: u(0), uSh: u(new THREE.Vector2()), tAO: u(null), uAO: u(1), uAlerte: u(0), uLire: u(0), uPap: u(0) };
    this.final = pass(cam(`${ray}${C} uniform sampler2D tScene,tShaft,tBloom,tAO; uniform float uAO; uniform vec2 uSh;
      float occ(vec2 q){ float a=0.; for(int i=0;i<16;i++){ vec2 o=vec2(float(i%4)-1.5,float(i/4)-1.5); a+=texture2D(tAO,q+o*uSh).r; } return a/16.; } uniform float uExp,uWet,uAsp,uFade,uCalm,uAlerte,uLire,uPap;
      vec3 shaft(vec2 q){ vec3 c=vec3(0.); for(int i=0;i<9;i++){ vec2 o=vec2(float(i%3)-1.,float(i/3)-1.); c+=texture2D(tShaft,q+o*uSh*1.33).rgb; } return c/9.; }
      void main(){ vec2 q=vUv; vec3 rd=normalize(wpos(q,.5)-cam); float f=portF(rd);
        if(f>0.) q+=(1.-uCalm)*(1.-uLire)*.0011*vec2(sin(q.y*21.+uTime*1.3),cos(q.x*19.+uTime*1.1));
        float sh=0.;
        if(uWet>.01&&f<=0.&&uPap<.5){ for(int i=0;i<2;i++){ float sc=i==0?7.:15.; vec2 g=vec2(q.x*uAsp,q.y+uTime*.006*(float(i)+1.))*sc; vec2 id=floor(g); float r=hash(id.x*3.1+id.y*17.7+float(i)*5.);
            vec2 o=fract(g)-.5-.5*(vec2(hash(r*13.),hash(r*29.))-.5); float R=(.08+.26*(r-.8)*5.*.8)*step(.8,r)*smoothstep(0.,.5,uWet-r*.35); float l=length(o); if(l<R){ q-=o/sc*(1.6-l/R)*.9; sh+=pow(l/R,5.)*.25; } } }
        q=clamp(q,.001,.999);
        vec4 S=texture2D(tScene,q); vec3 c=S.rgb,pap=c; float pg=uPap*(1.-clamp(S.a,0.,1.)); // les pages du carnet portent alpha 0 : leur couleur est déjà celle de l'écran
        if(uAO>.01||uLire>.01){ float D=length(wpos(q,texture2D(tDepth,q).r)-cam);
          if(uLire>.01&&D>.15){ vec3 b=c; float n=1.; for(int i=1;i<${MINI ? 13 : 30};i++){ float a=float(i)*2.39996,ra=sqrt(float(i)/${MINI ? '13.' : '30.'})*.015*uLire; vec2 o=q+vec2(cos(a)/uAsp,sin(a))*ra; if(length(wpos(o,texture2D(tDepth,o).r)-cam)>.15){ b+=min(texture2D(tScene,o).rgb,vec3(3.)); n+=1.; } } c=b/n*mix(1.,.34,uLire); }
          if(${MINI ? 'false&&' : ''}f>0.&&D>7.&&uLire<.01&&pg<.01){ float ra=smoothstep(7.,55.,D)*.0021; vec3 b=c; for(int i=0;i<6;i++){ float a=float(i)*1.0472+.4; b+=min(texture2D(tScene,q+vec2(cos(a)/uAsp,sin(a))*ra).rgb,vec3(4.)); } c=mix(c,b/7.,.85*step(D,3000.)); }
          c*=mix(1.,occ(q),uAO*exp(-D*.055)*(f>0.?1.:.35)*smoothstep(.15,.3,D)); }
        c+=shaft(q)+texture2D(tBloom,q).rgb*.17;
        float e=abs(f)/(fwidth(f)*1.5+.0016); if(e<3.){ float b=exp(-e*e*.7); c=mix(c,c*.45+vec3(.35,.55,.6)*uSkyHor*.5,b*.75); }
        c*=1.-sh; c*=uExp;
        c=tone(c); float g=dot(c,vec3(.25,.6,.15)); c=mix(vec3(g),c,1.2); c=mix(c,c*c*(3.-2.*c),.42);
        vec2 z=(vUv-.5)*vec2(min(uAsp,1.6)/1.6,1.); c*=1.-dot(z,z)*.62;
        c=mix(c,c*vec3(.75,.12,.10),clamp(uAlerte*(1.-uLire)*smoothstep(.10,.55,dot(z,z)*1.9),0.,1.)); c=mix(c,pap,pg); c=pow(clamp(c,0.,1.),vec3(1./2.2));
        c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;
        gl_FragColor=vec4(c*uFade,1.); }`), { ...U, ...this.uI, ...this.uF });
  }
  resize(w, h) {
    this.w = w; this.h = h; const W = Math.max(2, Math.round(w * this.scale)), H = Math.max(2, Math.round(h * this.scale));
    for (const t of [this.rt, this.sh, this.fond, this.ao, ...(this.mips || [])]) t?.dispose();
    const o = { type: THREE.HalfFloatType, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: this.samples });
    this.rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
    this.sh = new THREE.WebGLRenderTarget(W >> 1, H >> 1, o); this.fond = new THREE.WebGLRenderTarget(W, H, o); this.ao = new THREE.WebGLRenderTarget(W >> 1, H >> 1, { depthBuffer: false });
    this.mips = []; for (let i = 1; i < 7; i++) this.mips.push(new THREE.WebGLRenderTarget(Math.max(2, W >> i), Math.max(2, H >> i), o));
    this.uF.uAsp.value = w / h; this.uF.uSh.value.set(2 / W, 2 / H);
  }
  blit(mat, target, clear = true) { quad.material = mat; this.r.setRenderTarget(target); this.r.autoClear = clear; this.r.render(quadScene, flat); this.r.autoClear = true; }
  render(camera, target = null) {
    const r = this.r;
    this.caustics.render(r);
    this.surface.position.set(camera.position.x, 0, camera.position.z);
    this.surface.renderOrder = camera.position.y < U.uWaterY.value - 0.4 ? -1 : 10;
    this.ombres.render(r, this.scene, camera.position);
    camera.layers.set(0); r.setRenderTarget(this.rt); r.setClearColor(0, 1); r.clear(); r.render(this.scene, camera);
    // copie du fond pour la réfraction, puis l'eau et tout ce qui est translucide par-dessus
    this.copy.uniforms.t.value = this.rt.texture; this.blit(this.copy, this.fond); this.surface.material.uniforms.tFond.value = this.fond.texture; this.surface.material.uniforms.uRes.value.set(1 / this.rt.width, 1 / this.rt.height);
    r.autoClear = false; camera.layers.set(1); r.setRenderTarget(this.rt); r.render(this.scene, camera); r.autoClear = true; camera.layers.enableAll();
    this.uI.uInv.value.copy(camera.projectionMatrixInverse).premultiply(camera.matrixWorld); this.uI.cam.value.copy(camera.position); this.uI.tDepth.value = this.rt.depthTexture;
    this.blit(this.shafts, this.sh); if (this.uF.uAO.value > 0) { this.ssao.uniforms.uPx.value.set(1 / this.ao.width, 1 / this.ao.height); this.blit(this.ssao, this.ao); }
    let src = this.rt;
    for (let i = 0; i < this.mips.length; i++) { this.down.uniforms.t.value = src.texture; this.down.uniforms.px.value.set(1 / src.width, 1 / src.height); this.down.uniforms.first.value = i ? 0 : 1; this.blit(this.down, this.mips[i]); src = this.mips[i]; }
    for (let i = this.mips.length - 1; i > 0; i--) { this.up.uniforms.t.value = this.mips[i].texture; this.up.uniforms.px.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); this.blit(this.up, this.mips[i - 1], false); }
    this.uF.tScene.value = this.rt.texture; this.uF.tShaft.value = this.sh.texture; this.uF.tBloom.value = this.mips[0].texture; this.uF.tAO.value = this.ao.texture;
    this.blit(this.final, target);
  }
}

// Trois moments de la journée ; on glisse de l'un à l'autre.
const c = (r, g, b) => V3(r, g, b);
export const HOURS = [
  { id: 'jour', nom: 'Plein jour', sun: V3(-0.5, 0.76, 0.36), col: c(2.5, 2.3, 1.95), amb: c(0.46, 0.52, 0.55), top: c(0.045, 0.2, 0.56), hor: c(0.5, 0.74, 0.88), cloud: c(1.15, 1.15, 1.15), water: c(0.008, 0.2, 0.385), night: 0, exp: 0.9 },
  { id: 'couchant', nom: 'Couchant', sun: V3(-0.62, 0.17, 0.74), col: c(2.9, 1.25, 0.5), amb: c(0.44, 0.38, 0.48), top: c(0.07, 0.1, 0.33), hor: c(0.95, 0.42, 0.24), cloud: c(0.95, 0.45, 0.38), water: c(0.05, 0.16, 0.27), night: 0.04, exp: 1.05 },
  { id: 'nuit', nom: 'Nuit', sun: V3(-0.42, 0.66, 0.5), col: c(0.26, 0.36, 0.52), amb: c(0.035, 0.06, 0.1), top: c(0.004, 0.009, 0.03), hor: c(0.018, 0.042, 0.085), cloud: c(0.045, 0.065, 0.11), water: c(0.002, 0.03, 0.062), night: 1, exp: 1.5 },
];
const S = { sun: V3(), col: V3(), amb: V3(), top: V3(), hor: V3(), cloud: V3(), water: V3(), night: 0, exp: 1, set: false };
export function setHour(i, k, sea) {
  const H = HOURS[i]; if (!S.set) { k = 1; S.set = true; }
  for (const n of ['sun', 'col', 'amb', 'top', 'hor', 'cloud', 'water']) S[n].lerp(H[n], k);
  S.night += (H.night - S.night) * k; S.exp += (H.exp - S.exp) * k;
  const s = U.uSunDir.value.copy(S.sun).normalize();
  const x = s.x / 1.333, z = s.z / 1.333; U.uSunRefr.value.set(x, Math.sqrt(1 - x * x - z * z), z);
  U.uSunCol.value.copy(S.col); U.uAmb.value.copy(S.amb); U.uSkyTop.value.copy(S.top); U.uSkyHor.value.copy(S.hor); U.uCloud.value.copy(S.cloud); U.uWater.value.copy(S.water); U.uNight.value = S.night;
  sea.uF.uExp.value = U.uExpo.value = S.exp;
}
