/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {chromium}=require("playwright");
const {build}=require("esbuild");

// Render the real header, portal, badges and event handlers with local-only
// fixtures. No credentials, chain calls or live inbox actions are used.
async function bundle(){
  const mocks=`
    export default function Stub(){return null}
    export const FestiveHeaderLights=Stub,SantaCapBadge=Stub,AccountSheet=Stub;
    export const petForLevel=Stub,restingMood=Stub,playClick=Stub,track=Stub,getVatarPlayer=Stub;
    export const useRouter=()=>({}),useLogin=()=>({}),useGasStatus=()=>({}),useSelfVerification=()=>({});
    export const usePushNotifications=()=>({}),useAudioSettings=()=>({appAudioOn:true});
    export const isEmbedded=()=>false,useIsMiniPay=()=>false,MAGIC_ENABLED=false;
    export const celo={id:42220},CONTRACT_ADDRESSES={},ERC20_ABI=[],GAME_PASS_ABI=[],formatEther=()=>"1";
    export const useAccount=()=>({address:window.wallet}),useBalance=()=>({});
    export const useReadContract=({functionName})=>({data:functionName==="hasMinted"?true:undefined});
    // A provider can expose a fresh getter after any render.
    export const useAuth=()=>({ready:true,provider:"wallet",authenticated:!!window.wallet,
      getAccessToken:async()=>window.mode==="token"?new Promise(()=>{}):"fixture"});
    export const inboxUnread=async()=>{window.badges++;return 3};
    export const inboxList=async(token,address,before)=>{
      window.calls++;
      if(window.mode==="hang")return new Promise(resolve=>window.release=resolve);
      if(window.mode==="fail")throw Error("offline");
      if(window.mode==="unavailable")return {ok:false,unavailable:true};
      await new Promise(r=>setTimeout(r,15));
      return {ok:true,unread:1,more:!before,items:[{id:before?"2":"1",kind:"reward",
        sentAt:100,title:before?"Older reward":address+" won",read:false}]};
    };
    export const inboxDelete=async()=>false,inboxMarkRead=async()=>false;
  `;
  const result=await build({
    stdin:{loader:"jsx",resolveDir:process.cwd(),contents:`
      import {createRoot} from "react-dom/client";
      import AppHeader from "./components/AppHeader";
      window.wallet="Player";window.calls=0;window.badges=0;
      const root=createRoot(document.querySelector("main"));
      window.render=()=>root.render(<AppHeader/>);
      window.render();
    `},
    jsx:"automatic",define:{"process.env.NEXT_PUBLIC_BACKEND_URL":"undefined","process.env.NODE_ENV":'"production"'},bundle:true,write:false,
    plugins:[{name:"offline",setup(b){
      b.onResolve({filter:/^(@\/|@privy-io|next\/|wagmi|viem)/},args=>{
        if(["@/components/NotificationsSheet","@/lib/newsUrl"].includes(args.path))return;
        return {path:"fixture",namespace:"offline"};
      });
      b.onLoad({filter:/.*/,namespace:"offline"},()=>({contents:mocks}));
    }}],
  });
  return result.outputFiles[0].text;
}

