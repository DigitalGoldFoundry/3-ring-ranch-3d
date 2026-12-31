/* Bull, rider, chute and dust. Everything is a pure function of ride progress p
   (0 = first section, 1 = second, ...), so when the page stops, the bull stops. */
window.createRide = function (canvas, lastStop, base = '', redraw = null) {
  const T = THREE, model = window.BULL_MODEL, V = (x, y, z) => new T.Vector3(x, y, z);
  const { sin, cos, PI, max, min, floor } = Math;
  const clamp = (v, a = 0, b = 1) => max(a, min(b, v));
  const smooth = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };

  /* ---- what the ride does: edit these ---- */
  // Buck phase at each stop. The whole number is bucks so far, the fraction is the pose:
  // .00 gather, .30 rear up, .50 full air, .72 front feet planted and kicking
  const stopPhase = [0.27, 2.5, 4.72, 7.3, 9.52];
  const stopYaw = [228, -168, -512, -748, -1196];      // degrees, spin direction and pose angle
  const cycle = {                                      // looping keyframes: [phase, value]
    clear: [[0, 0], [.16, 0], [.3, .02], [.4, .5], [.5, .78], [.6, .5], [.7, 0], [.86, 0]],
    pitch: [[0, .02], [.15, .3], [.3, .58], [.5, .06], [.72, -.62], [.87, -.28]],
    arch: [[0, -.1], [.15, .04], [.3, .1], [.5, -.16], [.72, .12], [.87, -.05]],
    neck: [[0, -.1], [.15, -.2], [.3, -.35], [.5, -.5], [.72, .1], [.87, -.25]],
    fsh: [[0, .1], [.15, .35], [.3, .62], [.5, .75], [.72, .72], [.87, .4]],
    fkn: [[0, -.15], [.15, -1], [.3, -1.55], [.5, -1.35], [.68, -.12], [.75, 0], [.87, -.1]],
    hip: [[0, .3], [.15, .05], [.3, -.55], [.5, -.5], [.72, -1.15], [.87, -.2]],
    stf: [[0, -.3], [.15, -.15], [.3, -.05], [.5, -.35], [.72, .55], [.87, -.2]],
    hok: [[0, .3], [.15, .2], [.3, .1], [.5, .5], [.72, -.85], [.87, .2]],
  };
  /* ----------------------------------------- */

  const key = (k, ph) => {                             // periodic Catmull-Rom with Hermite tangents
    const a = cycle[k], n = a.length; ph -= floor(ph);
    let i = n - 1; while (i >= 0 && a[i][0] > ph) i--;
    const at = (j) => { const w = floor(j / n), q = a[j - w * n]; return [q[0] + w, q[1]]; };
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)], d = p2[0] - p1[0], t = (ph - p1[0]) / d;
    const m1 = (p2[1] - p0[1]) / (p2[0] - p0[0]) * d, m2 = (p3[1] - p1[1]) / (p3[0] - p1[0]) * d, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * p2[1] + (t3 - t2) * m2;
  };
  const along = (arr, p) => { const i = min(arr.length - 2, floor(p)); return arr[i] + (arr[i + 1] - arr[i]) * (p - i); };

  const rand = (n) => { const s = sin(n * 127.1 + 11.7) * 43758.5453; return s - floor(s); };
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.outputEncoding = T.sRGBEncoding; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(26, 1, .1, 80);
  const C = (h) => new T.Color(h).convertSRGBToLinear();

  /* light: low warm sun, cool fill, strong edge light from behind, soft sky reflections */
  const sun = new T.DirectionalLight(0xffe2b8, 1.25); sun.position.set(-4.2, 7.2, 6.2); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -3.4, right: 3.4, top: 3.6, bottom: -3, near: 1, far: 20 });
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .022; sun.shadow.radius = 5; scene.add(sun);
  const edge = new T.DirectionalLight(0xffc27a, 1.5); edge.position.set(5, 5.5, -6); scene.add(edge);
  { const sky = new T.Scene(), g = new T.SphereGeometry(10, 32, 24), n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const y = g.attributes.position.getY(i) / 10, c = y > 0 ? C(0xb9b48a).lerp(C(0xcfdcea), Math.pow(y, .6)) : C(0xc49a6c).lerp(C(0x5f4226), Math.pow(-y, .5)); c.multiplyScalar(y > 0 ? 1.05 : .55); c.toArray(col, i * 3); }
    g.setAttribute('color', new T.BufferAttribute(col, 3)); sky.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })));
    const lamp = (x, y, z, w, h, k) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: C(0xfff0d8).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); sky.add(m); };
    lamp(-5, 6, 5, 4, 4, 6); lamp(6, 4, -5, 5, 3, 4); lamp(5, 2, 6, 3, 5, 1.2);
    const pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(sky, .03).texture; pm.dispose(); }

  /* Surfaces are painted in the shader from the resting position b, so detail stays sharp and moves with the skin.
     Each paint may change diffuseColor, H (height, for relief), R (roughness factor). */
  const hex = (h) => { const c = C(h); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; };
  const lib = `varying vec3 vBind; varying float vAO;
    float hash3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
      return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);}
    float fbm(vec3 p){return vn(p)*.55+vn(p*2.1+3.)*.28+vn(p*4.3+7.)*.17;}
    float blob(vec3 p,vec3 c,vec3 r){return length((p-c)/r);}
    float ringD(vec2 p,float s){p/=s;float d=min(min(abs(length(p-vec2(-.55,-.28))-.5),abs(length(p-vec2(.55,-.28))-.5)),abs(length(p-vec2(0.,.3))-.5));return d*s;}
    vec3 relief(vec3 p,vec3 n,float h){vec3 sx=dFdx(p),sy=dFdy(p);vec3 r1=cross(sy,n),r2=cross(n,sx);float det=dot(sx,r1);vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);return normalize(abs(det)*n-g);}`;
  const paints = {
    none: '',
    hide: `
      float grain=vn(b*vec3(70.,210.,210.)), clump=vn(b*vec3(24.,60.,60.));
      H+=grain*.00025+clump*.0009;
      float neck=smoothstep(.62,.8,b.x)*smoothstep(1.22,1.06,b.x); // folds of loose skin
      H+=neck*.0045*sin(b.x*62.+b.y*16.+4.*vn(b*9.)); 
      float rib=smoothstep(-.5,-.3,b.x)*smoothstep(.22,.05,b.x)*smoothstep(.8,.95,b.y)*smoothstep(1.4,1.25,b.y); H+=rib*.0016*sin(b.x*52.+b.y*9.);
      float poll=smoothstep(.17,.06,distance(b,vec3(1.27,1.5,0.))); H+=poll*.012*vn(b*vec3(55.,38.,55.));
      vec3 coat=mix(${hex(0x0d0a0a)},${hex(0x2a1f1b)},smoothstep(.95,1.6,b.y)*.55+.3*clump-.08); // black hide, sun-browned along the top
      coat*=.75+.5*grain;
      float az=abs(b.z),al=clamp((b.x-1.2)/.4,0.,1.);
      diffuseColor.rgb=coat; float scar=smoothstep(.77,.8,vn(b*19.))*smoothstep(.6,.7,vn(b*70.)); diffuseColor.rgb=mix(diffuseColor.rgb,${hex(0x4a3b33)},scar*.6);
      float nose=smoothstep(1.578,1.6,b.x+.25*(b.y-1.08)+.02*(vn(b*30.)-.5)); // wet muzzle
      vec3 pink=mix(${hex(0x2b2220)},${hex(0x151010)},fbm(b*22.));
      diffuseColor.rgb=mix(diffuseColor.rgb,pink,nose); R=mix(R,.42,nose); H=mix(H,.0022*vn(b*120.),nose);
      float nos=length((vec3(b.x-1.662,b.y-1.09,az-.056))*vec3(1.,1.25,1.)); diffuseColor.rgb*=mix(.12,1.,smoothstep(.016,.034,nos));
      float lip=abs(b.y-(1.022+.1*(1.6-b.x)))+step(b.x,1.46)*9.; diffuseColor.rgb*=mix(.25,1.,smoothstep(.002,.009,lip)); H-=.006*smoothstep(.012,0.,lip);
      float lid=length(vec3(b.x-1.355,b.y-1.38,az-.14)); diffuseColor.rgb*=mix(.18,1.,smoothstep(.034,.052,lid));
      if(b.y>1.36&&b.y<1.47&&az>.15&&b.x<1.22) diffuseColor.rgb=mix(diffuseColor.rgb,${hex(0x3a2a26)},smoothstep(1.125,1.15,b.x)*smoothstep(.38,.3,az)*.8);
      float tuft=smoothstep(.74,.66,b.y)*step(b.x,-1.08); diffuseColor.rgb=mix(diffuseColor.rgb,${hex(0x120907)}*(.6+1.*vn(b*vec3(160.,9.,160.))),tuft); H+=tuft*.002*vn(b*vec3(120.,6.,120.));
      diffuseColor.rgb=mix(diffuseColor.rgb,${hex(0x9a6238)},smoothstep(.5,.08,b.y)*.5*fbm(b*8.)); // dust on the legs`,
    hoof: `diffuseColor.rgb*=.75+.5*vn(b*vec3(14.,90.,14.)); H+=.0015*sin(b.y*230.); diffuseColor.rgb=mix(diffuseColor.rgb,${hex(0x9a6238)},smoothstep(.06,.0,b.y)*.5);`,
    horn: `float t=clamp((abs(b.z)-.1)/.4,0.,1.),g=vn(b*18.); vec3 c=mix(${hex(0x4a3c30)},${hex(0xd8bd8c)},smoothstep(.1,.42,t+.1*g)); c=mix(c,${hex(0x241914)},smoothstep(.62,.7,t+.06*g)); c=mix(c,${hex(0xb08a55)},smoothstep(.86,.93,t+.05*g)); diffuseColor.rgb=c*(.8+.35*g);
      H+=.002*sin(abs(b.z)*150.+6.*g)*smoothstep(.34,.12,abs(b.z)); R=.8;`,
    shirt: `float wv=vn(b*vec3(260.)); H+=.0006*wv; diffuseColor.rgb*=(.86+.22*wv)*(.82+.34*fbm(b*9.));`,
    vest: `float g=fbm(b*30.); H+=.0028*g; diffuseColor.rgb*=.6+.8*g; float az=abs(b.z);
      float pad=min(abs(az-.115),abs(b.y-.47)+step(az,.115)*9.); H-=.004*smoothstep(.01,0.,pad); diffuseColor.rgb*=mix(.4,1.,smoothstep(.0,.006,pad));
      float zip=az+step(b.x,.05)*9.; H-=.005*smoothstep(.012,.0,zip); diffuseColor.rgb=mix(diffuseColor.rgb,${hex(0x5d5a58)},smoothstep(.005,.003,zip));
      float rr=ringD(vec2(b.z,b.y-.5),.062)+step(-.05,b.x)*9.; diffuseColor.rgb=mix(diffuseColor.rgb,${hex(0xf1ede4)},smoothstep(.0085,.006,rr));
      float r2=min(ringD(vec2(b.z-.075,b.y-.56),.026),ringD(vec2(az-.115,b.y-.675),.02))+step(b.x,.02)*9.; diffuseColor.rgb=mix(diffuseColor.rgb,${hex(0xf1ede4)},smoothstep(.005,.003,r2)); R=.75+.5*g;`,
    denim: `float tw=sin((b.x+b.y+b.z)*620.); H+=.0004*tw; float f=fbm(b*11.); diffuseColor.rgb*=.62+.75*f; float az=abs(b.z);
      float wear=smoothstep(.16,.02,distance(vec3(b.xy,az),vec3(.45,-.05,.44))); diffuseColor.rgb=mix(diffuseColor.rgb,${hex(0x93aab2)},wear*.6*f); diffuseColor.rgb=mix(diffuseColor.rgb,${hex(0x8a6a48)},smoothstep(.5,.75,fbm(b*6.+4.))*.35);
      float belt=smoothstep(.026,.022,abs(b.y-.155)); float bead=floor((atan(b.z,b.x)+3.2)*20.)+floor(b.y*90.); vec3 bc=mix(${hex(0x1a1210)},${hex(0xa32a1e)},step(.5,fract(bead*.5))); bc=mix(bc,${hex(0xd9c9a8)},step(.8,fract(bead*.2)));
      diffuseColor.rgb=mix(diffuseColor.rgb,bc,belt); H+=.004*belt; R=mix(1.,.6,belt);`,
    crewDenim: `float f=fbm(b*12.); diffuseColor.rgb*=.65+.7*f; float belt=smoothstep(.022,.018,abs(b.y-.12)); diffuseColor.rgb=mix(diffuseColor.rgb,${hex(0x2a1a12)},belt); H+=.004*belt;`,
    helmet: `float az=abs(b.z); H+=.0004*vn(b*90.); float vent=max(smoothstep(.011,.006,abs(az-.05))*step(.02,abs(fract(b.x*13.)-.5)-.18),0.)*step(1.03,b.y); diffuseColor.rgb*=1.-.85*vent;
      float seam=abs(b.x+.005+.02*b.y); diffuseColor.rgb*=mix(.4,1.,smoothstep(.001,.004,seam)); R=1.+.8*vn(b*40.);`,
    glove: `float g=fbm(b*34.); H+=.0014*g; diffuseColor.rgb*=.6+.8*g; float tape=smoothstep(.168,.172,b.y); diffuseColor.rgb=mix(diffuseColor.rgb,${hex(0xe6e2da)}*(.8+.25*vn(b*120.)),tape);`,
    skin: `float f=fbm(b*20.); H+=.0006*vn(b*150.); diffuseColor.rgb*=1.0+.3*f;`,
    plank: `float n=fbm(b*vec3(3.,30.,30.)),s=fbm(b*4.); H+=.003*n; diffuseColor.rgb*=.5+1.*n; diffuseColor.rgb=mix(diffuseColor.rgb,${hex(0x8a6446)},smoothstep(1.,.1,b.y)*.55*s+smoothstep(.62,.72,s)*.4); R=1.1;`,
    sheet: `float s=fbm(b*2.4),n=vn(b*30.); diffuseColor.rgb=mix(diffuseColor.rgb*(.7+.6*s),${hex(0x5e4636)},smoothstep(.45,.75,s+.12*n)*.6); diffuseColor.rgb=mix(diffuseColor.rgb,${hex(0x8f7357)},smoothstep(1.1,0.,b.y)*.65); R=1.1;`,
    dirt: `float d=length(b.xy); vec2 p=b.xy; float a=fbm(vec3(p*1.1,0.)),c=fbm(vec3(p*5.,3.)),e=vn(vec3(p*22.,7.)),k=vn(vec3(p*60.,1.)); float fd=smoothstep(26.,4.,d); // churned arena dirt
      float lump=smoothstep(.58,.8,e)*fd; H+=(.07*c+.035*e*fd+.012*k*fd+.03*lump); diffuseColor.rgb*=.5+.36*a+.36*c+.22*e*fd+.14*(k-.5)*fd+.12*lump; diffuseColor.rgb=mix(diffuseColor.rgb,${hex(0x5e4129)},smoothstep(.54,.34,c)*.5);`,
    leather: `float g=fbm(b*34.); H+=.0016*g; diffuseColor.rgb*=.6+.75*fbm(b*11.); float az=abs(b.z);
      float s1=abs(b.y+.47-.028*sin(b.x*42.)); diffuseColor.rgb=mix(diffuseColor.rgb,${hex(0xd9a866)},smoothstep(.0035,.0015,min(s1,abs(s1-.012))));
      diffuseColor.rgb=mix(diffuseColor.rgb,${hex(0x1c0f0a)},smoothstep(-.634,-.64,b.y)); R=.7+.4*g;`,
    face: `float f=fbm(b*24.),az=abs(b.z); H+=.0007*vn(b*190.); diffuseColor.rgb*=1.2+.24*f;
      diffuseColor.rgb=mix(diffuseColor.rgb,${hex(0xb8604a)},.35*smoothstep(.05,.015,distance(vec3(b.x,b.y,az),vec3(.15,.88,.045)))+.3*smoothstep(.03,.0,distance(b,vec3(.19,.88,0.))));
      float jaw=smoothstep(.865,.835,b.y)*step(.0,b.x)*smoothstep(.77,.8,b.y); float mst=smoothstep(.008,.004,abs(b.y-(.8655-.22*az*az*20.)))*step(.13,b.x)*step(az,.036);
      diffuseColor.rgb=mix(diffuseColor.rgb,${hex(0x3a2016)},jaw*(.12+.25*vn(b*260.))+mst*.7);
      float lp=smoothstep(.003,.0012,abs(b.y-.8445))*step(.14,b.x)*step(az,.026); diffuseColor.rgb=mix(diffuseColor.rgb,${hex(0x4a1d16)},lp);
      float br=smoothstep(.0055,.0025,abs(b.y-(.941-.16*abs(az-.03))))*step(.012,az)*step(az,.056)*step(.11,b.x); diffuseColor.rgb=mix(diffuseColor.rgb,${hex(0x2c170f)},br*.9); R=.9;`,
    hair: `float s=vn(b*vec3(40.,40.,240.)); diffuseColor.rgb*=.6+.8*s; H+=.003*s;`,
    rag: `vec2 q=vec2(atan(b.z,b.x)*.09,b.y); q=fract(q*48.)-.5; diffuseColor.rgb=mix(diffuseColor.rgb,${hex(0xfff3d8)},smoothstep(.2,.14,length(q))); H+=.0005*vn(b*250.);`,
    felt: `float f=vn(b*230.); H+=.0005*f; diffuseColor.rgb*=.9+.14*f+.1*(fbm(b*20.)-.5);`,
    rope: `vec3 q=b; float s=sin((q.x+q.y*1.4+q.z*1.4)*170.); H+=.004*s; diffuseColor.rgb*=.72+.28*s*.5+.2;`,
    pipe: `float r=fbm(b*7.),s=vn(b*70.); float worn=smoothstep(.68,.76,r*.8+s*.3); diffuseColor.rgb=mix(diffuseColor.rgb*(.86+.2*s),${hex(0x7d8794)},worn*.55); R=1.+worn*.9;`,
  };
  const surface = (color, { paint = 'none', rough = .8, metal = 0, env = .55, side = T.FrontSide } = {}) => {
    const m = new T.MeshStandardMaterial({ color: C(color), roughness: rough, metalness: metal, envMapIntensity: env, side });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind; varying float vAO;\n#ifdef USE_SKINNING\nattribute float ao;\n#endif')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind=position;\n#ifdef USE_INSTANCING\nvBind=(instanceMatrix*vec4(position,1.)).xyz;\n#endif\n vAO=1.;\n#ifdef USE_SKINNING\nvAO=ao;\n#endif');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + lib)
        .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 b=vBind; float H=0.,R=1.;{' + paints[paint] + '\n}')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*R,.08,1.);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=relief(-vViewPosition,normal,H' + (paint == 'dirt' ? '' : '*smoothstep(.0125,.0025,length(fwidth(vBind)))') + ');')
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nfloat occ=mix(.18,1.,vAO); reflectedLight.indirectDiffuse*=occ; reflectedLight.indirectSpecular*=occ*occ; reflectedLight.directDiffuse*=mix(.55,1.,vAO); reflectedLight.directSpecular*=occ;');
    };
    m.customProgramCacheKey = () => paint; return m;
  };
  const metalMat = (c = 0xd8c49a, rough = .28) => surface(c, { metal: 1, rough, env: 1.1 });

  /* ---- skinned meshes ---- */
  const bytes = (s, A) => new A(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer);
  const skeleton = (def) => {
    const b = {}, inv = [];
    for (const k in def) { const [par, x, y, z] = def[k], o = b[k] = new T.Bone(); const q = par ? def[par] : [0, 0, 0, 0]; o.position.set(x - q[1], y - q[2], z - q[3]); if (par) b[par].add(o); inv.push(new T.Matrix4().makeTranslation(-x, -y, -z)); }
    return { b, s: new T.Skeleton(Object.values(b), inv) };
  };
  const skin = (m, sk, mat) => {
    const g = new T.BufferGeometry(), P = bytes(m.pos, Int16Array), N = bytes(m.nor, Int8Array);
    g.setAttribute('position', new T.BufferAttribute(Float32Array.from(P, (v) => v / 1e4), 3));
    g.setAttribute('normal', new T.BufferAttribute(Float32Array.from(N, (v) => v / 127), 3));
    g.setAttribute('skinIndex', new T.BufferAttribute(bytes(m.si, Uint8Array), 4));
    g.setAttribute('skinWeight', new T.BufferAttribute(Float32Array.from(bytes(m.sw, Uint8Array), (v) => v / 255), 4));
    g.setAttribute('ao', new T.BufferAttribute(bytes(m.ao, Uint8Array), 1, true));
    g.setIndex(new T.BufferAttribute(bytes(m.idx, Uint16Array), 1));
    const o = new T.SkinnedMesh(g, mat); o.frustumCulled = false; o.castShadow = o.receiveShadow = true;
    scene.add(o); o.bind(sk.s, new T.Matrix4()); return o;
  };
  const solid = (geo, mat, parent, bindAt) => { const o = new T.Mesh(geo, mat); o.castShadow = o.receiveShadow = true; if (bindAt) o.position.set(-bindAt[1], -bindAt[2], -bindAt[3]); parent.add(o); return o; };

  const bull = new T.Group(); scene.add(bull);
  const bk = skeleton(model.bones), b = bk.b; bull.add(b.hips);
  const hideMat = surface(0x34201b, { paint: 'hide', rough: .56, env: .8 });
  skin(model.bull.body, bk, hideMat); skin(model.bull.head, bk, hideMat); skin(model.bull.hoof, bk, surface(0x2a1b15, { paint: 'hoof', rough: .5 }));

  const tube = (pts, r0, r1, seg = 24) => {            // tapered tube
    const c = new T.CatmullRomCurve3(pts.map((p) => V(...p))), g = new T.TubeGeometry(c, seg, 1, 12), a = g.attributes.position;
    for (let i = 0; i <= seg; i++) { const o = c.getPointAt(i / seg), r = r0 + (r1 - r0) * (i / seg) ** 1.3; for (let j = 0; j <= 12; j++) { const n = i * 13 + j; a.setXYZ(n, o.x + (a.getX(n) - o.x) * r, o.y + (a.getY(n) - o.y) * r, o.z + (a.getZ(n) - o.z) * r); } }
    return g;
  };
  const hornMat = surface(0xe9d3a8, { paint: 'horn', rough: .5, env: .8 }), eyeMat = surface(0x120806, { rough: .1, env: 1.6 }), glint = new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  for (const s of [1, -1]) {
    solid(tube([[1.17, 1.49, .1 * s], [1.175, 1.515, .23 * s], [1.21, 1.55, .37 * s], [1.27, 1.6, .49 * s]], .064, .03, 40), hornMat, b.head, model.bones.head);
    const tip = solid(new T.SphereGeometry(.03, 16, 12), surface(0xa8834f, { rough: .5 }), b.head); tip.position.set(1.27 - 1.16, 1.6 - 1.42, .49 * s); tip.scale.setScalar(1);
    const eye = solid(new T.SphereGeometry(.034, 24, 18), eyeMat, b.head); eye.position.set(1.354 - 1.16, 1.379 - 1.42, .131 * s); eye.castShadow = false;
    const g = solid(new T.SphereGeometry(.0055, 8, 8), glint, b.head); g.position.set(1.364 - 1.16, 1.393 - 1.42, .161 * s); g.castShadow = false;
  }
  const loop = (pts, r) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => V(...p)), true), 160, r, 10, true);
  const ropeMat = surface(0xa58c62, { paint: 'rope', rough: .95 });
  solid(loop(model.rope, .017), ropeMat, b.chest, model.bones.chest); solid(loop(model.rope.map(([x, y, z]) => [x - .036, y, z]), .015), ropeMat, b.chest, model.bones.chest);
  const flankAt = new T.Group(); flankAt.position.copy(b.belly.position); b.hips.add(flankAt); solid(loop(model.flank, .015), ropeMat, flankAt, model.bones.belly);
  const bell = solid(new T.LatheGeometry([[0, .075], [.028, .072], [.036, .05], [.05, -.03], [.062, -.07], [.055, -.07], [.04, -.03]].map((p) => new T.Vector2(...p)), 24), surface(0xc9973a, { metal: 1, rough: .35, env: 1, side: T.DoubleSide }), b.chest); bell.position.set(.045, -.63, 0);

  function w0(n, a, e) { const x = n.getX(a) + n.getX(e), y = n.getY(a) + n.getY(e), z = n.getZ(a) + n.getZ(e), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(e, x / l, y / l, z / l); } // close a seam

  /* ---- rider ---- */
  const rk = skeleton(model.rider), r = rk.b, seat = new T.Group();
  seat.position.set(model.seat[0] + .15, model.seat[1] - 1.2, 0); seat.scale.setScalar(1.1); b.belly.add(seat); seat.add(r.pelvis);
  const skinTone = 0xd79a78, wear = {
    shirt: surface(0x8d9a9f, { paint: 'shirt', rough: .92 }), arms: surface(skinTone, { paint: 'skin', rough: .6 }), vest: surface(0x1b1b1d, { paint: 'vest', rough: .42, env: .9, side: T.DoubleSide }), pants: surface(0x4c6d7c, { paint: 'denim', rough: .95 }),
    boots: surface(0x5c3018, { paint: 'leather', rough: .55, env: .8 }), face: surface(0xe6b08e, { paint: 'face', rough: .6 }), hand: surface(skinTone, { paint: 'skin', rough: .62 }),
    helmet: surface(0x101318, { paint: 'helmet', rough: .24, env: 1.2 }), glove: surface(0x161414, { paint: 'glove', rough: .7 }),
  };
  for (const k in model.man) skin(model.man[k], rk, wear[k]);
  for (const s of [1, -1]) { // eyes
    const e = solid(new T.SphereGeometry(.0112, 16, 12), surface(0xcfc0ae, { rough: .3 }), r.skull); e.scale.y = .52; e.position.set(.1535 - .05, .914 - .76, .0305 * s); e.castShadow = false;
    const i = solid(new T.SphereGeometry(.0068, 12, 10), eyeMat, r.skull); i.scale.y = .8; i.position.set(.1595 - .05, .913 - .76, .031 * s); i.castShadow = false;
  }
  const buckle = solid(new T.SphereGeometry(1, 28, 16), metalMat(0xe2b553, .25), r.pelvis); buckle.scale.set(.012, .034, .046); buckle.position.set(.165, .07, 0); buckle.rotation.z = .15;

  { // face cage and chin cup
    const steel = surface(0x9a9ea3, { metal: .9, rough: .32, env: 1 }), at = (y, k = 1) => (a) => [.055 + .15 * k * Math.cos(a) - .05, y - .76, .108 * k * Math.sin(a)];
    [[.925, .98], [.9, 1.02], [.873, 1.04], [.846, 1.03], [.82, .98], [.797, .88]].forEach(([y, k]) => solid(tube(Array.from({ length: 13 }, (_, i) => at(y, k)((i / 12 - .5) * 2.5)), .0024, .0024, 30), steel, r.skull));
    for (const a of [-.95, -.5, -.17, .17, .5, .95]) solid(tube([[.94, .97], [.9, 1.02], [.873, 1.04], [.846, 1.03], [.797, .88]].map(([y, k]) => at(y, k)(a)), .0024, .0024, 20), steel, r.skull);
    const cup = solid(new T.SphereGeometry(1, 20, 14), surface(0xe9e6df, { rough: .6 }), r.skull); cup.scale.set(.028, .02, .04); cup.position.set(.145 - .05, .808 - .76, 0);
    for (const s of ['L', 'R']) { const h = r['foot' + s], z = s == 'L' ? 1 : -1, sp = metalMat(0xcfcabd, .3);
      const yoke = solid(new T.TorusGeometry(.043, .0055, 8, 24, PI), sp, h); yoke.rotation.set(PI / 2, 0, PI / 2); yoke.position.set(-.012, -.045, -.006 * z);
      const strap = solid(new T.TorusGeometry(.052, .009, 8, 24), surface(0xb5762c, { rough: .7 }), h); strap.rotation.set(PI / 2, .2, 0); strap.position.set(.02, .0, .004 * z);
      const star = solid(new T.CylinderGeometry(.021, .021, .004, 8), sp, h); star.rotation.x = PI / 2; star.position.set(-.09, -.045, -.006 * z);
      const shank = solid(new T.CylinderGeometry(.005, .005, .035, 8), sp, h); shank.rotation.z = PI / 2; shank.position.set(-.068, -.045, -.006 * z); }
  }

  /* ---- chute ---- */
  /* Arena: everything here sits in one group. Its origin is the middle of the ring, the chutes are along the back rail. */
  const arena = new T.Group(); scene.add(arena); const rail = -6.5, runs = { steel: [], dark: [], rust: [] };
  const pipe = (set, a, c, rad) => { const A = V(...a), Z = V(...c); const o = new T.Object3D(); o.position.copy(A).lerp(Z, .5); o.quaternion.setFromUnitVectors(V(0, 1, 0), Z.clone().sub(A).normalize()); o.scale.set(rad, A.distanceTo(Z), rad); o.updateMatrix(); runs[set].push(o.matrix); };
  const steel = surface(0x26303c, { paint: 'pipe', rough: .45, metal: .35, env: 1 }), dark = surface(0x15191f, { paint: 'pipe', rough: .5, metal: .3, env: .9 }), rust = surface(0x5a3324, { rough: .95 });
  const box = (w, h, d, x, y, z, mat, parent = arena) => { const g = new T.BoxGeometry(w, h, d); g.translate(x, y, z); const o = solid(g, mat, parent); return o; };
  const plank = surface(0x23262b, { paint: 'plank', rough: .95 }), sheet = surface(0x30343a, { paint: 'sheet', rough: .9 }), black = surface(0x0f1216, { paint: 'sheet', rough: .8 });
  const rails = [.3, .62, .94, 1.26, 1.58, 1.88];
  for (const [x0, x1] of [[-15, -4.1], [4.1, 11]]) { for (const y of rails) pipe('steel', [x0, y, rail], [x1, y, rail], .03); for (let x = x0; x <= x1; x += 2.72) pipe('steel', [x, 0, rail], [x, 2, rail], .042); }
  for (let x = -15; x < 11; x += 3) { for (const y of [.35, .7, 1.05, 1.4, 1.7]) pipe('rust', [x, y, rail - 2.9], [x + 2.9, y, rail - 2.9], .028); pipe('rust', [x, 0, rail - 2.9], [x, 1.75, rail - 2.9], .04); } // holding pens behind
  const swing = {};                                    // the two chutes, one on each side of the centre
  for (const [name, cx, open] of [['left', -2.55, 0], ['right', 2.55, 1]]) {
    const a = cx - 1.45, z = cx + 1.45, back = rail - .95;
    for (const x of [a, z]) { pipe('dark', [x, 0, rail], [x, 2.35, rail], .065); pipe('dark', [x, 0, back], [x, 2.35, back], .055); pipe('dark', [x, 2.1, rail], [x, 2.1, back], .035); pipe('dark', [x, 1.7, rail], [x, 1.7, back], .035); }
    box(2.8, 1.55, .04, cx, .82, back, black); for (const y of [1.68, 1.95, 2.25]) pipe('dark', [a, y, back], [z, y, back], .035);
    box(3.1, .07, .85, cx, .98, back - .5, plank); for (const y of [1.55, 2.02]) pipe('dark', [a - .1, y, back - .95], [z + .1, y, back - .95], .03); // walkway for the crew
    const g = swing[name] = new T.Group(); g.position.set(z - .07, 0, rail); arena.add(g); const L = -2.72, set = [];
    const bar = (p, q, rad) => { const A = V(...p), Z = V(...q), o = solid(new T.CylinderGeometry(rad, rad, A.distanceTo(Z), 12), dark, g); o.position.copy(A).lerp(Z, .5); o.quaternion.setFromUnitVectors(V(0, 1, 0), Z.sub(A).normalize()); };
    for (const y of [.25, .55, .85, 1.15, 1.45, 1.75, 1.98]) bar([-.04, y, 0], [L, y, 0], .032); for (const x of [-.04, L * .34, L * .67, L]) bar([x, .2, 0], [x, 2.02, 0], .036);
    if (!open) box(2.5, 1.5, .02, L / 2, 1, -.05, black, g);
  }
  // centre section between the chutes: planks up top, scuffed sheet below
  for (const y of [1.2, 1.5, 1.8]) box(2.12, .2, .05, 0, y, rail, plank); box(2.12, .98, .05, 0, .54, rail, sheet); for (const x of [-1.07, 1.07]) pipe('dark', [x, 0, rail], [x, 2.05, rail], .05);
  { const unit = new T.CylinderGeometry(1, 1, 1, 10); for (const [k, m] of [['steel', steel], ['dark', dark], ['rust', rust]]) { const o = new T.InstancedMesh(unit, m, runs[k].length); runs[k].forEach((x, i) => o.setMatrixAt(i, x)); o.frustumCulled = false; o.castShadow = k != 'rust'; o.receiveShadow = true; arena.add(o); } }
  const sc = document.createElement('canvas'); sc.width = 1024; sc.height = 256; const tex = new T.CanvasTexture(sc); tex.encoding = T.sRGBEncoding; tex.anisotropy = 8;
  const drawSign = () => { const c = sc.getContext('2d'), g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#b52c1c'); g.addColorStop(1, '#8f1f12'); c.fillStyle = g; c.fillRect(0, 0, 1024, 256);
    for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${i % 2 ? '40,8,4' : '255,190,150'},${.03 + .05 * rand(i)})`; c.fillRect(rand(i + 1) * 1024, rand(i + 2) * 256, 30 + rand(i + 3) * 240, 1 + rand(i + 4) * 2); }
    c.strokeStyle = '#f3e0ba'; c.lineWidth = 5; c.strokeRect(24, 24, 976, 208); c.lineWidth = 2; c.strokeRect(36, 36, 952, 184);
    c.font = '112px Bevan, "Rockwell Extra Bold", Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#4a0e07'; c.fillText('3 Ring Ranch', 516, 139, 890); c.fillStyle = '#f8e9c8'; c.fillText('3 Ring Ranch', 512, 134, 890); tex.needsUpdate = true; };
  drawSign();
  const signSide = surface(0x3a0f08, { rough: .8 });
  for (const cx of [-2.55, 2.55]) { const board = new T.Mesh(new T.BoxGeometry(2.3, .56, .06), [signSide, signSide, signSide, signSide, new T.MeshStandardMaterial({ map: tex, roughness: .6, envMapIntensity: .6 }), signSide]); board.position.set(cx, 3.62, rail - .95); board.castShadow = true; arena.add(board);
    for (const s of [-1, 1]) { const o = solid(new T.CylinderGeometry(.045, .045, 1.9, 12), dark, arena); o.position.set(cx + s * 1.3, 3, rail - .95); } }
  { // the oaks behind the arena
    const t = new T.TextureLoader().load(base + 'oaks.webp', () => { oaks.visible = true; if (redraw) redraw(); }); t.encoding = T.sRGBEncoding; t.minFilter = T.LinearFilter; t.generateMipmaps = false;
    var oaks = new T.Mesh(new T.PlaneGeometry(94, 13.4), new T.MeshBasicMaterial({ map: t, color: C(0xf2ecd8), toneMapped: false })); oaks.position.set(4, 5.6, -17); oaks.visible = false; scene.add(oaks); }

  /* ---- people: chute crew, gate man and bullfighters ---- */
  const people = [], capGeo = new T.SphereGeometry(1, 24, 12, 0, PI * 2, 0, PI / 2), billGeo = (() => { const g = new T.CylinderGeometry(1, 1, .05, 24, 1, false, 0, PI), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const z = a.getZ(i); a.setY(i, a.getY(i) - .22 * z * z); } g.computeVertexNormals(); return g; })();
  const person = (o) => {
    const k = skeleton(model.crewBones), root = new T.Group(); root.add(k.b.pelvis); scene.add(root); const tone = o.skin || skinTone;
    for (const [m, mat] of [['tee', surface(o.tee, { paint: 'shirt', rough: .92 })], ['arms', surface(tone, { paint: 'skin', rough: .65 })], ['jeans', surface(o.jeans, { paint: 'crewDenim', rough: .95 })], ['boots', surface(0x4a2f1c, { rough: .7 })], ['face', surface(tone, { paint: 'skin', rough: .65 })]]) { const s = skin(model.crew[m], k, mat); s.castShadow = !!o.ring; }
    if (o.vest) skin(model.man.vest, k, wear.vest);
    const cm = surface(o.cap, { paint: 'felt', rough: .9 }), cap = solid(capGeo, cm, k.b.skull), bill = solid(billGeo, cm, k.b.skull); cap.scale.set(.108, .1, .093); cap.position.set(.005, .185, 0); bill.scale.set(.105, .16, .078); bill.position.set(.075, .19, 0); bill.rotation.set(0, 0, -.12);
    const hair = solid(new T.SphereGeometry(1, 20, 14), surface(o.hair || 0x2e1c12, { rough: .9 }), k.b.skull); hair.scale.set(.085, .085, .087); hair.position.set(-.018, .145, 0);
    let blot = null; if (o.ring) { blot = new T.Mesh(new T.CircleGeometry(.5, 32), blotMat); blot.rotation.x = -PI / 2; blot.position.y = .012; scene.add(blot); }
    const p = { ...o, root, b: k.b, blot }; people.push(p); return p; };
  const blotTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(30,14,6,.65)'); g.addColorStop(1, 'rgba(30,14,6,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })(), blotMat = new T.MeshBasicMaterial({ map: blotTex, transparent: true, depthWrite: false, toneMapped: false });
  // helpers in the ring: where each one stands at every stop [x, z]
  person({ ring: 'run', tee: 0xd9d6cf, jeans: 0x23252b, cap: 0x5d5138, vest: 1, at: [[-3.7, .5], [-2.5, -2.6], [-2.35, -3.4], [-2.6, -2.4], [-2.4, -3.1]] });
  person({ ring: 'run', tee: 0x9c2f22, jeans: 0x3d5877, cap: 0x17181b, vest: 1, skin: 0xb87a58, at: [[5.2, .8], [2.35, -3.1], [2.5, -2.2], [2.35, -3.3], [2.4, -2.5]] });
  person({ ring: 'rope', tee: 0x202226, jeans: 0x5b83ad, cap: 0xe4e1d8, fixed: [-.72, rail + .5] });
  person({ deck: 1, tee: 0x2f8fa3, jeans: 0x46637f, cap: 0x2a2c30, fixed: [1.75, rail - 1.35], lean: .35 }); person({ deck: 1, tee: 0xa9adb0, jeans: 0x4b6b8c, cap: 0x141517, fixed: [3.35, rail - 1.4], lean: .1, up: 1 });
  person({ deck: 1, tee: 0x1b1c20, jeans: 0x3a4f69, cap: 0x5a6b4a, fixed: [-2.0, rail - 1.35], lean: .3, skin: 0xb87a58 }); person({ deck: 1, tee: 0xb9a27a, jeans: 0x36506e, cap: 0x7a2318, fixed: [-3.3, rail - 1.4], lean: .2 });
  { const g = people[2]; g.rope = solid(tube([[.32, .2, .2], [.3, .05, .1], [.34, -.35, .02], [.3, -.6, -.03], [.3, -.3, -.12], [.33, .12, -.2]], .014, .014, 60), ropeMat, g.root); }
  const arrange = (p, ph) => { for (const q of people) {
    const B = q.b, n = min(q.at ? q.at.length - 2 : 0, floor(p)); let x, z, y = .92, look, go = 0, stride = 0;
    if (q.at) { const t = smooth(p - n), A = q.at[n], Z = q.at[n + 1], arc = sin(PI * t) * .2; x = A[0] + (Z[0] - A[0]) * t + Math.sign(A[0]) * arc * .4; z = A[1] + (Z[1] - A[1]) * t - arc; go = sin(PI * t); stride = t * PI * 2 * max(1, Math.round(Math.hypot(Z[0] - A[0], Z[1] - A[1]) / 1.5)); look = Math.atan2(z, -x); }
    else { x = q.fixed[0] + arena.position.x; z = q.fixed[1] + arena.position.z; if (q.deck) y = 1.02 + .92; look = Math.atan2(z - .2, -x); }
    // a few calm steps between spots, tied to distance covered, then a steady ready stance
    const step = .26 * go, s = sin(stride), c = Math.cos(stride);
    q.root.rotation.set(0, look, 0); for (const k in B) B[k].rotation.set(0, 0, 0);
    if (q.ring == 'run') { y -= .07; B.pelvis.rotation.z = -.16; B.ribs.rotation.z = -.14; B.skull.rotation.z = .24;
      B.thighL.rotation.z = .34 + step * s; B.shinL.rotation.z = -.42 - step * max(0, -c); B.footL.rotation.z = .2; B.thighR.rotation.z = .08 - step * s; B.shinR.rotation.z = -.3 - step * max(0, c); B.footR.rotation.z = .2; B.thighL.rotation.x = -.14; B.thighR.rotation.x = .14;
      B.armL.rotation.set(-.35, 0, .4 - step * .5 * s); B.foreL.rotation.z = .9; B.armR.rotation.set(.35, 0, .3 + step * .5 * s); B.foreR.rotation.z = .95; }
    else if (q.ring) { B.armL.rotation.z = .75; B.foreL.rotation.set(.5, 0, .9); B.armR.rotation.z = .6; B.foreR.rotation.set(-.5, 0, 1); B.thighL.rotation.x = -.1; B.thighR.rotation.set(.1, 0, .12); B.skull.rotation.z = -.05; }
    else { B.ribs.rotation.z = -q.lean; B.skull.rotation.z = q.lean * .7 - .15; B.armL.rotation.set(-.2, 0, .8 + q.lean * .6); B.foreL.rotation.z = q.up ? 1.7 : .45; B.armR.rotation.set(.2, 0, q.up ? 1.35 : .8 + q.lean * .6); B.foreR.rotation.z = q.up ? 1.25 : .5; }
    q.root.position.set(x, y, z); if (q.blot) q.blot.position.set(x, .012, z);
    if (q.ring == 'run') { q.root.updateMatrixWorld(true); const l = min(w1.set(.08, -.06, 0).applyMatrix4(B.footL.matrixWorld).y, w1.set(.08, -.06, 0).applyMatrix4(B.footR.matrixWorld).y); q.root.position.y += .0 - l; }
  } };

  /* ---- ground shadow and dust ---- */

  const dirt = new T.Mesh(new T.PlaneGeometry(70, 44), surface(0x9c7350, { paint: 'dirt', rough: 1, env: .35 })); dirt.rotation.x = -PI / 2; dirt.position.z = 2; dirt.receiveShadow = true; dirt.renderOrder = -3; scene.add(dirt);
  scene.fog = new T.Fog(C(0x9a8c6c), 13, 46);
  // soft dust: camera-facing puffs with a shaded, cloudy texture
  const count = 190, dustTint = { value: new T.Color(0xf2c27a) }, puff = document.createElement('canvas'); puff.width = puff.height = 256;
  { const c = puff.getContext('2d'), im = c.createImageData(256, 256), L = (x, y) => { const i = floor(x), j = floor(y), u = smooth(x - i), v = smooth(y - j), h = (a, d) => rand(a * 7.13 + d * 31.7); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };
    const F = (x, y) => L(x * 4, y * 4) * .5 + L(x * 8 + 9, y * 8) * .27 + L(x * 17, y * 17 + 5) * .15 + L(x * 34, y * 34) * .08;
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const u = x / 256, v = y / 256, d = Math.hypot(u - .5, v - .5) * 2, n = F(u, v), a = smooth((1 - d + (n - .5) * .95) * 1.25 - .12) * smooth((1 - d) * 4), lit = clamp(.6 + (F(u, v) - F(u + .035, v + .05)) * 3.2 + (.5 - v) * .5), i = (y * 256 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255 * lit; im.data[i + 3] = 255 * a; }
    c.putImageData(im, 0, 0); }
  const fade = new T.InstancedBufferAttribute(new Float32Array(count), 1), puffGeo = new T.PlaneGeometry(1, 1); puffGeo.setAttribute('fade', fade);
  const dust = new T.InstancedMesh(puffGeo, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: new T.CanvasTexture(puff) }, tint: dustTint },
    vertexShader: `attribute float fade; varying vec2 vUv; varying float vF; varying float vY;
      void main(){ vF=fade; float a=instanceMatrix[1][0]; float s=instanceMatrix[0][0]; mat2 r=mat2(cos(a),sin(a),-sin(a),cos(a)); vUv=uv;
        vec4 c=viewMatrix*vec4(instanceMatrix[3].xyz,1.); c.xy+=r*position.xy*s; vY=instanceMatrix[3].y+position.y*s; gl_Position=projectionMatrix*c; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 tint; varying vec2 vUv; varying float vF; varying float vY;
      void main(){ vec4 t=texture2D(map,vUv); vec3 c=mix(tint*.6,tint*1.15,t.r); gl_FragColor=vec4(pow(c,vec3(1./2.2)),t.a*vF); }` }), count);
  dust.frustumCulled = false; dust.renderOrder = 3; scene.add(dust);
  const clods = new T.InstancedMesh(new T.DodecahedronGeometry(1, 1), surface(0x6b3a1e, { rough: 1 }), 130); clods.frustumCulled = false; clods.castShadow = true; scene.add(clods);
  { const a = clods.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const k = .75 + .5 * rand(Math.round(a.getX(i) * 50) + Math.round(a.getY(i) * 50) * 3 + Math.round(a.getZ(i) * 50) * 7); a.setXYZ(i, a.getX(i) * k, a.getY(i) * k, a.getZ(i) * k); } clods.geometry.computeVertexNormals(); }

  const dummy = new T.Object3D(), w1 = V(), w2 = V(), q1 = new T.Quaternion(), m1 = new T.Matrix4();
  const feet = ['fftL', 'fftR', 'hftL', 'hftR'], toe = V(.055, -.14, 0), heel = V(-.02, -.14, 0);
  const yawAt = (p) => along(stopYaw, p) * PI / 180, phaseAt = (p) => along(stopPhase, p);
  const reach = (up, low, ribs, target, pole) => {     // two-bone arm so the riding hand never leaves the rope
    const A = up.position, u = low.position, l = V(.15, -.26, -.2), L1 = u.length(), L2 = l.length();
    const t = target.clone().applyMatrix4(m1.copy(ribs.matrixWorld).invert()).sub(A), d = min(t.length(), (L1 + L2) * .995), n = t.normalize();
    const c = (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), s = Math.sqrt(max(0, 1 - c * c)), side = pole.clone().addScaledVector(n, -pole.dot(n)).normalize();
    const e = n.clone().multiplyScalar(c * L1).addScaledVector(side, s * L1), f = n.multiplyScalar(d).sub(e).normalize();
    up.quaternion.setFromUnitVectors(u.clone().normalize(), e.normalize());
    low.quaternion.setFromUnitVectors(l.normalize(), f.applyQuaternion(q1.copy(up.quaternion).invert()));
  };

  let W = 1, H = 1, stacked = false;
  const pose = (p) => {
    const ph = phaseAt(p), k = (n, o = 0) => key(n, ph + o), pitch = k('pitch'), air = clamp(k('clear') / .78), end = smooth((p - lastStop + .5) * 2);
    const twist = .2 * sin(ph * PI + .6), bend = -.16 - .08 * sin(ph * PI * 2);
    bull.rotation.set(0, yawAt(p), 0, 'YXZ'); bull.position.set(0, 0, 0);
    b.hips.rotation.set(twist * (.4 + air), 0, pitch - k('arch'));
    b.belly.rotation.set(-twist * .3, bend * .6, k('arch')); b.chest.rotation.set(-twist * .2, bend, k('arch') * .8);
    flankAt.rotation.set(-twist * .15, bend * .3, k('arch') * .5);
    b.neck.rotation.set(-twist * .4, bend * 1.3, k('neck') * .6); b.head.rotation.set(twist * .5, bend * 1.1, k('neck') * .5 - .1);
    for (const [s, o] of [['L', .012], ['R', -.018]]) {
      b['fsh' + s].rotation.set(0, 0, k('fsh', o)); b['fkn' + s].rotation.z = k('fkn', o); b['fft' + s].rotation.z = k('fkn', o) * .55;
      b['hip' + s].rotation.set((s == 'L' ? -1 : 1) * .08 * air, 0, k('hip', o)); b['stf' + s].rotation.z = k('stf', o); b['hok' + s].rotation.z = k('hok', o); b['hft' + s].rotation.z = -.35 * clamp(-k('hok', o)) - .4 * air;
    }
    const tl = sin(ph * PI * 2 + 1), lift = -.5 - .75 * air;
    b.tail1.rotation.set(.35 * tl, 0, lift); b.tail2.rotation.set(.5 * sin(ph * PI * 2 + .2), 0, lift * .7); b.tail3.rotation.set(.6 * sin(ph * PI * 2 - .6), 0, -lift * .8);

    // rider counters the bull: lean back on the dive, forward on the rise
    const lean = clamp(-.1 - pitch * .85, -.62, .6);
    r.pelvis.rotation.set(-twist * .3, 0, lean * .25); r.waist.rotation.set(-twist * .5, .12, lean * .4); r.ribs.rotation.set(-twist * .4, .1, lean * .35 - .06);
    r.skull.rotation.set(0, bend, -lean * .45 - .16);
    const fly = sin(ph * PI * 2 - .9);
    r.armR.rotation.set(-.1 - .22 * fly * (1 - end), .25 * fly, .3 + .5 * fly * (1 - end) - .3 * end); r.foreR.rotation.set(.25 * fly - .35 * end, 0, .35 * fly * (1 - end)); r.handR.rotation.set(.2 * fly, 0, -.3 * fly);
    for (const s of ['L', 'R']) { r['thigh' + s].rotation.z = .1 + .14 * air - .1 * pitch; r['shin' + s].rotation.z = .12 + .55 * air + clamp(-pitch) * .5; r['foot' + s].rotation.z = .3; r['foot' + s].rotation.y = s == 'L' ? -.35 : .35; }


    bull.updateMatrixWorld(true);                      // plant the lowest hoof on the dirt, then add air
    let low = 9; for (const f of feet) for (const o of [toe, heel]) low = min(low, w1.copy(o).applyMatrix4(b[f].matrixWorld).y);
    bull.position.y = max(0, k('clear')) - low;
    // keep the body, not the hips, in the middle of the frame
    w1.set(.35, 0, 0).applyMatrix4(b.belly.matrixWorld); bull.position.x = -w1.x; bull.position.z = -w1.z;
    bull.updateMatrixWorld(true);
    w2.set(.29, .1, .06).applyMatrix4(seat.matrixWorld); reach(r.armL, r.foreL, r.ribs, w2, V(-.35, .1, 1));

    // the bull starts inside the right-hand chute; the camera then follows it to the middle of the ring
    const out = smooth(p / .85), pan = along([0, 0, .5, -.35, .2], p); arena.position.set(-1.75 * (1 - out) + pan, 0, 5.95 * (1 - out)); dirt.position.x = arena.position.x; dirt.material.userData.z = arena.position.z; oaks.position.x = 4 + arena.position.x * .5; oaks.position.z = -17 + arena.position.z * .55;
    swing.right.rotation.y = 1.72 + .5 * smooth(p * 2) - .35 * smooth((p - .6) * 3); arrange(p, ph);

    let i = 0, c = 0;                                  // dust kicked up at each takeoff and landing
    for (let e = floor(ph) + 1; e >= -1 && i < count; e--) for (const [at, fx, amt] of [[.72, .75, 1], [.98, -.75, .8], [.32, -.8, .7]]) {
      const age = (ph - e - at) / 1.15; if (age < 0 || age > 1) continue;
      const yaw = yawAt(clamp(p - age * .5, 0, lastStop)), cx = cos(yaw) * fx, cz = -sin(yaw) * fx, a = 1 - (1 - age) ** 2.2;
      for (let j = 0; j < 30 && i < count; j++, i++) {
        const s = e * 91 + at * 300 + j * 7, th = rand(s) * PI * 2, sp = .15 + rand(s + 1) * 1.15, back = .45 * a;
        const size = amt * (.35 + .75 * rand(s + 3)) * (.45 + 1.15 * a);
        dummy.position.set(cx + cos(th) * sp * a - cos(yaw) * back * fx, size * .24 + a * rand(s + 2) * .5, cz + sin(th) * sp * a * .8 + sin(yaw) * back * fx); dummy.updateMatrix();
        dummy.matrix.elements[0] = size; dummy.matrix.elements[4] = rand(s + 5) * 6.28 + age * (rand(s + 6) - .5) * 1.5; dust.setMatrixAt(i, dummy.matrix); // element 4 carries the spin
        fade.setX(i, .62 * smooth(age * 9) * Math.pow(1 - age, 1.5));
      }
      const ca = age * 1.9; if (ca < 1) for (let j = 0; j < 26 && c < 130; j++, c++) {
        const s = e * 53 + at * 170 + j * 13, th = rand(s) * PI * 2, sp = .4 + rand(s + 1) * 1.8, up = 1.4 + 3.4 * rand(s + 2);
        dummy.position.set(cx + cos(th) * sp * ca, max(.01, up * ca - 4.4 * ca * ca), cz + sin(th) * sp * ca); dummy.scale.setScalar(.006 + .03 * rand(s + 4) ** 2.2); dummy.rotation.set(s, ca * 9, 0); dummy.updateMatrix(); clods.setMatrixAt(c, dummy.matrix);
      }
    }
    fade.needsUpdate = true;
    dust.count = i; clods.count = c; dust.instanceMatrix.needsUpdate = clods.instanceMatrix.needsUpdate = true;
  };

  let ratio = min(devicePixelRatio || 1, innerWidth < 820 ? 1.6 : 2);
  const eye = .85, aim = 1.62; let horizon = .7;
  return {
    resize() {
      W = canvas.clientWidth || 1; H = canvas.clientHeight || 1; stacked = W / H < 1.12 || W < 820;
      renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); camera.aspect = W / H;
      // metres of world the frame has to show, given the share of the screen the bull may use
      const share = stacked ? .42 : .92, tall = max(4.5 / share, (stacked ? 3.7 : 4.0 / .5) / camera.aspect), dist = tall / 2 / Math.tan(13 * PI / 180);
      camera.position.set(0, eye, dist); camera.lookAt(0, aim, 0); scene.fog.near = dist + 4; scene.fog.far = dist + 40;
      // only draw the part of the screen the text panel leaves open
      renderer.setScissorTest(true); stacked ? renderer.setScissor(0, floor(H * .52), W, H) : renderer.setScissor(floor(W * .33), 0, W, H);
      const cx = stacked ? .5 : .715, cy = stacked ? .29 : .53; camera.setViewOffset(W, H, (.5 - cx) * W, (.5 - cy) * H, W, H); camera.updateMatrixWorld(true);
      w1.set(0, 0, -14).project(camera); horizon = (1 - w1.y) / 2; return { horizon, stacked };
    },
    draw(p, dustColor) { pose(clamp(p, 0, lastStop)); if (dustColor) dustTint.value.set(dustColor).convertSRGBToLinear(); renderer.render(scene, camera); },
    lighter() { if (ratio > 1) { ratio = max(1, ratio * .75); this.resize(); } },
    redrawSign: drawSign,
  };
};
