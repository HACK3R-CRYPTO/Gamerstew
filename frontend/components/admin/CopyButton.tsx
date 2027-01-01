"use client";

import { useState } from "react";

export function CopyButton({ text, label = "Copy address" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback for non-HTTPS / restricted contexts
      const el = document.createElement("textarea");
      el.value = text;
      el.style.position = "fixed";
      el.style.opacity = "0";
      document.body.appendChild(el);
      el.select();
      try {
        document.execCommand("copy");
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      } finally {
        document.body.removeChild(el);
      }
    }
  };

  return (
    <button
      type="button"
      onClick={onCopy}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        padding: "4px 10px",
        borderRadius: 8,
        border: copied ? "1px solid rgba(21,128,61,0.35)" : "1px solid rgba(109,40,217,0.28)",
        background: copied ? "#dcfce7" : "#f3effc",
        color: copied ? "#15803d" : "#6d28d9",
        fontSize: 12,
        fontWeight: 700,
        cursor: "pointer",
        lineHeight: 1.2,
      }}
    >
      {copied ? "Copied ✓" : label}
    </button>
  );
}
