import * as THREE from "three";

// One small, seamless noise tile. Interpolate a wrapping lattice across each
// octave so the clouds and paving don't reveal seams when the player turns.
function noiseTile() {
  const size = 256;
  const pixels = new Uint8Array(size * size);
  let seed = 904;
  const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  const lattice = Float32Array.from({length: 256 * 256}, random);
  function sample(x: number, y: number, n: number) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const u = x - ix, v = y - iy;
    const a = u*u*(3-2*u), b = v*v*(3-2*v);
    const x1 = (ix+1)%n, y1 = (iy+1)%n;
    return (1-b)*((1-a)*lattice[iy*n+ix]+a*lattice[iy*n+x1])
      + b*((1-a)*lattice[y1*n+ix]+a*lattice[y1*n+x1]);
  }
  for (let i=0; i<pixels.length; i++) {
    const x = (i%size)/size, y = Math.floor(i/size)/size;
    let value = 0;
    for (let n=8, w=0.5; n<=256; n*=2, w*=0.5) value += w*sample(x*n,y*n,n);
    pixels[i] = Math.round(value*255);
  }
  return pixels;
}

let clouds: THREE.DataTexture | undefined;
let asphalt: THREE.DataTexture | undefined;
function tile(data: Uint8Array, format: THREE.PixelFormat) {
  const texture = new THREE.DataTexture(data, 256, 256, format);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function cloudMap() {
  return clouds ??= tile(noiseTile(), THREE.RedFormat);
}

export function asphaltMap() {
  if (asphalt) return asphalt;
  const noise = cloudMap().image.data as Uint8Array;
  const rgba = new Uint8Array(256*256*4);
  for (let i=0; i<noise.length; i++) {
    const x = i%256;
    // Four wheel paths, dusty shoulders and a fine aggregate in linear space.
    const wear = Math.cos((x+0.5)*Math.PI/32);
    const shoulder = Math.pow(Math.abs(x/128-1), 8);
    const grit = noise[(i*7919)%noise.length]-128;
    const grey = 195 + 0.48*(noise[i]-126) + grit*0.68 + 10*wear;
    rgba[4*i] = Math.min(255,grey+42*shoulder);
    rgba[4*i+1] = Math.min(255,grey+18*shoulder);
    rgba[4*i+2] = Math.min(255,grey);
    rgba[4*i+3] = 255;
  }
  return asphalt = tile(rgba, THREE.RGBAFormat);
}

// UVs in metres, with the same wheel track spacing on perpendicular roads.
export function roadUV(geometry: THREE.PlaneGeometry) {
  const pos = geometry.attributes.position, uv = geometry.attributes.uv;
  const across = geometry.parameters.width !== 9;
  for (let i=0; i<uv.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    uv.setXY(i, 0.5 + (across ? y : x)/9, (across ? x : y)/9);
  }
  uv.needsUpdate = true;
}

let paving: THREE.DataTexture | undefined;
export function pavementMap() {
  if (paving) return paving;
  const noise = cloudMap().image.data as Uint8Array;
  const data = new Uint8Array(256*256*4);
  for (let i=0;i<noise.length;i++) {
    const x=i%256, y=Math.floor(i/256);
    const u=(x+32*(Math.floor(y/32)%2))%64;
    const v=y%32;
    const seam = u<2 || v<2;
    const edge = u===2 || v===2;
    const slab = noise[(Math.floor(x/64)*131+Math.floor(y/32)*787)%65536];
    const value = seam ? 84 : edge ? 236 : 118+.28*noise[i]+.16*slab+.18*noise[(i*6271)%65536];
    data[i*4]=value;
    data[i*4+1]=value*.95;
    data[i*4+2]=value*.87;
    data[i*4+3]=255;
  }
  return paving=tile(data,THREE.RGBAFormat);
}

export function pavementUV(g: THREE.BoxGeometry) {
  const {position,uv}=g.attributes;
  for(let i=0;i<uv.count;i++) uv.setXY(i,position.getX(i)/3,position.getZ(i)/3);
  uv.needsUpdate=true;
}

let contact: THREE.CanvasTexture | undefined;
export function contactMap(){
  if(contact) return contact;
  const c=document.createElement("canvas");
  c.width=c.height=64;
  const ctx=c.getContext("2d")!;
  const falloff=ctx.createRadialGradient(32,32,1,32,32,32);
  falloff.addColorStop(0,"#120b1def");
  falloff.addColorStop(.52,"#120b1d88");
  falloff.addColorStop(1,"#120b1d00");
  ctx.fillStyle=falloff;
  ctx.fillRect(0,0,64,64);
  return contact=new THREE.CanvasTexture(c);
}
