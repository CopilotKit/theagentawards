"use client";

import { useState } from "react";
import { Trophy } from "./art";

const MESSAGES: Record<string, string> = {
  denied: "That account cannot open the admin page. Use your copilotkit.ai Google account",
  failed: "Google sign-in did not finish. Try again",
  off: "Google sign-in is not set up",
};

export function AdminLogin({
  google,
  password: withPassword,
  error: reason,
}: {
  /** Show "Sign in with Google". */
  google: boolean;
  /** Show the password form. */
  password: boolean;
  /** Why the last Google sign-in did not work, if it did not. */
  error?: string;
}) {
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
        window.location.assign("/admin");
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
      <div className="w-full max-w-sm text-center">
        <Trophy className="mx-auto w-28 text-gold" />
        <h1 className="title mt-6 text-6xl">Admin</h1>

        {reason ? (
          <p role="alert" className="mt-6 text-sm text-alert">
            {MESSAGES[reason] ?? MESSAGES.failed}
          </p>
        ) : null}

        {google ? (
          // A plain link: the server sends the browser on to Google.
          <a
            href="/api/auth/google"
            className="cast chamfer title mt-8 grid w-full place-items-center"
          >
            Sign in with Google
          </a>
        ) : null}

        {google && withPassword ? (
          <p className="mt-8 text-sm text-dim">Or use the password</p>
        ) : null}

        {withPassword ? (
          <form onSubmit={submit} className={google ? "mt-3" : "mt-8"}>
            <label htmlFor="password" className="block text-left text-sm text-dim">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              autoFocus={!google}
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
              className={
                google
                  ? "mt-4 min-h-12 w-full border border-line text-white disabled:text-dim"
                  : "cast chamfer title mt-6 w-full"
              }
            >
              {pending ? "Signing in" : "Sign in"}
            </button>
          </form>
        ) : null}

        {!google && !withPassword ? (
          <p className="mt-8 text-dim">Sign-in is not set up on this server.</p>
        ) : null}
      </div>
    </main>
  );
}
