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

export default function Tournament() {
  const { address } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const isMiniPay = useIsMiniPay();
  const { ready, authenticated, getAccessToken, login } = useAuth();
  const owner = (authenticated || isMiniPay) && address ? address.toLowerCase() : "";
  const router = useRouter();
  const [signInOpen, setSignInOpen] = useState(false);
  const token = useRef(getAccessToken);
  const miniProof = useRef<{ wallet: string; sig: string; msg: string; at: number } | null>(null);
  useEffect(() => {
    token.current = getAccessToken;
  }, [getAccessToken]);
  const [state, setState] = useState<State>({ owner: "" });
  const [manualLink, setManualLink] = useState("");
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
      try {
        const headers: Record<string, string> = {};
        if (owner) {
          if (isMiniPay && !authenticated) {
            if (register) {
              const msg = `GameArena|kickoff|register|${Date.now()}`;
              const sig = await signMessageAsync({ message: msg });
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
                const sig = await signMessageAsync({ message: msg });
                const proofObj = { wallet: owner, sig, msg, at: nowMs };
                miniProof.current = proofObj;
                try { sessionStorage.setItem("kickoff-minipay-view", JSON.stringify(proofObj)); } catch { /* ignore */ }
                headers["x-minipay-sig"] = sig;
                headers["x-minipay-msg"] = msg;
              }
            }
          } else {
            const proof = await token.current();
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
        const response = await fetch("/api/kickoff", {
          method: usePost ? "POST" : "GET",
          headers,
          cache: "no-store",
          signal: controller.signal,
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
        update({ error: retry, status: 503 });
      } finally {
        if (active.current === controller) {
          active.current = null;
          update({ busy: false });
        }
      }
    },
    [owner, isMiniPay, authenticated, signMessageAsync],
  );
  useEffect(() => {
    if (!ready && !isMiniPay) return;
    const refresh = () => {
      if (!document.hidden) void load();
    };
    const timer = setTimeout(refresh, 0);
    const interval = setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
      active.current?.abort();
      active.current = null;
    };
  }, [load, ready, isMiniPay]);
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
  const share = async () => {
    if (!code) return;
    const url = "https://gamearenahq.xyz/tournament?invite=" + code;
    try {
      if (navigator.share) {
        await navigator.share({
          title: "Game Arena",
          text: "I’m in the 2027 Kickoff. Join me on Game Arena!",
          url,
        });
        return;
      }
      await navigator.clipboard.writeText(url);
      setState((prev) => ({ ...prev, notice: "Invite link copied." }));
    } catch (e) {
      if (!(e instanceof Error && e.name === "AbortError")) setManualLink(url);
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
        inviteChoice={inviteCode && isOpen && !props.registered && current?.code!=="invalid_invite" ? (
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
      {manualLink && code && manualLink.endsWith(code) && (
        <dialog
          open
          style={{
            position: "fixed",
            inset: 0,
            margin: "auto",
            maxWidth: "90%",
            borderRadius: 16,
            padding: 24,
            zIndex: 20,
          }}
        >
          <label>
            Copy your invitation
            <input
              readOnly
              value={manualLink}
              onFocus={(e) => e.target.select()}
            />
          </label>
          <button onClick={() => setManualLink("")}>Close</button>
        </dialog>
      )}
    </>
  );
}
