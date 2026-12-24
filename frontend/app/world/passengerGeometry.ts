import * as THREE from "three";

export type Pose = "danfo" | "keke" | "okada" | "pillion" | "passenger" | "taxi" | "taxiPassenger" | "conductor";
type Point = [number, number, number];
const cache = new Map<string, THREE.BufferGeometry>();
const shirts = ["#d99038", "#287477", "#d7e2e3", "#a63937", "#4164ab", "#8b3f69", "#e5bc6d", "#345551"];
const skins = ["#874938", "#aa6247", "#703929", "#99583f", "#693524"];

// One reusable indexed mesh per pose and palette. Ring profiles define
// anatomical contours with no per-frame skinning, materials or textures.
export function passengerGeometry(pose: Pose, seed: number) {
  const style = Math.abs(Math.trunc(seed)) % shirts.length;
  const key = pose + style;
  const found = cache.get(key);
  if (found) return found;
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const shirt = shirts[style],
    skin = skins[style % skins.length],
    hair = "#22191a";
  const pants = style % 2 ? "#273044" : "#353338",
    trim = style % 2 ? "#eed9ab" : "#263447";
  const up = new THREE.Vector3(0, 1, 0);
  // Each row describes the height, lateral radius, depth and centre offset.
  type Row = [number, number, number, number?];
  function profile(at: Point, rows: Row[], color: string, sides = 8, rotation?: THREE.Quaternion) {
    const base = positions.length / 3;
    const tint = new THREE.Color(color);
    const vertex = new THREE.Vector3();
    for (let j = 0; j < rows.length; j++) {
      const [y, w, d, z = 0] = rows[j];
      const shade = j === 0 ? 0.75 : 1;
      for (let i = 0; i < sides; i++) {
        const a = (i * 2 * Math.PI) / sides;
        vertex.set(w * Math.sin(a), y, z + d * Math.cos(a));
        if (rotation) vertex.applyQuaternion(rotation);
        positions.push(at[0] + vertex.x, at[1] + vertex.y, at[2] + vertex.z);
        colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
        const a0 = base + j * sides + i,
          b = base + j * sides + ((i + 1) % sides);
        if (j) indices.push(a0 - sides, b - sides, a0, a0, b - sides, b);
      }
    }
    const top = base + (rows.length - 1) * sides;
    for (let i = 1; i < sides - 1; i++) indices.push(base, base + i + 1, base + i, top, top + i, top + i + 1);
  }
  function limb(a: Point, b: Point, r: number, end: number, c: string) {
    const direction = new THREE.Vector3().fromArray(b).sub(new THREE.Vector3().fromArray(a));
    const h = direction.length();
    profile(
      a,
      [
        [-0.4 * r, r * 0.7, r * 0.7],
        [0.12 * h, r, r],
        [h, end, end],
      ],
      c,
      6,
      new THREE.Quaternion().setFromUnitVectors(up, direction.normalize()),
    );
  }
  function oval(at: Point, w: number, h: number, d: number, c: string, sides = 6, rotation?: THREE.Quaternion) {
    profile(
      at,
      [
        [-h, w * 0.35, d * 0.35],
        [0, w, d],
        [h, w * 0.38, d * 0.38],
      ],
      c,
      sides,
      rotation,
    );
  }
  const cab = pose === "taxi" || pose === "taxiPassenger";
  // Follow a sequence of paired vertices for fabric, brows and the curved lip.
  function strip(pairs: [Point, Point][], shade: string) {
    const tint = new THREE.Color(shade);
    for (const [j, [a, b]] of pairs.entries()) {
      const k = positions.length / 3;
      positions.push(...a, ...b);
      colors.push(tint.r, tint.g, tint.b, tint.r, tint.g, tint.b);
      if (j) indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
  }
  const bike = pose === "okada" || pose === "pillion",
    standing = pose === "conductor";
  const driver = pose === "okada" || pose === "danfo" || pose === "keke" || pose === "taxi";
  const lean = pose === "okada" ? 0.21 : standing ? 0.17 : driver ? 0.09 : pose === "pillion" ? 0.08 : -0.025;
  profile(
    [0, 0, 0],
    [
      [0.005, 0.15, 0.106],
      [0.16, 0.14, 0.108, lean * 0.2],
      [0.37, 0.177, 0.116, lean * 0.74],
      [0.49, 0.184, 0.105, lean],
      [0.54, 0.077, 0.081, lean],
    ],
    shirt,
  );
  profile(
    [0, 0, 0],
    [
      [0.504, 0.119, 0.109, lean],
      [0.544, 0.084, 0.087, lean],
    ],
    trim,
  );
  if (cab) {
    // Webbing runs from the outboard shoulder to the inboard buckle.
    const s = driver ? 1 : -1;
    const webbing: Point[] = [
      [0.19 * s, 0.492, lean - 0.096],
      [0.155 * s, 0.523, lean + 0.019],
      [0.131 * s, 0.501, lean + 0.096],
      [0.112 * s, 0.471, lean + 0.103],
      [0.062 * s, 0.416, lean * 0.86 + 0.123],
      [0, 0.338, lean * 0.67 + 0.123],
      [-0.084 * s, 0.217, lean * 0.35 + 0.107],
      [-0.155 * s, 0.107, 0.063],
    ];
    strip(
      webbing.map(([x, y, z]) => [
        [x + 0.022, y, z],
        [x - 0.022, y, z],
      ]),
      "#20232c",
    );
  }
  limb([0, 0.52, lean], [0, 0.64, lean + 0.02], 0.067, 0.06, skin);
  // Head turns vary along the bench. Riders look along the road.
  const yaw = new THREE.Quaternion().setFromAxisAngle(up, standing ? 0.58 : driver ? 0 : ((style % 5) - 2) * 0.24);
  const head: Point = [0, 0.7, lean + 0.038];
  function face(x: number, y: number, z: number): Point {
    const v = new THREE.Vector3(x, y, z).applyQuaternion(yaw);
    return [head[0] + v.x, head[1] + v.y, head[2] + v.z];
  }
  if (cab) {
    // Broad cheekbones, recessed temples and a rounded chin silhouette.
    profile(
      head,
      [
        [-0.115, 0.04, 0.051, 0.039],
        [-0.098, 0.065, 0.079, 0.025],
        [-0.06, 0.083, 0.093, 0.016],
        [-0.022, 0.098, 0.111, 0.003],
        [0.005, 0.097, 0.104, 0.002],
        [0.031, 0.095, 0.106],
        [0.086, 0.089, 0.094, -0.009],
        [0.126, 0.055, 0.062, -0.012],
      ],
      skin,
      12,
      yaw,
    );
    for (const side of [-1, 1]) {
      oval(face(0.098 * side, -0.01, -0.007), 0.016, 0.034, 0.02, skin, 6, yaw);
      oval(face(0.106 * side, -0.011, 0.004), 0.01, 0.02, 0.011, "#6b382c", 5, yaw);
      const angle = yaw.clone().multiply(new THREE.Quaternion().setFromAxisAngle(up, side * 0.36));
      oval(face(0.038 * side, 0.002, 0.099), 0.019, 0.007, 0.006, "#bfa38e", 8, angle);
      oval(face(0.036 * side, 0.002, 0.105), 0.008, 0.007, 0.004, hair, 7, angle);
      oval(face(0.034 * side, 0.005, 0.109), 0.002, 0.002, 0.001, "#fff4df", 4, angle);
      const brow = [
        [0.014, 0.018, 0.106],
        [0.041, 0.025, 0.101],
        [0.058, 0.022, 0.091],
        [0.072, 0.014, 0.077],
      ];
      if (side > 0) brow.reverse();
      strip(
        brow.map(([x, y, z]) => [face(side * x, y - 0.005, z + 0.003), face(side * x, y + 0.004, z + 0.004)]),
        hair,
      );
      if (!driver && style % 2) oval(face(0.101 * side, -0.04, -0.001), 0.008, 0.012, 0.009, "#e9bd68", 5, yaw);
    }
    profile(
      face(0, 0, 0.106),
      [
        [-0.043, 0.012, 0.009, 0.009],
        [-0.034, 0.022, 0.016, 0.01],
        [-0.024, 0.015, 0.018, 0.008],
        [0.018, 0.008, 0.008],
      ],
      skin,
      7,
      yaw,
    );
    for (const side of [-1, 1]) oval(face(0.011 * side, -0.039, 0.123), 0.005, 0.002, 0.003, "#51291f", 5, yaw);
    const lips = [-0.032, -0.016, 0, 0.016, 0.032].map((x) => [
      x,
      -0.066 + Math.abs(x) * 0.18,
      0.11 - Math.abs(x) * 0.22,
    ]);
    strip(
      lips.map(([x, y, z]) => [face(x, y + 0.006, z), face(x, y - 0.001, z + 0.002)]),
      "#592d28",
    );
    strip(
      lips.map(([x, y, z]) => [face(x, y - 0.001, z + 0.002), face(x, y - 0.008, z)]),
      "#9f5144",
    );
  } else {
    profile(
      head,
      [
        [-0.115, 0.048, 0.058, 0.038],
        [-0.066, 0.088, 0.091, 0.013],
        [0.01, 0.102, 0.111],
        [0.085, 0.098, 0.106, -0.006],
        [0.126, 0.059, 0.07, -0.012],
      ],
      skin,
      8,
      yaw,
    );
    for (const side of [-1, 1]) {
      oval(face(0.099 * side, -0.009, -0.008), 0.015, 0.032, 0.019, skin, 5, yaw);
      oval(face(0.041 * side, 0.002, 0.098), 0.018, 0.008, 0.008, hair, 5, yaw);
      oval(face(0.042 * side, 0.023, 0.093), 0.026, 0.006, 0.011, hair, 5, yaw);
    }
    oval(face(0, -0.023, 0.108), 0.02, 0.033, 0.023, skin, 5, yaw);
    oval(face(0, -0.067, 0.101), 0.032, 0.008, 0.009, "#572b28", 5, yaw);
  }
  if (bike) {
    // Open-face helmet with ear protection, visor rim and reflective band.
    profile(
      head,
      [
        [0.03, 0.14, 0.15, -0.015],
        [0.104, 0.134, 0.142, -0.018],
        [0.16, 0.096, 0.109, -0.02],
        [0.18, 0.049, 0.061, -0.02],
      ],
      driver ? "#ecac21" : "#d4dde2",
      10,
      yaw,
    );
    profile(
      head,
      [
        [0.029, 0.143, 0.16, -0.014],
        [0.052, 0.144, 0.157, -0.014],
      ],
      hair,
      10,
      yaw,
    );
    profile(
      head,
      [
        [0.089, 0.139, 0.148, -0.018],
        [0.105, 0.136, 0.145, -0.018],
      ],
      "#f4ebcd",
      10,
      yaw,
    );
    for (const side of [-1, 1]) oval(face(0.108 * side, -0.007, -0.035), 0.036, 0.083, 0.084, hair, 6, yaw);
    oval(face(0, 0.026, 0.116), 0.13, 0.03, 0.081, hair, 8, yaw);
  } else if (standing || style % 4 === 0) {
    profile(
      head,
      [
        [0.032, 0.118, 0.134, -0.006],
        [0.105, 0.108, 0.111, -0.01],
        [0.14, 0.064, 0.064],
      ],
      trim,
      8,
      yaw,
    );
    oval(face(0, 0.04, 0.126), 0.114, 0.014, 0.095, trim, 8, yaw);
  } else if (style % 4 === 1) {
    profile(
      head,
      [
        [0.032, 0.112, 0.134, -0.018],
        [0.09, 0.144, 0.148, -0.03],
        [0.165, 0.131, 0.122, -0.02],
        [0.19, 0.079, 0.082],
      ],
      "#c35b31",
      8,
      yaw,
    );
    profile(
      head,
      [
        [0.078, 0.144, 0.151, -0.03],
        [0.104, 0.146, 0.152, -0.03],
      ],
      "#fac16a",
      8,
      yaw,
    );
    oval(face(0.091, 0.139, 0.064), 0.073, 0.046, 0.066, "#e19146", 6, yaw);
  } else {
    profile(
      head,
      [
        [0.035, 0.11, 0.126, -0.012],
        [0.111, 0.103, 0.115, -0.014],
        [0.142, 0.064, 0.076, -0.02],
      ],
      hair,
      8,
      yaw,
    );
    if (cab) for (const side of [-1, 1]) oval(face(side * 0.096, 0.026, 0.022), 0.011, 0.034, 0.026, hair, 6, yaw);
    if (style % 4 === 2) oval(face(0, 0.063, -0.125), 0.09, 0.096, 0.081, hair, 7, yaw);
  }

  for (const side of [-1, 1]) {
    const hip: Point = [0.081 * side, 0.066, 0];
    const knee: Point = standing
      ? [0.114 * side, -0.31, -0.044]
      : bike
        ? [0.222 * side, -0.133, 0.304]
        : [0.108 * side, 0.016, 0.347];
    const ankle: Point = standing
      ? [0.126 * side, -0.667, -0.112]
      : bike
        ? [0.23 * side, -0.48, driver ? -0.018 : 0.094]
        : [0.11 * side, -0.28, 0.34];
    limb(hip, knee, 0.098, 0.074, pants);
    limb(knee, ankle, 0.074, 0.049, pants);
    oval([ankle[0], ankle[1] - 0.024, ankle[2] + 0.057], 0.065, 0.061, 0.135, hair);
    oval([ankle[0], ankle[1] - 0.071, ankle[2] + 0.057], 0.068, 0.016, 0.138, "#aba99b");

    const shoulder: Point = [0.167 * side, 0.445, lean];
    let elbow: Point = [0.181 * side, 0.184, 0.025];
    let hand: Point = [0.08 * side, 0.124, 0.29];
    if (driver) {
      elbow = [side * (bike ? 0.306 : 0.232), bike ? 0.222 : 0.216, bike ? 0.337 : 0.204];
      if (pose === "okada") hand = [0.3 * side, 0.15, 0.6];
      else if (pose === "keke") hand = [0.3 * side, 0.4, 0.42];
      else if (pose === "taxi") {
        elbow = [side * 0.25, 0.244, 0.219];
        hand = [0.161 * side, 0.45, 0.4];
      } else hand = [0.16 * side, 0.34, 0.4];
    } else if (bike) {
      elbow = [0.254 * side, 0.224, 0.274];
      hand = [0.19 * side, 0.202, 0.55];
    } else if (standing) {
      // Local +Z points out of the sliding door after the quarter turn.
      elbow = side < 0 ? [-0.29, 0.552, -0.074] : [0.285, 0.345, 0.382];
      hand = side < 0 ? [-0.33, 0.566, -0.25] : [0.357, 0.446, 0.611];
    }
    const cuff: Point = [
      shoulder[0] * 0.33 + elbow[0] * 0.67,
      shoulder[1] * 0.33 + elbow[1] * 0.67,
      shoulder[2] * 0.33 + elbow[2] * 0.67,
    ];
    limb(shoulder, cuff, 0.078, 0.063, shirt);
    limb(cuff, elbow, 0.055, 0.049, skin);
    limb(elbow, hand, 0.051, 0.033, skin);
    const glove = bike && driver ? hair : skin;
    oval(hand, 0.043, 0.05, 0.059, glove);
    if (pose === "taxi") {
      for (let i = -1; i <= 1; i++) {
        oval([hand[0] - 0.013 * side, hand[1] + 0.021 * i, hand[2] + 0.043], 0.032, 0.012, 0.019, skin, 5);
      }
    }
    if (driver || standing) {
      oval([hand[0] - 0.033 * side, hand[1] + 0.016, hand[2] + 0.023], 0.022, 0.034, 0.023, glove, 5);
    }
    if (standing && side > 0) {
      // A fan of folded fares in the conductor’s raised hand.
      for (const i of [-1, 0, 1]) {
        const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), i * 0.33);
        profile(
          hand,
          [
            [0.008, 0.028, 0.005],
            [0.131, 0.035, 0.006],
          ],
          i === 0 ? "#86b996" : "#dfc799",
          4,
          tilt,
        );
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  cache.set(key, geometry);
  return geometry;
}
