// From frontend, after exporting the Blender model. Uses the actual live renderer.
/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium } = require("playwright");
const { buildSync } = require("esbuild");
const fs = require("node:fs");
const out = "public/games/simon";
const code = buildSync({ entryPoints:["lib/simonMachine.ts"], bundle:true, write:false, globalName:"Machine" }).outputFiles[0].text;
(async()=>{
  const b = await chromium.launch({executablePath:process.env.CHROME,args:["--enable-unsafe-swiftshader"]});
  try {
    const p=await b.newPage();
    await p.route("http://simon.test/**",route=>route.request().url().endsWith(".glb")
      ? route.fulfill({path:out+"-core.glb"})
      : route.fulfill({contentType:"text/html",body:'<canvas width="960" height="960"></canvas>'}));
    await p.goto("http://simon.test/");
    await p.addScriptTag({content:code});
    await p.evaluate(async()=>{
      window.draw=await Machine.createMachine(document.querySelector("canvas"),new AbortController().signal,true);
    });
    fs.mkdirSync(out,{recursive:true});
    for(const id of ["idle","red","cyan","green","yellow","purple"]){
      const data=await p.evaluate(pad=>{
        window.draw({pad,mode:"Ranked",energy:0,failed:false});
        return document.querySelector("canvas").toDataURL("image/webp",.92).split(",")[1];
      },id);
      fs.writeFileSync(out+"/"+id+".webp",Buffer.from(data,"base64"));
    }
  }finally{await b.close()}
})();