test("header notification bell",async t=>{
  const code=await bundle();
  const browser=await chromium.launch({executablePath:process.env.CHROME});
  t.after(()=>browser.close());
  for(const width of [1280,360])await t.test(width+"px",async t=>{
    const page=await browser.newPage({viewport:{width,height:720},hasTouch:width<600});
    t.after(()=>page.close());
    page.setDefaultTimeout(2400);
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.route("**/*",r=>r.request().isNavigationRequest()
      ?r.fulfill({contentType:"text/html",body:'<meta name="viewport" content="width=device-width"><style>*{box-sizing:border-box}body{margin:0}</style><main></main>'}):r.abort());
    await page.goto("http://inbox.test/");
    await page.addScriptTag({content:code});
    const bell=page.getByRole("button",{name:"Notifications",exact:true});
    const dialog=page.getByRole("dialog",{name:"Notifications"});
    const click=el=>width<600?el.tap():el.click();
    const close=()=>click(dialog.getByRole("button",{name:"Close",exact:true}));
    await click(bell);
    await dialog.waitFor();
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(()=>window.calls),1,"renders must not restart inbox requests");
    await dialog.getByText("Player won").waitFor();
    const rect=await dialog.boundingBox();
    assert.ok(rect.height>170 && rect.x>=-1 && rect.x+rect.width<=width+1);
    await page.evaluate(()=>{window.mode="fail"});
    const older=dialog.getByRole("button",{name:"Show older"});
    await click(older);
    await dialog.getByRole("alert").waitFor();
    await page.evaluate(()=>{window.mode="ok"});
    await click(older);
    await dialog.getByText("Older reward").waitFor();
    await close();
    await page.evaluate(()=>{window.mode="fail"});
    await click(bell);
    const retry=dialog.getByRole("button",{name:"Try again"});
    await retry.waitFor();
    await page.evaluate(()=>{window.mode="hang"});
    await click(retry);
    await page.waitForFunction(()=>!!window.release);
    await dialog.locator('[aria-busy="true"]').waitFor();
    await retry.waitFor({timeout:12000});
    await page.evaluate(()=>{window.mode="ok"});
    await click(retry);
    await dialog.getByText("Player won").waitFor();
    await page.evaluate(()=>window.release({ok:false,unavailable:true}));
    await dialog.getByText("Player won").waitFor();
    await close();
    await page.evaluate(()=>{window.wallet=undefined;window.render()});
    await click(bell);
    await dialog.getByText("Sign in to see your notifications").waitFor();
    await page.keyboard.press("Escape");
    await dialog.waitFor({state:"hidden"});
    assert.deepEqual(errors,[]);
  });
});

test("inbox server actions release their queue on stalled verification or backend", async()=>{
  const {outputFiles}=await build({
    entryPoints:["app/actions/game.ts"],bundle:true,format:"cjs",write:false,
    define:{"process.env.BACKEND_URL":'"https://fixture.invalid"',"process.env.INTERNAL_SECRET":'"fixture"'},
    plugins:[{name:"local-auth",setup(b){
      b.onResolve({filter:/^(viem|@\/lib\/server\/authProof)$/},()=>({path:"auth",namespace:"mock"}));
      b.onLoad({filter:/.*/,namespace:"mock"},()=>({contents:`
        export const tokenPrimaryWallet=token=>token==="hang"?new Promise(()=>{}):token==="valid";
        export const verifyMessage=()=>false;
      `}));
    }}],
  });
  const budgets=[];
  const signals={timeout(ms){budgets.push(ms);return AbortSignal.timeout(30)}};
  let calls=0;
  const offline=(_,opts)=>new Promise((resolve,reject)=>{
    calls++;
    opts.signal.addEventListener("abort",()=>reject(opts.signal.reason),{once:true});
  });
  const actions=new Function("module","fetch","AbortSignal",outputFiles[0].text+";return module.exports;")({},offline,signals);
  const wallet="0x"+"1".repeat(40);
  let timeout;
  const fail=new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error("Queue still blocked")),1500)});
  try {
    const results=await Promise.race([fail,Promise.all([
      actions.inboxList("hang",wallet),actions.inboxUnread("valid",wallet),
      actions.inboxList("valid",wallet),actions.inboxMarkRead("valid",wallet,{ids:["1"]}),
      actions.inboxDelete("invalid",wallet,{all:true}),
    ])]);
    assert.deepEqual(results.map(v=>v?.unavailable??v),[true,null,true,false,false]);
    assert.equal(calls,3);
    assert.ok(budgets.every(ms=>ms>0&&ms<8000));
  } finally { clearTimeout(timeout); }
});
