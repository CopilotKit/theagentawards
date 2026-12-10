import type { Metadata } from "next";
import { AdminLogin } from "@/components/admin-login";
import { Stage } from "@/components/stage";
import { isAdmin } from "@/lib/admin";

export const metadata: Metadata = {
  title: "Admin | The Agent Awards",
  robots: { index: false },
};

/** The presenter's console: the big screen and the analyst agent, behind a password. */
export default async function AdminPage() {
  return (await isAdmin()) ? <Stage /> : <AdminLogin />;
}
