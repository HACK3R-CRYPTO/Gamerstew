"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useAccount, useSignMessage } from "wagmi";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { useIsMiniPay } from "@/hooks/useMiniPay";
import SignInSheet from "@/components/SignInSheet";
import { track } from "@/lib/track";
import Arena from "./Arena";
import {
  pendingInvite,
  forgetInvite,
  presentation,
  type EventData,
} from "./event";

type State = {
  owner: string;
  data?: EventData;
  error?: string;
  status?: number;
  code?: string;
  notice?: string;
  busy?: boolean;
};
const retry =
  "Couldn’t refresh the tournament. Check your connection and try again.";

// Never keep a signed-in response between page visits.
let publicPreview: {data:EventData; until:number} | undefined;

export default function Tournament() {
  const { address } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const isMiniPay = useIsMiniPay();
  const { authenticated, getAccessToken, login } = useAuth();
  const owner = (authenticated || isMiniPay) && address ? address.toLowerCase() : "";
  const router = useRouter();
  const [signInOpen, setSignInOpen] = useState(false);
  const signer = useRef(signMessageAsync);
  const token = useRef(getAccessToken);
  const miniProof = useRef<{ wallet: string; sig: string; msg: string; at: number } | null>(null);
  useEffect(() => {
    signer.current = signMessageAsync;
    token.current = getAccessToken;
  }, [getAccessToken, signMessageAsync]);
  const [state, setState] = useState<State>({ owner: "" });
  const [inviteModalUrl, setInviteModalUrl] = useState("");
  const [inviteCopied, setInviteCopied] = useState(false);
  const active = useRef<AbortController | null>(null);
  const [inviteCode, setInviteCode] = useState<string|null>(null);
  const inviteCodeRef=useRef<string|null>(null);
  const current = state.owner === owner ? state : undefined;
  const data = current?.data;
  const load = useCallback(
    async (register = false, withoutInvite = false, requestMiniView = false) => {
      if (active.current) return;
      const controller = new AbortController();
      active.current = controller;
      const update = (patch: Partial<State>) => {
        if (!controller.signal.aborted)
          setState((prev) => ({
            ...(prev.owner === owner ? prev : { owner }),
            ...patch,
          }));
      };
      const invite = pendingInvite(owner);
      setInviteCode(invite);
      if(register && !withoutInvite && invite!==inviteCodeRef.current){
        active.current=null;
        update({error:"The invitation changed. Check your link and refresh before entering.", status:409});
        return;
      }
      inviteCodeRef.current=invite;
      if (register || requestMiniView) update({ busy: true, error: undefined, notice: undefined });
      let signing = false;
      let deadline: ReturnType<typeof setTimeout> | undefined;
      try {
        const headers: Record<string, string> = {};
        if (owner) {
          if (isMiniPay && !authenticated) {
            if (register) {
              const msg = `GameArena|kickoff|register|${Date.now()}|${invite && !withoutInvite ? invite : "direct"}`;
              signing = true;
              const sig = await signer.current({ message: msg });
              signing = false;
              headers["x-minipay-sig"] = sig;
              headers["x-minipay-msg"] = msg;
            } else {
              let cached = miniProof.current;
              if (!cached) {
                try {
                  const raw = sessionStorage.getItem("kickoff-minipay-view");
                  if (raw) cached = JSON.parse(raw);
                } catch { /* ignore */ }
              }
              const fresh = cached && cached.wallet === owner && Date.now() - cached.at < 25 * 60 * 1000;
              if (fresh && cached) {
                miniProof.current = cached;
                headers["x-minipay-sig"] = cached.sig;
                headers["x-minipay-msg"] = cached.msg;
              } else if (requestMiniView) {
                const nowMs = Date.now();
                const msg = `GameArena|kickoff|view|${nowMs}`;
                signing = true;
                const sig = await signer.current({ message: msg });
                signing = false;
                const proofObj = { wallet: owner, sig, msg, at: nowMs };
                miniProof.current = proofObj;
                try { sessionStorage.setItem("kickoff-minipay-view", JSON.stringify(proofObj)); } catch { /* ignore */ }
                headers["x-minipay-sig"] = sig;
                headers["x-minipay-msg"] = msg;
              }
            }
          } else {
            let timeout: ReturnType<typeof setTimeout> | undefined;
            const proof = await Promise.race([
              token.current(),
              new Promise<never>((_,reject) => {
                timeout = setTimeout(() => reject(new Error("Session timeout")), 7000);
              }),
            ]).finally(() => clearTimeout(timeout));
            if (!proof) {
              update({
                status: 401,
                error: "Sign in again to confirm your account.",
              });
              return;
            }
            headers.authorization = "Bearer " + proof;
          }
          if (headers.authorization || headers["x-minipay-sig"]) {
            headers["x-player"] = owner;
            headers["x-event-action"] = register ? "register" : "view";
            if (register && invite && !withoutInvite)
              headers["x-invite"] = invite;
          }
        } else if (register) return;
        const usePost = Boolean(headers.authorization || headers["x-minipay-sig"]);
        if (controller.signal.aborted) return;
        const network = new AbortController();
        controller.signal.addEventListener("abort", () => network.abort(), {once:true});
        deadline = setTimeout(() => network.abort(), usePost ? 18000 : 9000);
        const response = await fetch("/api/kickoff", {
          method: usePost ? "POST" : "GET",
          headers,
          cache: "no-store",
          signal: network.signal,
        });
        const body = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) {
          update({
            error: body.error || retry,
            status: response.status,
            code: body.code,
          });
          return;
        }
        if (!usePost && body.me === null) {
          publicPreview = {data: body, until: Date.now()+30000};
        }
        if (body.me?.registered && invite) {
          forgetInvite();
          setInviteCode(null);inviteCodeRef.current=null;
        }
        if (register && body.me?.registered) track("kickoff_registered");
        // Never wipe an already-loaded personal snapshot when a background MiniPay
        // poll falls back to public GET without a cached view signature.
        setState((prev) => {
          const sameOwner = prev.owner === owner;
          const preservedMe = !usePost && sameOwner && prev.data?.me ? prev.data.me : body.me;
          return {
            ...(sameOwner ? prev : { owner }),
            data: { ...body, me: preservedMe },
            status: 200,
            code: undefined,
            error: undefined,
            notice:
              register && body.me?.registered
                ? "You’re entered. Your place is saved."
                : sameOwner ? prev.notice : undefined,
          };
        });
      } catch {
        update(signing ? {error:"Signing was cancelled or unavailable. Copy this link into your browser and sign in there.", code:withoutInvite?"browser-direct":"browser", status:503} : { error: retry, status: 503 });
      } finally {
        clearTimeout(deadline);
        if (active.current === controller) {
          active.current = null;
          update({ busy: false });
        }
      }
    },
    [owner, isMiniPay, authenticated],
  );
  useEffect(() => {

    const preview = publicPreview;
    if (preview && preview.until>Date.now()) {
      setState(prev => prev.owner===owner && prev.data ? prev : {owner,data:preview.data});
    }
    const refresh = () => {
      if (!document.hidden) void load();
    };
    const timer = setTimeout(refresh, 0);
    const interval = setInterval(refresh, 55000 + Math.random() * 10000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
      active.current?.abort();
      active.current = null;
    };
  }, [load,owner]);
  const props = presentation(data);
  const back = () => encodeURIComponent("/tournament" + (inviteCode ? "?invite=" + inviteCode : ""));
  const signIn = () => setSignInOpen(true);
  let actionLabel: string | undefined;
  let onAction: (() => void) | undefined;
  const isOpen = data?.phase === "registration" || data?.phase === "live";
  if (current?.status === 401) {
    actionLabel = "Sign in again";
    onAction = signIn;
  } else if (current?.status === 403) {
    actionLabel = "Verify my account";
    onAction = () => router.push("/verify?next=" + back());
  } else if (current?.code === "invalid_invite") {
    actionLabel = "Enter without invite";
    onAction = () => void load(true, true);
  } else if (current?.error) {
    actionLabel = "Refresh standings";
    onAction = () => void load();
  } else if (isMiniPay && !authenticated && owner && !data?.me && data?.phase === "ended") {
    actionLabel = "View my standings";
    onAction = () => void load(false, false, true);
  } else if (isOpen && !props.registered) {
    actionLabel = owner ? inviteCode ? "Enter with invite" : "Enter tournament" : "Sign in to enter";
    onAction = owner ? () => void load(true) : signIn;
  }
  const code = data?.me?.code;
  const copyInviteUrl = async (url: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        return true;
      }
    } catch {
      // fall through to textarea copy
    }
    try {
      const el = document.createElement("textarea");
      el.value = url;
      el.setAttribute("readonly", "");
      el.style.position = "fixed";
      el.style.opacity = "0";
      document.body.appendChild(el);
      el.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(el);
      return ok;
    } catch {
      return false;
    }
  };
  const share = async () => {
    if (!code) return;
    const url = "https://gamearenahq.xyz/tournament?invite=" + code;
    const copied = await copyInviteUrl(url);
    setInviteCopied(copied);
    setInviteModalUrl(url);
    if (copied) {
      setState((prev) => ({ ...prev, notice: "Invite link copied." }));
    }
  };
  return (
    <>
      <Arena
        {...props}
        loading={!data && !current?.error}
        actionLabel={actionLabel}
        onAction={onAction}
        onInvite={code && isOpen ? share : undefined}
        busy={current?.busy}
        error={current?.error}
        notice={current?.notice}
        inviteChoice={(current?.code==="browser" || current?.code==="browser-direct") ? (
          <input aria-label="Tournament link for browser" readOnly style={{width:"100%",padding:12}}
            onFocus={e=>e.target.select()} value={"https://gamearenahq.xyz/tournament"+(inviteCode && current?.code==="browser" ? "?invite="+inviteCode : "")} />
        ) : inviteCode && isOpen && !props.registered && current?.code!=="invalid_invite" ? (
          <div style={{background:"#fff9e6",borderRadius:16,padding:"12px 18px",color:"#452905",fontSize:14}}>
            Your inviter can earn points when you play. Your game score stays yours.{" "}
            <button type="button" disabled={current?.busy} style={{color:"#512694",padding:"8px",fontWeight:800,textDecoration:"underline"}} onClick={()=>{forgetInvite();inviteCodeRef.current=null;setInviteCode(null)}}>Remove invite</button>
          </div>
        ):current?.code==="mint_pending"?<a href="/home?ob=1">Finish GamePass setup</a>:null}
      />
      <SignInSheet
        open={signInOpen}
        onClose={() => setSignInOpen(false)}
        onPrivyLogin={() => login()}
        onMagicSuccess={() => {
          setSignInOpen(false);
          void load();
        }}
      />
      {inviteModalUrl && code && inviteModalUrl.endsWith(code) && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share your invite link"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInviteModalUrl("");
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
            background: "rgba(18, 7, 46, 0.72)",
            backdropFilter: "blur(6px)",
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 420,
              borderRadius: 24,
              background: "#ffffff",
              color: "#22104f",
              padding: 22,
              boxShadow: "0 24px 60px rgba(18, 7, 46, 0.45), 0 0 0 1px rgba(109, 40, 217, 0.16)",
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <div>
                <div style={{ fontSize: 18, fontWeight: 900, color: "#22104f" }}>
                  Invite friends to 2027 Kickoff
                </div>
                <div style={{ fontSize: 13, color: "#5e4a8c", marginTop: 2 }}>
                  Earn up to 30 pts for every active new player who joins with your link.
                </div>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setInviteModalUrl("")}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 10,
                  border: "1px solid rgba(109,40,217,0.18)",
                  background: "#f5f0ff",
                  color: "#4c1d95",
                  fontSize: 18,
                  fontWeight: 800,
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              >
                ×
              </button>
            </div>

            <div style={{ display: "flex", gap: 8 }}>
              <input
                readOnly
                value={inviteModalUrl}
                onFocus={(e) => e.target.select()}
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: "10px 12px",
                  borderRadius: 12,
                  border: "1.5px solid rgba(109,40,217,0.22)",
                  background: "#faf7ff",
                  color: "#22104f",
                  fontSize: 13,
                  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                }}
              />
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyInviteUrl(inviteModalUrl);
                  setInviteCopied(ok);
                  if (ok) setState((prev) => ({ ...prev, notice: "Invite link copied." }));
                }}
                style={{
                  padding: "0 16px",
                  borderRadius: 12,
                  border: "none",
                  background: inviteCopied ? "#16a34a" : "#6d28d9",
                  color: "#ffffff",
                  fontSize: 13.5,
                  fontWeight: 800,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                {inviteCopied ? "Copied ✓" : "Copy"}
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`I'm in the Game Arena 2027 Kickoff (9-day tournament starting Wed Jan 6). Join free with my link: ${inviteModalUrl}`)}`}
                target="_blank"
                rel="noreferrer"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  minHeight: 42,
                  borderRadius: 12,
                  background: "#16a34a",
                  color: "#ffffff",
                  fontSize: 13.5,
                  fontWeight: 800,
                  textDecoration: "none",
                }}
              >
                Share on WhatsApp
              </a>
              <a
                href={`https://x.com/intent/tweet?text=${encodeURIComponent(`I'm in the @GameArenaHQ 2027 Kickoff — 9 days of Word Ladder, Rhythm Rush & Street Strike. Join free:`)}&url=${encodeURIComponent(inviteModalUrl)}`}
                target="_blank"
                rel="noreferrer"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  minHeight: 42,
                  borderRadius: 12,
                  background: "#18181b",
                  color: "#ffffff",
                  fontSize: 13.5,
                  fontWeight: 800,
                  textDecoration: "none",
                }}
              >
                Share on X
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
