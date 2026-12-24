import * as THREE from "three";
import { asphaltMap } from "../world/surfaces";

// Bake chalk, reflected lamp pools and road grain together. A small phone
// keeps the warm lane lighting without drawing a second reflected scene.
export function lanePaint(width: number, length: number, center: number, deck: number, spots: number[][] | readonly (readonly number[])[]) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 1024;
  const g = canvas.getContext("2d")!;
  const pixels = g.createImageData(128,1024);
  const grit = asphaltMap().image.data as Uint8Array;
  for (let y=0;y<1024;y++) {
    const z = (y/1024-.5)*length+center;
    for(let x=0;x<128;x++) {
      const noise = grit[4*((y%256)*256+x)]/255;
      const u = x/64-1;
      const lamp = Math.exp(-3*(u-.55*Math.sin(z*.8))**2) * (.5+.5*Math.cos(z*1.45));
      const i = (y*128+x)*4;
      pixels.data[i] = (48+lamp*90)*noise;
      pixels.data[i+1] = (44+lamp*59)*noise;
      pixels.data[i+2] = (78+lamp*24)*noise;
      pixels.data[i+3] = 255;
    }
  }
  g.putImageData(pixels,0,0);
  g.translate(64,512);
  g.scale(128/width,1024/length);
  g.translate(0,-center);
  g.fillStyle="#f8edcf";
  for(const side of [-1,1]) g.fillRect(side*(width/2-.045)-.018,center-length/2,.036,length);
  g.fillRect(-width/2,0,width,.055);
  for(let i=0;i<10;i++){
    g.beginPath();
    g.arc((i-4.5)*.17,-deck*.13,.024,0,Math.PI*2);
    g.fill();
  }
  g.fillStyle="#ffc854";
  for(let i=-3;i<=3;i++){
    const x=i*.23,z=-deck*.24+Math.abs(i)*.14;
    g.beginPath();
    g.moveTo(x,z-.16);g.lineTo(x+.065,z+.085);
    g.lineTo(x,z+.035);g.lineTo(x-.065,z+.085);
    g.fill();
  }
  for(const [x,z] of spots){
    g.lineWidth=.018;g.strokeStyle="#fff5c9";
    g.beginPath();g.arc(x,z,.08,0,Math.PI*2);g.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
