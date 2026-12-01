"use client";

import dynamic from "next/dynamic";

// three.js stays out of the server render and out of the first paint.
const Scene = dynamic(() => import("./Scene"), { ssr: false });

export function SceneLoader() {
  return <Scene />;
}
