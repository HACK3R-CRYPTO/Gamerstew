import { memo, useId } from "react";

const skies = [
  "linear-gradient(#080722,#271452 55%,#742e83 73%,#ff9161 86%,#261052)",
  "linear-gradient(#090827,#292568 58%,#8c67cf 78%,#ffb59d 95%)",
  "linear-gradient(#030b27,#082953 54%,#236c83 78%,#7dffe3)",
  "linear-gradient(#05051a,#17133d 56%,#463d91 84%,#92cfff)",
  "linear-gradient(#04031a,#210f4c 57%,#751386 86%,#ff7dca)",
];

// Deterministic geometry keeps the skyline and stars still across taps and hydration.
const stars = Array.from({ length: 104 }, (_, i) => {
  const x = (i * 277) % 1021, y = (i * i * 43 + 67) % 977;
  return `M${x} ${y}h${i % 7 ? 1 : 3}`;
}).join("");

const buildings = Array.from({ length: 55 }, (_, i) => {
  const x = i * 17, y = 138 - (i * i * 11 + i * 3) % 56;
  return `M${x} 161V${y}h5v-4h8v4h3V161Z`;
}).join("");

const windows = Array.from({ length: 55 }, (_, i) => {
  const x = i * 17, y = 138 - (i * i * 11 + i * 3) % 56;
  return `M${x + 3} ${y + 4}h7m-3 6h5M${x + 2} 148h3`;
}).join("");

function Lagoon() {
  return (
    <svg viewBox="0 0 900 240" preserveAspectRatio="none" width="100%" height="100%">
      <path d={buildings} fill="#392058" />
      <path d={windows} stroke="#ffbb80" strokeWidth="2" opacity=".67" />
      <path fill="#211445" d="M0 156H900V240H0Z" />
      <path stroke="#fe9785" opacity=".44" strokeDasharray="42 7 19 5 17 9" d="M0 158H900M96 163H425M200 168H320M560 165H854" />
      {/* The bridge crosses the lagoon from the left bank. */}
      <path stroke="#321a4a" strokeWidth="2" d={Array.from({ length: 15 }, (_, i) => `M230 ${24 + Math.abs(7 - i) * 3}L${230 + (i - 7) * 29} 139`).join("")} />
      <path fill="#150d34" d="M0 136H605L632 143H0ZM215 179L228 16H233L244 179Z" />
      <path stroke="#ffb97f" strokeDasharray="4 8" strokeWidth="2" d="M0 135H594M229 17h4" />
      <path fill="#160c37" d="M0 157V95H39V136H90V116H125V148H152V190H0ZM592 193V126H664V66H673V53H683V17H687V53H700V74H713V148H732V105H767V117H798V56H859V137H900V193Z" />
      <path stroke="#ea82ac" strokeWidth="3" strokeDasharray="7 5" opacity=".8" d="M667 81H708M672 88H698M693 101H711M677 124H705M803 68H855M802 76H852M813 106H857M743 127H762" />
      <path fill="#0b0825" d="M0 148Q94 180 200 180T500 211Q770 185 900 158V240H0Z" />
      {[false, true].map(right => (
        <g key={String(right)} transform={right ? "translate(900 15) scale(-1 1)" : undefined} fill="#0b0825">
          <path d="M36 205Q88 129 66 65Q83 107 59 206ZM68 68Q29 34 0 62Q13 37 52 44Q11 4 1 25Q33 -3 69 54Q79 7 120 13Q84 25 77 57Q126 22 147 69Q104 40 82 65Q132 65 120 110Q118 85 73 70Q35 93 43 116Q23 91 68 68Z" />
        </g>
      ))}
    </svg>
  );
}

