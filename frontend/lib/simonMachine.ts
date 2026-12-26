import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export type Signal = { pad: string | null; mode: string; energy: number; failed: boolean };

export async function createMachine(canvas: HTMLCanvasElement, signal: AbortSignal, capture = false) {
  const {scene} = await new GLTFLoader().loadAsync("/games/simon-core.glb");
  if (signal.aborted) return;
  const renderer = new THREE.WebGLRenderer({canvas, alpha:true, antialias:true, preserveDrawingBuffer:capture});
  const size = Math.min(960,Math.round(canvas.clientWidth * Math.min(devicePixelRatio,2)));
  renderer.setSize(size,size,false);
  const camera = new THREE.OrthographicCamera(-1.06,1.06,1.06,-1.06,.01,10);
  camera.position.set(0,-2.34,3.5);
  camera.up.set(0,0,1);
  camera.lookAt(0,0,0);
  const lighting = new THREE.HemisphereLight(0xffffff,0x8871c0,1.25);
  lighting.position.set(0,0,1);
  scene.add(lighting);
  const key = new THREE.DirectionalLight(0xe2efff,1.8);
  key.position.set(-2,2,4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xb994ff,1.3);
  rim.position.set(2,-3,1.8);
  scene.add(rim);

  const strip = new THREE.DirectionalLight(0x82dfff,1.65);
  strip.position.set(-5,-3,0);
  scene.add(strip);
  const pads = ["red","cyan","yellow","green","purple"].map(id=>{
    const mesh = scene.getObjectByName(id) as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
    const mat = mesh.material;
    const power = {value:0};
    const wave = {value:0};
    mat.onBeforeCompile = shader => {
      Object.assign(shader.uniforms,{power,wave});
      shader.vertexShader = "varying vec2 xy;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nxy=position.xy;");
      shader.fragmentShader = "varying vec2 xy; uniform float power, wave;\n"+shader.fragmentShader.replace("#include <opaque_fragment>",`
        float r=length(xy);
        float edge=min(min(r-.375,.895-r),min(abs(xy.x),abs(xy.y))-.028);
        float ao=smoothstep(.0,.095,edge);
        // Curved moulded resin: thin rim, deeper colour at the edges and a
        // moving overhead softbox reflection as the cap travels in its socket.
        float glass=xy.y-.19*xy.x+.21*xy.x*xy.x+.04*power;
        float highlight=smoothstep(.49,.505,glass)*(1.-smoothstep(.5,.85,glass));
        float pulse=1.-smoothstep(.015,.14,abs(r-wave));
        float bevel=1.-smoothstep(.0,.028,abs(edge-.03));
        float face=smoothstep(.55,.97,normal.z);
        outgoingLight *= (.22+.78*ao) * (.86+xy.y*.32+.19*xy.x);
        outgoingLight += vec3(.12,.14,.18)*highlight*ao;
        outgoingLight += diffuseColor.rgb*(.22*bevel+.21*ao*(1.-smoothstep(.35,.8,r)));
        outgoingLight += vec3(.16)*bevel*face*max(0.,xy.y-.4*xy.x);
        outgoingLight += (diffuseColor.rgb*1.35 + vec3(.24+.55*pulse)*ao)*power;
        #include <opaque_fragment>
      `);
    };
    return {id,mesh,power,wave};
  });
  const guides = (scene.getObjectByName("LightGuides") as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>).material;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let frame=0;
  function update({pad,mode,energy,failed}: Signal) {
    cancelAnimationFrame(frame);
    const start=performance.now();
    const from=pads.map(p=>p.power.value);
    const duration = reduced || capture ? 0 : mode==="Lightning" ? 125 : mode==="Practice" ? 240 : 185;
    guides.emissive.set(failed ? "#ff3444" : mode==="Reverse" ? "#f67aff" : mode==="Lightning" ? "#28edff" : mode==="Practice" ? "#76efcd" : "#c6afff");
    function draw(now:number){
      if(signal.aborted || renderer.getContext().isContextLost())return;
      const u=duration ? Math.min(1,Math.max(0,(now-start)/duration)) : 1;
      const ease=1-Math.pow(1-Math.min(1,u*2),3);
      pads.forEach(({id,mesh,power,wave},i)=>{
        const target = id===pad ? 1 : 0;
        power.value=from[i]+(target-from[i])*ease;
        wave.value=.31+.74*(mode==="Reverse" ? 1-u : u);
        mesh.position.z = reduced ? 0 : -.098*power.value;
      });
      guides.emissiveIntensity=.38+energy*.15+(pad ? 1.5*Math.sin(u*Math.PI) : 0);
      renderer.render(scene,camera);
      canvas.dataset.live="true";
      canvas.style.visibility="visible";
      if(u<1)frame=requestAnimationFrame(draw);
    }
    draw(capture ? start+500 : start);
  }
  canvas.addEventListener("webglcontextlost",()=>{delete canvas.dataset.live;canvas.style.visibility="hidden";},{signal});
  signal.addEventListener("abort",()=>{
    cancelAnimationFrame(frame);
    scene.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();o.material.dispose();}});
    renderer.dispose();
  },{once:true});
  return update;
}
