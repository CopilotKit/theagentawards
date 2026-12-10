import { redirect } from "next/navigation";

// The stage moved behind the admin password.
export default function StagePage() {
  redirect("/admin");
}
