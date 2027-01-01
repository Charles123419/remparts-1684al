// Le « développement » de l'image, comme une photo : ombres douces dans les creux, ombres des nuages, halo de lumière, couleurs.
// Qualité 2 = tout ; 1 = ombres douces simples (téléphones) ; 0 = image directe. Elle baisse toute seule si l'appareil peine, et on réessaie deux jours après.
import { THREE, MOBILE, SUN, time } from './gfx.js';

/** Couleurs de pellicule : hautes lumières douces, verts et rouges moins criards, ombres un peu froides. */
const PELLICULE = `
vec3 pellicule(vec3 c){
  c*=1.72;const mat3 A=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
  c=A*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);c=clamp(B*c,0.,1.);
  float l=dot(c,vec3(.2126,.7152,.0722));float vert=clamp((c.g-max(c.r,c.b))*3.5,0.,1.),vif=clamp((max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)))*1.1,0.,1.);
  c=mix(vec3(l),c,.1+.96-vert*.12-vif*.10);c*=mix(vec3(.95,.99,1.07),vec3(1.025,1.,.965),smoothstep(0.,.55,l));return clamp(c,0.,1.);
}`;
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', PELLICULE + 'vec3 CustomToneMapping(vec3 color){return pellicule(color*toneMappingExposure);}');
export const TON = THREE.CustomToneMapping;

const V = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const POS = 'uniform highp sampler2D prof;uniform mat4 pI;vec3 vue(vec2 q,float d){vec4 p=pI*vec4(vec3(q,d)*2.-1.,1.);return p.xyz/p.w;}';
const passe = (f, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: 'precision highp float;varying vec2 u;' + f, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });

