"use client";
import {useEffect,useRef} from "react";
import type {Signal} from "@/lib/simonMachine";

export default function SimonMachine({pad,mode,energy,failed}:Signal) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const render=useRef<((s:Signal)=>void) | undefined>(undefined);
  const latest=useRef({pad,mode,energy,failed});
  useEffect(()=>{
    latest.current={pad,mode,energy,failed};
    render.current?.(latest.current);
  },[pad,mode,energy,failed]);
  useEffect(()=>{
    const el=canvas.current;
    const device=navigator as Navigator & {deviceMemory?:number;connection?:{saveData:boolean}};
    if(!el || device.connection?.saveData || (device.deviceMemory??8)<=2 || navigator.hardwareConcurrency<=2)return;
    const controller=new AbortController();
    const {signal}=controller;
    void import("@/lib/simonMachine").then(async({createMachine})=>{
      if(signal.aborted)return;
      const update=await createMachine(el,signal);
      if(!update || signal.aborted)return;
      render.current=update;
      update(latest.current);
    }).catch(()=>{el.style.visibility="hidden";});
    return ()=>{delete el.dataset.live;render.current=undefined;controller.abort();};
  },[]);
  return <canvas className="sm-layer" aria-hidden ref={canvas} style={{visibility:"hidden",width:"100%",height:"100%"}}/>;
}
