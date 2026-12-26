import { memo, useLayoutEffect, useRef } from "react";
import "./concert.css";

const venues: Record<string, string[]> = {
  lagos: ["#ff7352", "#4dffcd", "#5c21ba"],
  turca: ["#ff487e", "#59edff", "#5424ba"],
  elise: ["#c391ff", "#69ffe0", "#223fa8"],
  mountain: ["#ff762f", "#ffdf60", "#942161"],
  ode: ["#36bcff", "#fc91ff", "#3c2dae"],
};

export default memo(function Concert({
  song,
  combo,
  fever,
  start,
  beat,
}: {
  song: string;
  combo: number;
  fever: boolean;
  start: React.RefObject<number>;
  beat: number;
}) {
  const stage = useRef<SVGSVGElement>(null);
  // Set the beat phase once, including the lead-in before the first note.
  useLayoutEffect(() => {
    stage.current?.style.setProperty(
      "--phase",
      ((start.current - performance.now()) % (beat * 1000)) + "ms",
    );
  }, [start, beat]);
  const [pink, ice, sky] = fever
    ? ["#ff6700", "#fff592", "#ae3060"]
    : (venues[song] ?? venues.turca);
  return (
    <svg
      ref={stage}
      viewBox="0 0 600 240"
      aria-hidden="true"
      className={[
        "concert",
        combo >= 5 && "bass",
        combo >= 10 && "lights",
        combo >= 30 && "crowd",
      ]
        .filter(Boolean)
        .join(" ")}
      style={{ animationDuration: beat + "s" }}
    >
      <defs>
        <radialGradient id="rr-sky" cy="65%" r="65%">
          <stop stopColor={pink} />
          <stop offset=".55" stopColor={sky} />
          <stop offset="1" stopColor="#090525" />
        </radialGradient>
        <linearGradient id="rr-beam" x2="0" y2="1">
          <stop stopColor={ice} stopOpacity="0" />
          <stop offset="1" stopColor="white" stopOpacity=".88" />
        </linearGradient>
        <linearGradient id="rr-metal" x2="1" y2="1">
          <stop stopColor={ice} />
          <stop offset=".29" stopColor="#493885" />
          <stop offset=".68" stopColor="#110b35" />
          <stop offset="1" stopColor={pink} />
        </linearGradient>
        <radialGradient id="rr-cone">
          <stop stopColor={ice} />
          <stop offset=".36" stopColor="#110636" />
          <stop offset=".85" stopColor="#473769" />
          <stop offset="1" stopColor="#06021a" />
        </radialGradient>
        <pattern
          id="rr-windows"
          width="12"
          height="16"
          patternUnits="userSpaceOnUse"
        >
          <path stroke={ice} strokeWidth="3" d="M2 4h6M2 10h3" />
        </pattern>
      </defs>
      <rect width="600" height="240" fill="url(#rr-sky)" />
      <circle
        cx="300"
        cy="124"
        r="96"
        stroke={pink}
        strokeWidth="4"
        fill="none"
      />
      <circle
        cx="300"
        cy="124"
        r="88"
        stroke="white"
        strokeDasharray="2 6"
        strokeWidth="7"
        fill="none"
      />
      {[-1, 1].map((side) => (
        <g
          key={side}
          transform={side === 1 ? "" : "translate(600) scale(-1 1)"}
        >
          {Array.from({ length: 9 }, (_, i) => (
            <g
              key={i}
              transform={`translate(${i * 26} ${64 + ((i * 53) % 77)})`}
            >
              <rect width="25" height="180" fill="#140934" />
              <rect
                width="23"
                height="145"
                fill="url(#rr-windows)"
                opacity=".38"
              />
            </g>
          ))}
          <path
            d="M0 164L72 44L149 164M72 44V168M0 164H215"
            fill="none"
            stroke={pink}
            strokeWidth="3"
          />
          {Array.from({ length: 11 }, (_, i) => (
            <path key={i} stroke={pink} d={`M72 53L${i * 13} 164`} />
          ))}
          <path
            className="beam"
            fill="url(#rr-beam)"
            d="M139 163L10 -15H110Z"
          />
          <path
            className="beam inner"
            fill="url(#rr-beam)"
            d="M200 150L226 -25H300Z"
          />
          <g transform="translate(118 68) skewY(-6)">
            <rect
              width="78"
              height="142"
              rx="9"
              fill="#110926"
              stroke="url(#rr-metal)"
              strokeWidth="5"
            />
            {[34, 100].map((y) => (
              <g key={y} transform={`translate(39 ${y})`}>
                <circle r="31" fill="#07021c" stroke={pink} strokeWidth="3" />
                <circle className="woofer" r="27" fill="url(#rr-cone)" />
                <circle r="10" fill="url(#rr-metal)" stroke={ice} />
              </g>
            ))}
          </g>
          {combo >= 50 && (
            <g transform="translate(88 43)" stroke="#ffe070" strokeWidth="3">
              {Array.from({ length: 12 }, (_, i) => (
                <path
                  key={i}
                  transform={`rotate(${30 * i})`}
                  d="M0 12V31"
                  strokeDasharray="8 12"
                  className="firework"
                />
              ))}
            </g>
          )}
        </g>
      ))}
      {/* Headphones, visor and jacket */}
      <path
        d="M239 167Q242 104 300 110Q358 104 361 167"
        fill="#11052b"
        stroke={pink}
        strokeWidth="5"
      />
      <g className="dj">
        <path
          d="M254 91C249 20 351 20 346 91"
          fill="none"
          stroke="#0c0721"
          strokeWidth="12"
        />
        <rect
          x="244"
          y="76"
          width="112"
          height="33"
          rx="12"
          fill={ice}
          stroke="#221251"
          strokeWidth="5"
        />
        <rect
          x="257"
          y="47"
          width="86"
          height="83"
          rx="35"
          fill="url(#rr-metal)"
          stroke="#100728"
          strokeWidth="4"
        />
        <rect
          x="261"
          y="73"
          width="78"
          height="36"
          rx="17"
          fill="#090626"
          stroke={ice}
          strokeWidth="2"
        />
        <path
          d="M276 95l8-9 8 9m16 0 8-9 8 9"
          stroke={ice}
          strokeWidth="6"
          strokeLinecap="round"
          fill="none"
        />
      </g>
      <path
        d="M192 149H408L390 215H210Z"
        fill="#11082e"
        stroke={ice}
        strokeWidth="4"
      />
      {Array.from({ length: 23 }, (_, i) => (
        <path
          className="led"
          key={i}
          stroke={i % 3 ? pink : ice}
          strokeDasharray="4 2"
          strokeWidth="6"
          d={`M${212 + i * 8} 197v-${10 + ((i * 17) % 32)}`}
        />
      ))}
      <g className="fans" fill="#09051c">
        {Array.from({ length: 36 }, (_, i) => (
          <g
            key={i}
            transform={`translate(${i * 17} ${212 + ((i * 13) % 22)})`}
          >
            <circle r="10" />
            <path d="M-14 40V18Q0 -8 14 18V40" />
            {i % 3 === 0 && (
              <path
                d="M0 24L-16 1L-22 -22M0 24L17 0L21 -15"
                fill="none"
                stroke="#09051c"
                strokeWidth="7"
                strokeLinecap="round"
              />
            )}
          </g>
        ))}
      </g>
    </svg>
  );
});
