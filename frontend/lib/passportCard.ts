import type { PassportData } from "./passport";

export type CardStats = Pick<
  PassportData,
  "level" | "verified" | "gamesPlayed" | "rank" | "streak"
>;

export async function passportCard(
  name: string,
  stats: CardStats,
  handle: string,
) {
  const { toDataURL } = await import("qrcode");
  const qr = new Image();
  qr.src = await toDataURL(
    "https://gamearenahq.xyz/pass/" + encodeURIComponent(handle),
    {
      width: 196,
      margin: 4,
      errorCorrectionLevel: "M",
      color: { dark: "#180B3B", light: "#FFFFFF" },
    },
  );
  await qr.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const c = canvas.getContext("2d");
  if (!c) throw Error("Canvas unavailable");
  const pet = document.querySelector<HTMLImageElement>("[data-pass-pet]");
  const scene = document.querySelector<HTMLImageElement>("[data-pass-scene]");
  if (!pet) throw Error("Missing pet");
  await Promise.race([
    Promise.all([
      pet.decode(),
      scene?.decode().catch(() => null),
      document.fonts.load('80px "Melon Pop"').catch(() => null),
    ]),
    new Promise((resolve) => setTimeout(resolve, 3500)),
  ]);
  if (!pet.naturalWidth) throw Error("Pet unavailable");
  function paint(
    img: HTMLImageElement,
    w: number,
    h: number,
    centerY: number,
    cover = false,
  ) {
    const scale = (cover ? Math.max : Math.min)(
      w / img.naturalWidth,
      h / img.naturalHeight,
    );
    const width = img.naturalWidth * scale,
      height = img.naturalHeight * scale;
    c!.drawImage(img, 540 - width / 2, centerY - height / 2, width, height);
  }
  const base = c.createRadialGradient(540, 420, 50, 540, 420, 760);
  base.addColorStop(0, "#aa87ff");
  base.addColorStop(1, "#241250");
  c.fillStyle = base;
  c.fillRect(0, 0, 1080, 1350);
  if (scene?.naturalWidth) paint(scene, 1080, 1000, 500, true);
  const shade = c.createLinearGradient(0, 0, 0, 1350);
  shade.addColorStop(0, "#150635ed");
  shade.addColorStop(0.28, "#2d056308");
  shade.addColorStop(0.54, "#1b0b47ed");
  shade.addColorStop(0.75, "#160836");
  c.fillStyle = shade;
  c.fillRect(0, 0, 1080, 1350);
  function label(
    text: string,
    x: number,
    y: number,
    size: number,
    color: string,
    max: number,
    display = false,
  ) {
    c!.font = display
      ? size + 'px "Melon Pop", sans-serif'
      : "bold " + size + "px system-ui";
    c!.fillStyle = color;
    c!.textAlign = "center";
    c!.textBaseline = "middle";
    c!.fillText(text, x, y, max);
  }
  const gold = c.createLinearGradient(0, 0, 1080, 1350);
  [
    "#b67928",
    "#ffefa0",
    "#fffbdc",
    "#e49e38",
    "#fff6c1",
    "#b77629",
    "#ffec9f",
  ].forEach((color, i) => gold.addColorStop(i / 6, color));
  const frame = (
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    fill: string | CanvasGradient,
    line?: string | CanvasGradient,
    stroke = 3,
  ) => {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fillStyle = fill;
    c.fill();
    if (line) {
      c.lineWidth = stroke;
      c.strokeStyle = line;
      c.stroke();
    }
  };
  const star = (x: number, y: number, r: number) => {
    c.fillStyle = gold;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const d = i % 2 ? r * 0.28 : r;
      c.lineTo(
        x + Math.sin((i * Math.PI) / 4) * d,
        y + Math.cos((i * Math.PI) / 4) * d,
      );
    }
    c.closePath();
    c.fill();
  };
  // Foil border and fine inset line.
  frame(14, 14, 1052, 1322, 58, "transparent", "#160833", 32);
  frame(25, 25, 1030, 1300, 50, "transparent", gold, 8);
  frame(39, 39, 1002, 1272, 38, "transparent", "#ffecaf80", 2);
  label("Game Arena", 265, 112, 65, "#ffffff", 395, true);
  label("P L A Y E R   P A S S P O R T", 782, 113, 26, "#ffefbd", 415);
  const glow = c.createRadialGradient(540, 410, 80, 540, 410, 365);
  glow.addColorStop(0, "#fff9d5b0");
  glow.addColorStop(1, "#ffe39c00");
  c.fillStyle = glow;
  c.fillRect(120, 150, 840, 600);
  for (const radius of [270, 284]) {
    c.beginPath();
    c.arc(540, 439, radius, 0, 2 * Math.PI);
    c.strokeStyle = "#fff5c680";
    c.lineWidth = radius === 270 ? 4 : 2;
    c.stroke();
  }
  for (const [x, y, r] of [
    [240, 310, 27],
    [823, 449, 26],
    [785, 244, 12],
    [183, 484, 11],
    [323, 221, 12],
    [800, 569, 13],
  ])
    star(x, y, r);
  for (const [y, color] of [
    [647, "#5b3396"],
    [635, "#210d4b"],
    [626, "#9674e1"],
  ] as const) {
    c.beginPath();
    c.ellipse(540, y, 280, 47, 0, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
    c.lineWidth = 5;
    c.strokeStyle = gold;
    c.stroke();
  }
  c.save();
  c.shadowOffsetY = 18;
  c.shadowBlur = 26;
  c.shadowColor = "#21034ea8";
  paint(pet, 515, 515, 412);
  c.restore();
  label(name, 540, 759, 96, "white", 900, true);
  const levelX = stats.verified ? 425 : 540;
  frame(levelX - 100, 825, 200, 58, 29, gold);
  label("LEVEL " + stats.level, levelX, 854, 28, "#2c1654", 170);
  if (stats.verified) {
    frame(545, 825, 210, 58, 29, "#9dffdf");
    label("✓ VERIFIED", 650, 854, 27, "#073f3e", 185);
  }
  frame(75, 926, 930, 163, 30, "#ffffff10", "#d7c3ff44", 2);
  const values = [
    ["All-time rank", stats.rank ? "#" + stats.rank : "–"],
    ["Games played", stats.gamesPlayed.toLocaleString("en-US")],
    ["Play streak", stats.streak + "d"],
  ];
  values.forEach(([title, value], i) => {
    const x = 230 + i * 310;
    if (i) {
      c.fillStyle = "#ffffff35";
      c.fillRect(x - 156, 960, 2, 95);
    }
    label(value, x, 991, 67, i ? "white" : "#ffdc76", 258, true);
    label(title, x, 1053, 27, "#d6ccff", 265);
  });
  c.drawImage(qr, 800, 1103);
  label("Scan to see my scores", 395, 1165, 47, "#fff", 615, true);
  label("gamearenahq.xyz", 395, 1236, 35, "#ffdb82", 615);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob?.size ? resolve(blob) : reject(Error("Export failed"))),
      "image/png",
    ),
  );
}
