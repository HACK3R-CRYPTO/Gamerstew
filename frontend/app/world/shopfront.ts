import * as THREE from "three";

// The rear wall, side returns, merchandise and tiled floor share one UV plane.
// Bake the lit interior first, then mask the aluminium and add reflections only
// to the diffuse pass so blackout leaves street reflections on the glass.
export function shopMaps(variant: number) {
  if (typeof document === "undefined") return null;
  const canvas = () => {
    const c = document.createElement("canvas");
    c.width = 384;
    c.height = 320;
    return c;
  };
  const glass = canvas(), light = canvas();
  const diffuse = glass.getContext("2d"), emission = light.getContext("2d");
  if (!diffuse || !emission) return null;
  const g = diffuse, e = emission;

  const shops = [
    ["#d2a870", "#bf3e21", ["#e7b235", "#d03c28", "#318168", "#f9e5bd"], "POS"],
    ["#99c5be", "#126251", ["#f5eee0", "#339092", "#dedabf", "#71945a"], "CHEMIST"],
    ["#b07a56", "#a4381b", ["#df9b46", "#eca84f", "#a45922", "#e4b970"], "BREAD"],
  ] as const;
  const v = variant % 3;
  const [paint, trim, products, label] = shops[v];
  let seed = 132 + 317 * v;
  const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  function rect(fill: string | CanvasGradient, x: number, y: number, w: number, h: number) {
    g.fillStyle = fill;
    g.fillRect(x, y, w, h);
  }
  function quad(fill: string, ...xy: number[]) {
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(xy[0], xy[1]);
    for (let i = 2; i < xy.length; i += 2) g.lineTo(xy[i], xy[i + 1]);
    g.fill();
  }
  function shade(top: string, bottom: string, y: number, h: number) {
    const grad = g.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, top);
    grad.addColorStop(1, bottom);
    return grad;
  }

  rect("#302830", 0, 0, 384, 320);
  rect(shade(paint, "#493529", 48, 185), 55, 48, 274, 185);
  quad("#64574c", 0, 0, 55, 48, 55, 233, 0, 320);
  quad("#443839", 384, 0, 329, 48, 329, 233, 384, 320);
  rect(shade("#544841", "#aa9780", 233, 87), 0, 233, 384, 87);
  for (let i = -5; i <= 5; i++) {
    quad("#3c342e", 192+i*32,233, 193+i*32,233, 194+i*86,320, 192+i*86,320);
  }
  for (const y of [243, 259, 286]) rect("#544636", 0, y, 384, 1.5);

  // Rows of tins, medicine cartons or loaves in a bakery display.
  for (const left of [61, 200]) {
    rect("#30272a", left, 77, 124, 151);
    for (let row = 0; row < 4; row++) {
      const y = 110 + row * 37;
      rect(shade("#211916", paint, y-30, 30), left+4, y-30, 116, 30);
      const count = v === 2 ? 4 : 9;
      for (let i = 0; i < count; i++) {
        if (random() < 0.12) continue;
        const w = 112 / count - 1, x = left + 6 + i * (w + 1);
        const h = (v === 2 ? 11 : 16) + random() * 10;
        const color = products[Math.floor(random() * products.length)];
        if (v === 2) {
          g.fillStyle = color;
          g.beginPath();
          g.ellipse(x+w/2, y-h/2, w/2, h/2, 0, 0, Math.PI*2);
          g.fill();
          rect("#ffcf84", x+5, y-h+3, w-10, 2);
        } else {
          rect(color, x, y-h, w, h);
          rect("#fff4caab", x, y-h+3, w, 3);
          rect("#361d2377", x+w-3, y-h, 3, h);
          rect("#37283788", x+2, y-6, w-5, 2);
        }
      }
      rect("#dbc2a3", left, y, 124, 3);
      rect("#402e29", left, y+3, 124, 3);
    }
  }

  // Foreground counter occludes a different side of each shop.
  const x = v === 1 ? 213 : 7;
  rect(shade(trim, "#281e22", 185, 92), x, 185, 164, 92);
  quad("#cdb690", x,185, x+20,165, x+150,165, x+164,185);
  rect("#ead9b7", x, 185, 164, 4);
  rect("#1b1e23", x+26, 143, 49, 30);
  rect("#555656", x+26, 143, 49, 2);
  rect("#282022", x+42, 173, 17, 6);
  rect("#f2e6cc", x+30, 208, 104, 36);
  g.fillStyle = trim;
  g.font = "900 21px sans-serif";
  g.textAlign = "center";
  g.fillText(label, x+82, 234, 95);
  if (v === 1) {
    rect("#f0f8dd", 100, 51, 29, 9);
    rect("#f0f8dd", 110, 41, 9, 29);
  }

  const bulb = v === 1 ? "#d7fff9" : "#fff0bb";
  for (const cx of [94, 290]) {
    const glow = g.createRadialGradient(cx, 35, 3, cx, 35, 114);
    glow.addColorStop(0, bulb + "96");
    glow.addColorStop(1, bulb + "00");
    rect(glow, cx-114, 0, 228, 149);
    rect("#211e24", cx-42, 26, 84, 8);
    rect(bulb, cx-39, 32, 78, 5);
  }
  e.drawImage(glass, 0, 0);
  e.fillStyle = "#00000045";
  e.fillRect(0, 40, 384, 280);
  rect(shade("#191b2b70", "#111827c9", 0, 320), 0, 0, 384, 320);
  for (const edge of [37, 238]) {
    quad("#a0caea20", edge,0, edge+77,0, edge-28,320, edge-105,320);
    quad("#b6dcf51a", edge+88,0, edge+95,0, edge-10,320, edge-17,320);
  }
  // Aluminium sliding doors, transom and recessed handles.
  function rail(x: number, y: number, w: number, h: number) {
    rect("#16191e", x, y, w, h);
    rect("#777775", x+2, y+2, w-5, h-5);
    rect("#c9c3b5", x+2, y+2, w > h ? w-5 : 1, w > h ? 1 : h-5);
    e.fillStyle = "#000";
    e.fillRect(x, y, w, h);
  }
  for (const dx of [0, 181, 192, 372]) rail(dx, 0, 12, 320);
  for (const dy of [0, 62, 308]) rail(0, dy, 384, 12);
  for (const dx of [166, 211]) rail(dx, 158, 8, 47);

  function texture(c: HTMLCanvasElement) {
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }
  return { map: texture(glass), emissiveMap: texture(light) };
}