const SimonSky = memo(function SimonSky({ round, mode }: { round: number; mode: string }) {
  const level = Math.min(4, Math.floor((Math.max(1, round) - 1) / 5));
  const id = useId();
  const glow = mode === "lightning" ? "#64e2ff" : mode === "reverse" ? "#f497ff" : mode === "practice" ? "#93e4ee" : "#ffbf8e";
  return (
    <div aria-hidden className="simon-sky" style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", background: skies[0] }}>
      {skies.slice(1).map((sky, i) => (
        <div key={sky} className="simon-stratum" style={{ background: sky, opacity: level === i + 1 ? 1 : 0 }} />
      ))}
      <svg viewBox="0 0 1024 1024" width="100%" height="100%" preserveAspectRatio="none" style={{ position: "absolute", inset: 0 }}>
        <path d={stars} stroke="#f0faff" strokeLinecap="round" strokeWidth="1.6" opacity=".52" vectorEffect="non-scaling-stroke" />
      </svg>
      <div style={{ position: "absolute", top: "19%", right: mode === "reverse" ? undefined : "10%", left: mode === "reverse" ? "10%" : undefined, width: "clamp(38px, 6.8vmin, 115px)", aspectRatio: "1", borderRadius: "50%", background: `linear-gradient(147deg,#fff7dd,${glow} 47%,#b469ce 90%)`, boxShadow: `0 0 21px ${glow}70,0 0 85px 15px ${glow}50`, opacity: .78 }}>
        <div className="simon-stratum" style={{ inset: "34% -49%", borderRadius: "50%", border: "2px solid #d6c2ff", transform: "rotate(-24deg)", opacity: level >= 3 ? .85 : 0 }} />
      </div>
      <div className="simon-stratum" style={{ top: "74%", minWidth: "51vh", width: "100%", left: "50%", transform: "translateX(-50%)", opacity: level === 0 ? 1 : 0 }}>
        <Lagoon />
      </div>
      <svg className="simon-stratum" width="100%" height="100%" viewBox="0 0 900 800" preserveAspectRatio="none" style={{ opacity: level === 1 || level === 2 ? 1 : 0 }}>
        <defs>
          <linearGradient id={id} x2="0" y2="1">
            <stop stopColor={level === 2 ? "#83ffcd" : "#ffe3fc"} />
            <stop offset=".55" stopColor="#6046a3" />
            <stop offset="1" stopColor="#150f42" />
          </linearGradient>
        </defs>
        <path fill={`url(#${id})`} d="M0 558Q57 548 87 621Q125 601 154 654Q233 619 297 695Q320 671 360 699Q382 679 450 701Q580 622 609 655Q655 579 749 635Q754 579 813 584Q833 522 900 548V800H0Z" />
        <path fill="#1c174e" opacity=".74" d="M0 690Q60 651 125 715Q219 685 253 748Q310 718 382 771L587 789Q624 721 712 729Q787 663 821 691Q837 616 900 640V800H0Z" />
      </svg>
      <div className="simon-stratum" style={{ opacity: level === 2 ? .65 : 0, background: "linear-gradient(118deg,transparent 10%,#13e5bd85 18%,transparent 25%),linear-gradient(72deg,transparent 72%,#71ffcab0 82%,transparent 90%)" }} />
      <div className="simon-stratum" style={{ opacity: level >= 3 ? 1 : 0, background: "radial-gradient(ellipse 77% 28% at 50% 110%,#0d082a 88%,#7660ba 97%,#fff 99%,#8be3ff66 100%,transparent 112%)" }} />
      <div className="simon-stratum" style={{ opacity: level === 4 ? .7 : 0, background: "radial-gradient(ellipse 62% 16% at 50% 88%,transparent 63%,#ff9ed144 75%,#ffbbff 76%,transparent 78%)" }} />
      <div className="simon-stratum" style={{ background: "linear-gradient(#03051b77,transparent 23%,transparent 78%,#06051b80),radial-gradient(ellipse 49% 43% at center,#090524a6,transparent)" }} />
      <style>{`
        .simon-sky .simon-stratum { position: absolute; inset: 0; transition: opacity .6s ease; }
        @media (prefers-reduced-motion: reduce) { .simon-sky .simon-stratum { transition: none; } }
      `}</style>
    </div>
  );
});

export default SimonSky;
