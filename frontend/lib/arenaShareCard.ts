// ─── Arena match share card ──────────────────────────────────────────────────
// Renders a shareable 1080×1080 result card on a canvas — no server, no
// dependencies. Free forever by design: every shared "I beat the AI" card
// is an ad. Uses Web Share API (files) on mobile, falls back to a PNG
// download on desktop.

type ShareCardInput = {
  outcome: 'player_won' | 'ai_won' | 'tie';
  playerScore: number;
  aiScore: number;
  calledCount?: number;
  totalRounds?: number;
  favoriteMove?: string | null;
  favoritePct?: number | null;
};

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export async function renderArenaShareCard(input: ShareCardInput): Promise<Blob> {
  const S = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = S; canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  const won = input.outcome === 'player_won';
  const tied = input.outcome === 'tie';

  const [arena, player, markov] = await Promise.all([
    loadImage('/games/challenge-arena.webp').catch(() => null),
    loadImage('/games/challenge-ai-v2/challenger.webp').catch(() => null),
    loadImage('/games/challenge-ai-v2/markov.webp').catch(() => null),
    document.fonts?.load('88px "Melon Pop"').catch(() => null),
  ]);
  const accent = won ? '#74ffcb' : tied ? '#e2ccff' : '#ffce61';
  const headline = won ? 'I beat MARKOV!' : tied ? 'Dead even!' : 'MARKOV got me!';
  const challenge = won ? 'Can you beat him too?' : tied ? 'Can you break the tie?' : 'Can you beat the AI?';
  const white = '#fff';
  const ink = '#130830';
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, S, S);
  if (arena) {
    const scale = Math.max(S / arena.width, 700 / arena.height);
    const w = arena.width * scale, h = arena.height * scale;
    ctx.drawImage(arena, (S - w) / 2, (700 - h) * .55, w, h);
  }
  const wash = ctx.createLinearGradient(0, 0, S, 0);
  wash.addColorStop(0, '#008ff887');
  wash.addColorStop(.5, '#31106525');
  wash.addColorStop(1, '#ff621c77');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, S, 700);
  if (player && markov) {
    ctx.drawImage(player, -80, 75, 710, 710);
    ctx.drawImage(markov, 450, 75, 710, 710);
  }
  const fade = ctx.createLinearGradient(0, 0, 0, 700);
  fade.addColorStop(0, '#120630eb');
  fade.addColorStop(.23, '#12063000');
  fade.addColorStop(.47, '#12063000');
  fade.addColorStop(.82, '#130830ed');
  fade.addColorStop(1, ink);
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, S, 700);

  ctx.fillStyle = ink;
  ctx.fillRect(0, 700, S, S - 700);
  ctx.textAlign = 'center';
  const text = (value: string, x: number, y: number, size: number, color: string, display = false, width = 960) => {
    ctx.fillStyle = color;
    ctx.font = display ? `${size}px "Melon Pop", system-ui, sans-serif` : `800 ${size}px system-ui, sans-serif`;
    ctx.fillText(value, x, y, width);
  };
  text('Game Arena', 197, 78, 52, white, true, 310);
  text('CHALLENGE AI', 887, 72, 34, white);
  text('ME', 260, 492, 34, '#90eaff');
  text('MARKOV', 820, 492, 34, '#ffcd65');
  text(String(input.playerScore), 260, 667, 187, white, true, 350);
  text(String(input.aiScore), 820, 667, 187, white, true, 350);
  ctx.fillStyle = '#ab92eb';
  ctx.fillRect(503, 580, 74, 13);
  text(headline, 540, 789, 94, accent, true);
  text(challenge, 540, 864, 47, '#e0d6ff');
  ctx.fillStyle = '#ffffff33';
  ctx.fillRect(70, 917, 940, 2);
  text('gamearenahq.xyz', 540, 1010, 57, white, true);

  return new Promise((resolve) => canvas.toBlob((b) => resolve(b!), 'image/png'));
}

// Can this device open a native share sheet with an image file?
export function canNativeShare(): boolean {
  if (typeof navigator === 'undefined' || !navigator.canShare) return false;
  try {
    const probe = new File([new Blob(['x'])], 'probe.png', { type: 'image/png' });
    return navigator.canShare({ files: [probe] });
  } catch { return false; }
}

// Native share sheet (mobile) — one tap to WhatsApp/TG/X.
export async function nativeShareCard(blob: Blob): Promise<boolean> {
  const file = new File([blob], 'gamearena-markov.png', { type: 'image/png' });
  try {
    await navigator.share({
      files: [file],
      title: 'GameArena',
      text: 'I fought MARKOV, the AI that learns your patterns ⚔️ gamearenahq.xyz',
    });
    return true;
  } catch { return false; /* user cancelled */ }
}

// Desktop path: save the PNG.
export function downloadCard(blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'gamearena-markov.png';
  a.click();
  URL.revokeObjectURL(url);
}
