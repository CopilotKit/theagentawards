import { Trophy } from "./art";

const MESSAGES: Record<string, string> = {
  denied: "That account cannot open the admin page. Use your copilotkit.ai Google account",
  failed: "Google sign-in did not finish. Try again",
  off: "Google sign-in is not set up on this server",
};

export function AdminLogin({
  ready,
  error,
}: {
  /** False when the server has no Google credentials. */
  ready: boolean;
  /** Why the last sign-in did not work, if it did not. */
  error?: string;
}) {
  const reason = error ?? (ready ? undefined : "off");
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
        {ready ? (
          // A plain link: the server sends the browser on to Google.
          <a
            href="/api/auth/google"
            className="cast chamfer title mt-8 grid w-full place-items-center"
          >
            Sign in with Google
          </a>
        ) : null}
      </div>
    </main>
  );
}
