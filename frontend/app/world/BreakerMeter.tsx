"use client";
import { useEffect, useRef } from "react";
import { timing } from "./restore";

// Read the director's clock directly so a slow phone never gets an independent
// CSS sweep drifting ahead of the actual scoring window.
export default function BreakerMeter({saving}:{saving:boolean}) {
  const needle=useRef<HTMLDivElement>(null);
  const target=useRef<HTMLDivElement>(null);
  const label=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    let frame=0;
    const draw=()=>{
      const cursor=needle.current, band=target.current, text=label.current;
      if (!cursor || !band || !text) return;
      const left=Math.max(0,timing.sweetC-timing.sweetW);
      const right=Math.min(1,timing.sweetC+timing.sweetW);
      band.style.transform=`translateX(${left*100}%) scaleX(${right-left})`;
      cursor.style.transform=`translateX(${timing.needle*100}%)`;
      const miss=timing.lock>0;
      const cue=miss?"Missed it. Try again":`Tap ${saving?"SAVE":"FLIP"} when the line reaches green`;
      if (text.textContent!==cue) text.textContent=cue;
      text.style.color=miss?"#ffac90":"#fff";
      frame=requestAnimationFrame(draw);
    };
    draw();
    return ()=>cancelAnimationFrame(frame);
  },[saving]);
  return <div style={{background:"#100e25ed",border:"1px solid #ffffff38",padding:"8px 14px 13px",borderRadius:16,width:"min(86vw,310px)",boxSizing:"border-box",boxShadow:"0 4px 16px #0004"}}>
    <div ref={label} style={{font:"700 clamp(12px,3.5vw,14px) system-ui",textAlign:"center",marginBottom:9,color:"white"}}/>
    <div style={{height:14,position:"relative",background:"#575269",borderRadius:7}}>
      <div style={{position:"absolute",inset:0,overflow:"hidden",borderRadius:7}}>
        <div ref={target} style={{height:"100%",background:"#2ccf76",transformOrigin:"left"}}/>
      </div>
      <div ref={needle} style={{position:"absolute",inset:0}}>
        <div style={{background:"white",borderRadius:4,height:24,width:5,margin:"-5px 0 0 -2.5px",boxShadow:"0 0 0 1.5px #161427"}}/>
      </div>
    </div>
  </div>;
}
