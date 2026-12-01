"use client";

import dynamic from "next/dynamic";

// The board runs entirely in the browser (it talks to Supabase directly).
const App = dynamic(() => import("@/components/App"), { ssr: false });

export default function Page() {
  return <App />;
}