// Twelve shop fascias and two shutter paintings share one atlas and one
// material. Paint stays dark when the stock and interior lights come on.
const names = [
  "TITI  •  P.O.S", "AYO CHEMIST", "AGEGE BREAD",
  "EKO PROVISIONS", "IRE PHARMACY", "AUNTY BISI'S",
  "KAY CASH POINT", "BOLA CHEMIST", "FRESH LOAVES",
  "CHIDI STORES", "YABA PHARMACY", "OMO EKO BAKERY",
];
const atlasH = 512;
const rowH = 50;
const muralY = names.length / 2 * rowH;
let paint: THREE.MeshStandardMaterial | undefined;
const panels = new Map<number, THREE.PlaneGeometry>();

function paintAtlas() {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 512; c.height = atlasH;
  const g = c.getContext("2d");
  if (!g) return null;
  const colours = ["#922e21","#126452","#edbd52","#153960","#e3e4c2","#974128"];
  g.textAlign = "center";
  g.textBaseline = "middle";
  names.forEach((name,i)=>{
    const x=(i%2)*256, y=Math.floor(i/2)*rowH;
    g.fillStyle=colours[i%6];
    g.fillRect(x,y,256,rowH);
    const ink=[2,4].includes(i%6) ? "#232a32" : "#fff0c6";
    g.fillStyle=ink;
    g.fillRect(x+6,y+5,244,2);
    g.fillRect(x+6,y+rowH-7,244,2);
    g.font=(i%3===2 ? "italic bold 26px Georgia,serif" : "900 28px Arial,sans-serif");
    g.fillStyle="#1f181855";
    g.fillText(name,x+129,y+28,228);
    g.fillStyle=ink;
    g.fillText(name,x+128,y+26,228);
  });
  // Lagos lagoon at sunset with a cable-stayed bridge and a striped danfo.
  for (let i=0;i<2;i++) {
    g.save(); g.translate(256*i,muralY);
    g.beginPath(); g.rect(0,0,256,atlasH-muralY); g.clip();
    g.fillStyle=i?"#f1ad65":"#40817c"; g.fillRect(0,0,256,212);
    g.fillStyle="#ffdc91";
    g.beginPath();g.arc(i?68:175,70,49,0,2*Math.PI);g.fill();
    g.fillStyle="#1f4651";g.fillRect(0,115,256,97);
    g.fillRect(146,18,6,114);
    g.fillStyle="#f3deac";g.fillRect(0,107,256,5);
    g.strokeStyle="#fff1c9";g.lineWidth=1.7;
    for(let j=1;j<=7;j++)for(const side of [-1,1]){
      g.beginPath();g.moveTo(149,20+j*7);g.lineTo(149+side*(8-j)*20,109);g.stroke();
    }
    g.fillStyle="#102833";g.fillRect(0,178,256,34);
    const x=i?83:23;
    g.fillStyle="#f6ae16";
    g.beginPath();g.moveTo(x,175);g.lineTo(x,103);g.lineTo(x+114,103);
    g.lineTo(x+140,143);g.lineTo(x+140,175);g.fill();
    g.fillStyle="#142332";g.fillRect(x,146,140,7);g.fillRect(x,156,140,3);
    for(let j=0;j<4;j++)g.fillRect(x+6+j*26,111,22,26);
    g.beginPath();g.moveTo(x+110,111);g.lineTo(x+128,137);g.lineTo(x+110,137);g.fill();
    for(const dx of [26,112]){
      g.fillStyle="#101722";g.beginPath();g.arc(x+dx,174,14,0,Math.PI*2);g.fill();
      g.fillStyle="#c4b6a1";g.beginPath();g.arc(x+dx,174,6,0,Math.PI*2);g.fill();
    }
    g.fillStyle="#11182b44";
    for(let y=0;y<212;y+=9)g.fillRect(0,y,256,2);
    g.restore();
  }
  // Chips and worn lettering, seeded so the same street always returns.
  let state=813;
  const rnd=()=>(state=Math.imul(state,1664525)+1013904223>>>0)/4294967296;
  for(let i=0;i<4600;i++){
    g.fillStyle=i%3 ? "#3f291a33" : "#ffe8ba55";
    g.fillRect(rnd()*512,rnd()*512,.5+3*rnd(),1.4*rnd());
  }
  const map=new THREE.CanvasTexture(c);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

export function shopPainting(id: number) {
  paint ??= new THREE.MeshStandardMaterial({map:paintAtlas(),roughness:.91});
  let geometry=panels.get(id);
  if (!geometry) {
    geometry=new THREE.PlaneGeometry(1,1);
    const u=(id%2)*256, y=Math.floor(id/2)*rowH;
    const h=id<names.length?rowH:atlasH-muralY;
    const uv=geometry.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,(u+3+250*uv.getX(i))/512,1-(y+3+(h-6)*(1-uv.getY(i)))/atlasH);
    panels.set(id,geometry);
  }
  return {material:paint, geometry};
}
