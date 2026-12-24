"use client";

import { useEffect, useRef } from "react";
import { hitsPlayer, mudAim, SPLASH_RADIUS } from "./mud";
import { marketRows, rowHalfWidth, rowTip } from "./district";
import { mapCarts, mapTraffic, worldControls } from "./controls";
import { DEVICES, STATION, live } from "./game";
import { POWER_POINTS, pointState } from "./restore";

// Camera-up local view. Only the next objective gets an edge marker.
// All drawn dimensions use a 100-unit view box, independent of device DPR.
export default function Minimap({ mode }: { mode: "restore" | "charge" }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const distance = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    const c = el?.getContext("2d");
    if (!el || !c) return;
    const size = Math.round(100 * Math.min(2, window.devicePixelRatio || 1));
    el.width = el.height = size;
    c.scale(size / 100, size / 100);
    const dot = (x:number, z:number, radius:number, fill:string) => {
      c.beginPath();
      c.arc(x,z,radius,0,Math.PI*2);
      c.fillStyle = fill;
      c.fill();
    };
    function draw() {
      if (!c || document.hidden) return;
      const {playerPos:p,camYaw,guide} = worldControls;
      const scale = 3.45;
      c.clearRect(0,0,100,100);
      c.save();
      c.translate(50,50);
      c.beginPath(); c.arc(0,0,49,0,Math.PI*2); c.clip();
      c.rotate(camYaw);
      c.scale(scale,scale);
      c.translate(-p.x,-p.z);
      c.fillStyle="#55536a";
      c.fillRect(-3.2,-60,6.4,120);
      c.fillStyle="#9999a9";
      for(const x of [-4.65,3.2]) c.fillRect(x,-60,1.45,120);
      c.fillStyle="#e9e4db";
      for(let z=-60;z<60;z+=3) c.fillRect(-.09,z,.18,1.45);
      if(mode==="restore"){
        c.fillStyle="#55536a";
        c.fillRect(-27,-3.2,54,6.4);
        c.fillStyle="#9999a9";
        for(const z of [-4.65,3.2]) {
          c.fillRect(-27,z,22.35,1.45);
          c.fillRect(4.65,z,22.35,1.45);
        }
        c.fillStyle="#e9e4db";
        for(let x=-26;x<27;x+=3) if(Math.abs(x)>5)c.fillRect(x,-.09,1.45,.18);
      }
      for(const car of mapTraffic){
        if(Math.abs(car.z-p.z)>16) continue;
        c.fillStyle="#ff9066";
        c.fillRect(car.x-.54,car.z-1.14,1.08,2.28);
        c.fillStyle="#fff2dc";
        c.fillRect(car.x-.46,car.z+car.dir*.78-.13,.92,.26);
      }
      if(mode==="restore"){
        c.fillStyle="#302637";
        for(const {x,gap} of marketRows) c.fillRect(x-rowHalfWidth,-gap*5.6,2*rowHalfWidth,gap*(5.6+rowTip));
        if(mudAim.active){
          dot(mudAim.x,mudAim.z,SPLASH_RADIUS+.35,"#fff2c4");
          dot(mudAim.x,mudAim.z,SPLASH_RADIUS,"#f44526");
        }
        for (const cart of mapCarts) {
          if (!cart || (!cart.warning && !cart.moving)) continue;
          c.fillStyle="#ffbb46";
          for(let z=-5;z<=5;z+=2) c.fillRect(cart.x-.16,z,.32,.9);
          c.fillRect(cart.x-.85,cart.z-.85,1.7,1.7);
          c.fillStyle="#fff";
          c.fillRect(cart.x-.52,cart.z+cart.dir*.7-.14,1.04,.28);
        }
        POWER_POINTS.forEach(([x,z],i)=>{
          const s=pointState[i];
          dot(x,z,1.18,"#14142a");
          dot(x,z,.8,s.warnT>0?"#ff5147":s.on?"#ffd66c":"#4be6ff");
        });
      } else {
        DEVICES.forEach((d,i)=>{ if(live[i].where==="home") dot(d.pos[0],d.pos[1],.86,d.color); });
        dot(STATION[0],STATION[1],1.25,"#49f0aa");
      }
      c.restore();
      c.save(); c.translate(50,50);
      if(guide.active){
        const x=guide.x-p.x, z=guide.z-p.z, metres=Math.hypot(x,z);
        c.save(); c.rotate(camYaw+Math.atan2(x,-z));
        const end=Math.min(42,metres*scale);
        if(end>13){
          c.strokeStyle="#ffe16a"; c.lineWidth=2; c.setLineDash([2,3]);
          c.beginPath(); c.moveTo(0,-8); c.lineTo(0,-end+4); c.stroke();
          c.setLineDash([]);
        }
        if(metres*scale>43){
          c.fillStyle="#ffe16a";
          c.beginPath(); c.moveTo(0,-48); c.lineTo(5,-38); c.lineTo(-5,-38); c.fill();
        } else {
          c.beginPath(); c.arc(0,-end,6,0,Math.PI*2); c.strokeStyle="#ffe16a"; c.lineWidth=2; c.stroke();
        }
        c.restore();
      }
      const threatened=mode==="restore" && mudAim.active && hitsPlayer(p.x,p.z,mudAim.x,mudAim.z);
      if(threatened){
        dot(0,0,12,"#fff8db");
        dot(0,0,10.5,"#ca3217");
      }
      dot(0,0,7,"#28164e");
      c.fillStyle="white"; c.beginPath(); c.moveTo(0,-6); c.lineTo(4.6,4.6);
      c.lineTo(0,2.8); c.lineTo(-4.6,4.6); c.fill();
      c.restore();
      const label=threatened ? "Dodge!" : guide.active ? Math.round(mode==="restore" && guide.distance!=null ? guide.distance : Math.hypot(guide.x-p.x,guide.z-p.z))+" m" : "";
      if(distance.current && label!==distance.current.textContent) distance.current.textContent=label;
    }
    draw();
    const timer=window.setInterval(draw,125);
    return ()=>window.clearInterval(timer);
  }, [mode]);
  return <div className="street-map" role="img" aria-label="Nearby traffic and objectives. The top follows your camera." data-mode={mode}>
    <canvas ref={ref}/><span ref={distance}/>
    <style>{`
      .street-map {position:absolute;pointer-events:none;z-index:11;right:max(12px,env(safe-area-inset-right));top:calc(130px + env(safe-area-inset-top));width:clamp(74px,20vw,110px);text-align:center}
      .street-map[data-mode=charge]{top:calc(190px + env(safe-area-inset-top))}
      .street-map canvas {display:block;width:100%;border-radius:50%;background:#141029dc;box-shadow:0 0 0 2px #ffffff55,0 3px 10px #0005}
      .street-map span:not(:empty){display:inline-block;margin-top:-4px;padding:3px 8px;border-radius:14px;background:#16132b;color:#ffe16a;font:700 12px system-ui}
      @media(max-height:540px){.street-map[data-mode]{width:66px;top:calc(58px + env(safe-area-inset-top))}}
    `}</style>
  </div>;
}
