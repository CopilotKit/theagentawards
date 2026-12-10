import type { Metadata } from "next";
import { AdminLogin } from "@/components/admin-login";
import { Stage } from "@/components/stage";
import { googleSignIn, isAdmin, passwordSignIn } from "@/lib/admin";

export const metadata: Metadata = {
  title: "Admin | The Agent Awards",
  robots: { index: false },
};

/** The presenter's console: the big screen and the analyst agent, behind a sign-in. */
export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (await isAdmin()) return <Stage />;
  return (
    <AdminLogin
      google={Boolean(googleSignIn())}
      password={passwordSignIn()}
      error={(await searchParams).error}
    />
  );
}
