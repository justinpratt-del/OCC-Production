"use client";

import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { DemoStore } from "@/lib/store/demo";
import { SupabaseStore } from "@/lib/store/supabase";
import type { Store } from "@/lib/store/types";
import { isLive, supabase } from "@/lib/supabase";
import type { Snapshot } from "@/lib/types";
import { Board } from "./Board";
import { BoardProvider, useBoard } from "./BoardProvider";
import { ItemPanel } from "./ItemPanel";
import { TopBar } from "./TopBar";

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(isLive ? undefined : null);
  const [store, setStore] = useState<Store | null>(null);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLive) return;
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const email = session?.user.email ?? null;
  useEffect(() => {
    setSnap(null);
    setError(null);
    let s: Store | null = null;
    if (!isLive) s = new DemoStore();
    else if (email) s = new SupabaseStore(supabase(), email);
    setStore(s);
    s?.load().then(setSnap).catch((e) => setError(e.message));
  }, [email]);

  if (isLive && session === undefined) return <Splash text="Loading…" />;
  if (isLive && !session) return <Login />;
  if (error) return <Splash text={`Couldn't load the board: ${error}`} />;
  if (!store || !snap) return <Splash text="Loading the board…" />;
  if (isLive && !store.me()) {
    return (
      <Splash text={`${email} isn't on the OCC team list. Ask Justin to add your email in Supabase → members.`}>
        <button onClick={() => supabase().auth.signOut()} className="btn-ghost mt-4 border border-line">Sign out</button>
      </Splash>
    );
  }
  return (
    <BoardProvider store={store} initial={snap}>
      <Shell onSignOut={isLive ? () => supabase().auth.signOut() : undefined} />
    </BoardProvider>
  );
}

function Shell({ onSignOut }: { onSignOut?: () => void }) {
  const { openItemId, error } = useBoard();
  const [search, setSearch] = useState("");
  const [person, setPerson] = useState<string | null>(null);
  return (
    <div className="flex h-full flex-col">
      <TopBar search={search} setSearch={setSearch} person={person} setPerson={setPerson} onSignOut={onSignOut} />
      <main className="scroll-thin flex-1 overflow-auto px-6 pt-6 sm:px-8">
        <Board filters={{ search, person }} />
      </main>
      {openItemId && <ItemPanel />}
      {error && (
        <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-[#323338] px-4 py-2.5 text-[14px] text-white shadow-pop">
          Couldn&apos;t save that change: {error}
        </div>
      )}
    </div>
  );
}

function Splash({ text, children }: { text: string; children?: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center bg-canvas p-6 text-center">
      <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-[#292f4c] text-[14px] font-bold text-white">OCC</span>
      <p className="max-w-md text-[15px] text-ink-soft">{text}</p>
      {children}
    </div>
  );
}

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
    if (error) setErr(error.message === "Invalid login credentials" ? "That email and password don't match." : error.message);
    setBusy(false);
  }
  return (
    <div className="flex h-full items-center justify-center bg-canvas p-6">
      <form onSubmit={submit} className="w-full max-w-sm rounded-xl border border-line bg-white p-8 shadow-sm">
        <span className="mb-5 flex h-11 w-11 items-center justify-center rounded-lg bg-[#292f4c] text-[13px] font-bold text-white">OCC</span>
        <h1 className="text-[22px] font-semibold">Sign in to OCC Production</h1>
        <p className="mb-6 mt-1 text-[14px] text-ink-soft">Use the email and password Justin set up for you.</p>
        <label className="mb-1 block text-[13px] font-medium">Email</label>
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className="mb-4 h-10 w-full rounded border border-line px-3 text-[14px] outline-none focus:border-primary" />
        <label className="mb-1 block text-[13px] font-medium">Password</label>
        <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" className="mb-4 h-10 w-full rounded border border-line px-3 text-[14px] outline-none focus:border-primary" />
        {err && <p className="mb-3 text-[13px] text-[#d83a52]">{err}</p>}
        <button disabled={busy} className="btn-primary h-10 w-full justify-center font-medium disabled:opacity-50">{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </div>
  );
}
