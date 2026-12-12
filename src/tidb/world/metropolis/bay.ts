// SPDX-License-Identifier: Apache-2.0

import * as THREE from 'three'

const noise = `
  float hash(vec2 p){
    vec3 p3 = fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
    p3 += dot(p3, p3.yzx + 19.19);
    return fract((p3.x+p3.y)*p3.z);
  }
  float noise(vec2 p) {
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
               mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
  }
  float fbm(vec2 p) {
    return .54*noise(p)+.265*noise(p*2.1)+.131*noise(p*4.36)+.064*noise(p*8.99);
  }
`

// The horizon and the far edge of the water share the same radiance,
// including where the camera is looking down past the mountain ridges.
const horizon = noise + `
  vec3 skyColor(vec3 d) {
    float elevation=d.y;
    float az = atan(d.x,-d.z);
    float sun = pow(max(0.,dot(d, normalize(vec3(-.55,.02,-1.)))), 7.);
    float band = exp(-abs(elevation+.064)*10.);
    vec3 night = vec3(.025,.074,.148);
    vec3 horizon = vec3(.137,.24,.344);
    vec3 c = mix(night,horizon,.86*exp(-max(0.,elevation+.06)*10.));
    c += vec3(.47,.204,.094)*sun*band*exp(-max(0.,elevation)*5.);
    vec2 p = d.xz/(max(.035,elevation+.165))*vec2(1.4,2.4);
    float cloud=fbm(p*2.2+1.9*fbm(p*.53)) + .14*fbm(p*16.);
    float feather=smoothstep(.52,.72,cloud)*smoothstep(-.077,.012,elevation);
    c=mix(c,c*.6+vec3(.011,.017,.026),feather);
    c+=vec3(.11,.065,.031)*sun*feather*band;
    // Ridges recede into the haze beyond the last band of towers.
    for(int i=0;i<3;i++) {
      float j=float(i);
      vec2 q=vec2(az*8.+j*25.,2.3*j);
      float line=-.063-.014*j + .032*(fbm(q)-.32) + .003*noise(q*16.);
      float mass=1.-smoothstep(line-.0018,line+.0018,elevation);
      c=mix(c,mix(c,vec3(.085,.135,.207),.36+j*.16),mass);
    }
    c=mix(c,vec3(.123,.169,.221),smoothstep(.08,.147,-elevation));
    return c;
  }
`

/** A continuous dusk sky rather than a cube with hard seams at the horizon. */
export function atmosphere(): THREE.Mesh {
  const dome = new THREE.SphereGeometry(2700, 48, 24)
  const sky = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: `
      varying vec3 ray;
      void main(){
        ray = position;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(cameraPosition+position,1.);
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader: horizon + `
      varying vec3 ray;
      void main(){
        vec3 d = normalize(ray);
        gl_FragColor = vec4(skyColor(d),1.);
      }`,
  })
  const mesh = new THREE.Mesh(dome, sky)
  mesh.name = 'metropolis:twilight'
  mesh.renderOrder = -100
  mesh.frustumCulled = false
  return mesh
}

export function createBay(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const mirror = new THREE.PerspectiveCamera()
  const reflection = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
  reflection.texture.name = 'metropolis:reflection'
  const projection = new THREE.Matrix4()
  const lastView = new THREE.Matrix4()
  const lastProjection = new THREE.Matrix4()
  const direction = new THREE.Vector3()
  const clock = { value: 0 }
  const material = new THREE.ShaderMaterial({
    uniforms: { clock, reflected: { value: reflection.texture }, mirror: { value: projection } },
    vertexShader: `
      uniform mat4 mirror;
      varying vec3 world;
      varying vec4 reflection;
      void main() {
        vec4 p = modelMatrix*vec4(position,1.);
        world=p.xyz;
        reflection=mirror*p;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader: horizon + `
      varying vec3 world;
      varying vec4 reflection;
      uniform sampler2D reflected;
      uniform float clock;
      void main(){
        vec3 look = cameraPosition - world;
        float dist=length(look);
        vec2 p=world.xz;
        vec2 wind=vec2(clock*.18,clock*.72);
        float chop = fbm(p*vec2(.38,1.6)+wind)-.5;
        float crosswind = noise(p*vec2(1.1,3.8)-wind*1.25)-.5;
        float ripple = chop + crosswind*.45;
        vec2 uv=reflection.xy/reflection.w*.5+.5;
        vec2 warp=vec2(crosswind*.003,ripple*.024);
        float fresnel = pow(1.-max(0.,look.y/dist), 2.);
        vec3 sampleA = texture2D(reflected,uv+warp).rgb;
        vec3 sampleB = texture2D(reflected,uv-warp*.74).rgb;
        vec3 reflectedLight = mix(sampleA,sampleB,.45);
        reflectedLight = mix(reflectedLight, texture2D(reflected,uv+warp*.39).rgb,.33);
        reflectedLight /= (1. + .66 * reflectedLight);
        vec3 blue = vec3(.013,.034,.058) * (1. + ripple*.85);
        blue += vec3(.003,.016,.034)*smoothstep(.12,.38,ripple);
        vec3 c = mix(blue,reflectedLight*vec3(.79,.94,1.),.21+fresnel*.27);
        c += vec3(.07,.14,.2)*pow(max(0.,ripple*1.7), 5.);
        if (dist > 610.) c=mix(c,skyColor(-look/dist),smoothstep(610.,1320.,dist));
        gl_FragColor=vec4(c,1.);
      }`,
  })
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(4600, 4600), material)
  surface.name = 'metropolis:water'
  surface.rotation.x = -Math.PI / 2
  scene.add(surface)
  let invalid = true
  return {
    update(renderer: THREE.WebGLRenderer, time: number) {
      clock.value = time
      // Cache the mirrored city. Waves remain animated even when the viewpoint
      // is still, without drawing every building twice on each frame.
      if (!invalid && lastView.equals(camera.matrixWorld) && lastProjection.equals(camera.projectionMatrix)) return false
      invalid = false
      lastView.copy(camera.matrixWorld)
      lastProjection.copy(camera.projectionMatrix)
      mirror.copy(camera)
      mirror.position.y *= -1
      camera.getWorldDirection(direction)
      direction.y *= -1
      mirror.up.set(0, -1, 0)
      mirror.lookAt(direction.add(mirror.position))
      mirror.updateMatrixWorld()
      projection.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
      const previous = renderer.getRenderTarget()
      surface.visible = false
      try {
        renderer.setRenderTarget(reflection)
        renderer.render(scene, mirror)
      } finally {
        renderer.setRenderTarget(previous)
        surface.visible = true
      }
      return true
    },
    resize(w: number, h: number) {
      reflection.setSize(Math.ceil(w * .55), Math.ceil(h * .55))
      invalid = true
    },
    dispose() { reflection.dispose() },
  }
}
