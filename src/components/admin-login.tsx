"use client";

import { useState } from "react";
import { Trophy } from "./art";

export function AdminLogin() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (response.ok) {
        window.location.reload();
        return;
      }
      const body = await response.json().catch(() => ({}));
      setError(body.error ?? "Could not sign in");
    } catch {
      setError("Could not reach the server");
    }
    setPending(false);
  };

  return (
    <main className="grid min-h-screen place-items-center px-5">
      <form onSubmit={submit} className="w-full max-w-sm text-center">
        <Trophy className="mx-auto w-28 text-gold" />
        <h1 className="title mt-6 text-6xl">Admin</h1>
        <label htmlFor="password" className="mt-8 block text-left text-sm text-dim">
          Password
        </label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          autoFocus
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          aria-describedby={error ? "password-error" : undefined}
          aria-invalid={Boolean(error)}
          className="mt-2 h-14 w-full border border-line bg-coal px-4 text-lg text-white outline-none focus:border-gold"
        />
        {error ? (
          <p id="password-error" role="alert" className="mt-2 text-left text-sm text-alert">
            {error}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={pending || !password}
          className="cast chamfer title mt-6 w-full"
        >
          {pending ? "Signing in" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