export class Developpement {
  constructor(R) {
    this.R = R; let q = MOBILE ? 1 : 2; try { const [s, le] = (localStorage.getItem('image') || '').split(','); if (/^[01]$/.test(s) && Date.now() - le < 2 * 864e5) q = Math.min(q, +s); } catch {} const gl = R.getContext();
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) q = 0; this.q = q; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.quad); this.taille = new THREE.Vector2(); this.sur = 0;
  }
  /** L'appareil peine : on simplifie. Renvoie faux s'il n'y a plus rien à simplifier. */
  baisse() { if (!this.q) return false; this.regle(this.q - 1); try { localStorage.setItem('image', this.q + ',' + Date.now()); } catch {} return true; }
  regle(q) { this.q = q; this.libere(); }
  libere() { for (const k of ['A', 'O', 'P', 'B', 'D']) { this[k]?.depthTexture?.dispose(); this[k]?.dispose(); this[k] = null; } for (const m of this.mats || []) m.dispose(); this.mats = null; this.w = 0; }
  prepare(w, h) {
    this.libere(); this.w = w; this.h = h; const q = this.q, hf = THREE.HalfFloatType, o = { depthBuffer: false, type: THREE.UnsignedByteType }, hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
    this.A = new THREE.WebGLRenderTarget(w, h, { type: hf, samples: 4, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) }); this.O = new THREE.WebGLRenderTarget(hw, hh, o); this.P = new THREE.WebGLRenderTarget(hw, hh, o);
    if (q > 1) { const bw = Math.ceil(w / 4), bh = Math.ceil(h / 4); this.B = new THREE.WebGLRenderTarget(bw, bh, { depthBuffer: false, type: hf }); this.D = new THREE.WebGLRenderTarget(bw, bh, { depthBuffer: false, type: hf }); }
    const t = v => ({ value: v }), px = new THREE.Vector2(1 / w, 1 / h), C = { prof: t(this.A.depthTexture), pI: t(new THREE.Matrix4()) };
    // Ombres douces : combien de matière y a-t-il autour de chaque point ?
    this.mO = passe(`${POS}uniform vec2 px;uniform float ech;
      void main(){float d=texture2D(prof,u).r;if(d>=.99999){gl_FragColor=vec4(1.);return;}vec3 p=vue(u,d);
        vec2 ex=vec2(px.x,0.),ey=vec2(0.,px.y);vec3 a=vue(u+ex,texture2D(prof,u+ex).r)-p,b=p-vue(u-ex,texture2D(prof,u-ex).r),c=vue(u+ey,texture2D(prof,u+ey).r)-p,e=p-vue(u-ey,texture2D(prof,u-ey).r);
        vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(e.z)?c:e));float z=-p.z,R=clamp(z*.05,.55,5.),r=min(R*ech/z,.16);vec2 g=floor(gl_FragCoord.xy);float no=fract(52.9829189*fract(dot(g,vec2(.06711056,.00583715))));
        float s=0.,s2=0.;for(int i=0;i<N;i++){float k=(float(i)+no)/float(N),w=float(i)*2.3999632+no*6.28318;vec2 o=u+vec2(cos(w)*px.x/px.y,sin(w))*r*k*(.25+.75*k);vec3 v=vue(o,texture2D(prof,o).r)-p;float vv=dot(v,v),vn=dot(v,n);float f=max(0.,1.-vv/(R*R));s+=f*f*max(0.,vn-.012*z*.12-.01)/(sqrt(vv)+.02);}
        float ao=clamp(1.-s*FORCE/float(N),0.,1.);gl_FragColor=vec4(ao,fract(z*.5),0.,1.);}`, { ...C, px: t(px), ech: t(1) }, { N: q > 1 ? 16 : 8, FORCE: '2.2' });
    this.mP = passe(`${POS}uniform sampler2D ao;uniform vec2 px;void main(){float z0=vue(u,texture2D(prof,u).r).z,s=0.,w=0.;for(int y=-2;y<2;y++)for(int x=-2;x<2;x++){vec2 o=u+(vec2(x,y)+.5)*px*2.;float z=vue(o,texture2D(prof,o).r).z,k=max(.0005,1.-abs(z-z0)/(.04*-z0+.15));s+=texture2D(ao,o).r*k;w+=k;}gl_FragColor=vec4(s/w,0.,0.,1.);}`, { ...C, ao: t(this.O.texture), px: t(px) });
    this.mB = passe('uniform sampler2D im;uniform vec2 px;void main(){vec3 s=vec3(0.);for(int y=0;y<2;y++)for(int x=0;x<2;x++){vec3 c=min(texture2D(im,u+(vec2(x,y)*2.-1.)*px).rgb,vec3(6.));float l=max(c.r,max(c.g,c.b));s+=c*max(0.,l-.95)/max(l,.01);}gl_FragColor=vec4(s*.25,1.);}', { im: t(this.A.texture), px: t(px) });
    this.mF = passe('uniform sampler2D im;uniform vec2 d;void main(){vec3 s=vec3(0.);float w=0.;for(int i=-6;i<=6;i++){float k=exp(-float(i*i)*.07);s+=texture2D(im,u+d*float(i)).rgb*k;w+=k;}gl_FragColor=vec4(s/w,1.);}', { im: t(null), d: t(new THREE.Vector2()) });
    this.mC = passe(`${POS}${PELLICULE}uniform sampler2D im,ao,halo;uniform vec2 px;uniform mat4 cM;uniform vec3 soleil,brume;uniform float t,nuages,expo,bf;
      float ha(vec2 p){p=fract(p*vec2(.1234,.4562));p+=dot(p,p+45.32);return fract(p.x*p.y*95.43);}float no(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ha(i),ha(i+vec2(1.,0.)),f.x),mix(ha(i+vec2(0.,1.)),ha(i+vec2(1.,1.)),f.x),f.y);}
      void main(){vec3 c=texture2D(im,u).rgb;float d=texture2D(prof,u).r;vec3 v=vue(u,d);vec3 w=(cM*vec4(v,1.)).xyz;
        #ifdef NET
        vec3 m=(texture2D(im,u+vec2(px.x,0.)).rgb+texture2D(im,u-vec2(px.x,0.)).rgb+texture2D(im,u+vec2(0.,px.y)).rgb+texture2D(im,u-vec2(0.,px.y)).rgb)*.25;c=max(c+clamp((c-m)*.45,-.25*c-.01,.25*c+.01),0.);
        #endif
        if(d<.99999){float z=length(v),loin=smoothstep(90.,520.,z);
          #ifdef NUAGES
          vec2 q=w.xz*.0052+vec2(t*.011,t*.006)+17.;float n=no(q)*.55+no(q*2.1+5.)*.3+no(q*4.7)*.15;c*=mix(vec3(1.),vec3(.60,.65,.74),smoothstep(.50,.68,n)*nuages*(1.-loin));
          #endif
          float a=texture2D(ao,u).r;a=mix(a,1.,loin);float l=dot(c,vec3(.3,.6,.1));a=mix(a,1.,smoothstep(.5,2.2,l)*.45);c*=mix(vec3(a*a*.35+a*.65),vec3(a),clamp(c/(l+.02)*.5,0.,1.));
          vec3 rd=normalize(w-cM[3].xyz);float s=pow(max(dot(rd,soleil),0.),5.);c+=brume*vec3(1.,.82,.58)*s*(1.-exp(-z*.0035))*.55;}
        #ifdef HALO
        c+=texture2D(halo,u).rgb*.16;
        #endif
        c=pellicule(c*expo);vec2 e=u-.5;c*=1.-dot(e,e)*.30;c=mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));c+=(ha(gl_FragCoord.xy*.37+fract(t)*9.)-.5)*.012;gl_FragColor=vec4(c,1.);}`,
    { ...C, im: t(this.A.texture), ao: t(this.P.texture), halo: t(this.B?.texture || null), px: t(px), cM: t(new THREE.Matrix4()), soleil: t(SUN), brume: t(new THREE.Color()), t: time, nuages: t(1), expo: t(1), bf: t(0) }, { NET: 1, NUAGES: 1, ...(q > 1 ? { HALO: 1 } : {}) });
    this.mats = [this.mO, this.mP, this.mB, this.mF, this.mC]; C.pI.value = this.pI = new THREE.Matrix4(); for (const m of [this.mO, this.mP, this.mC]) m.uniforms.pI.value = this.pI;
  }
  tire(m, cible) { this.quad.material = m; this.R.setRenderTarget(cible); this.R.render(this.sc, this.cam); }
  rendu(scene, cam, { nuages = 1 } = {}) {
    const R = this.R; if (!this.q) return R.render(scene, cam); const s = R.getDrawingBufferSize(this.taille); if (s.x !== this.w || s.y !== this.h) this.prepare(s.x, s.y);
    R.setRenderTarget(this.A); R.render(scene, cam); const auto = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false; this.pI.copy(cam.projectionMatrixInverse); this.mO.uniforms.ech.value = cam.projectionMatrix.elements[5] * .5; this.tire(this.mO, this.O); this.tire(this.mP, this.P);
    if (this.B) { this.tire(this.mB, this.B); const U = this.mF.uniforms; for (let i = 0; i < 2; i++) { U.im.value = this.B.texture; U.d.value.set((1 + i * 1.5) * 4 / this.w, 0); this.tire(this.mF, this.D); U.im.value = this.D.texture; U.d.value.set(0, (1 + i * 1.5) * 4 / this.h); this.tire(this.mF, this.B); } }
    const U = this.mC.uniforms; U.cM.value.copy(cam.matrixWorld); U.expo.value = R.toneMappingExposure; U.nuages.value = nuages; if (scene.fog) U.brume.value.copy(scene.fog.color); this.tire(this.mC, null); R.shadowMap.autoUpdate = auto;
    // Une seule fois : si l'image sort toute noire sur cet appareil, on revient à l'image directe.
    if (this.sur < 3 && ++this.sur === 3) { const gl = R.getContext(), p = new Uint8Array(4), L = [.2, .5, .8]; let n = 0; for (const x of L) for (const y of L) { gl.readPixels(x * s.x | 0, y * s.y | 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); n += p[0] + p[1] + p[2]; } if (n < 24 || gl.getError()) { this.regle(0); R.setRenderTarget(null); R.render(scene, cam); } }
  }
}
