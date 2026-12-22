import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  compress: true,
  poweredByHeader: false,
  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "three",
      "@react-three/drei",
      "viem",
      "wagmi",
      "@tanstack/react-query",
    ],
  },
  // Pin the Turbopack workspace root to this folder. Without it Next 16
  // walks up the tree looking for lockfiles and picks the wrong one when
  // a stray package-lock.json sits at /Users/ogazboiz/code/hackathon/.
  // `import.meta.dirname` resolves to the directory containing this file,
  // which is exactly the frontend root we want.
  turbopack: {
    root: import.meta.dirname,
  },
  // Let Vatar (Lagos Life) embed GameArena in its "worlds" iframe. Vatar requires
  // a frame-ancestors CSP that names its domains and NO X-Frame-Options DENY/
  // SAMEORIGIN; 'self' keeps any same-origin framing working. Applied site-wide
  // because the registered game URL is the platform root.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'self' https://lagoslife.app https://www.lagoslife.app",
          },
        ],
      },
      // Safe caching strictly for static asset subfolders (never matching dynamic HTML
      // routes like /world/leaderboard or /bowling/leaderboard, and without `immutable`
      // on unhashed asset URLs so updates roll out cleanly).
      {
        source: "/(world/models|world/audio|world/textures|bowling/audio|music|games/covers)/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
