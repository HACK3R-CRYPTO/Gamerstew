import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "2027 Kickoff · Game Arena",
  description:
    "Nine days of Word Ladder, Rhythm Rush and Street Strike. Climb the gameplay and invite boards independently.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
