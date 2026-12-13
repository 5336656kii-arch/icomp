import { redirect } from "next/navigation";
import { getAuthState } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const state = await getAuthState();

  if (!state.envConfigured || !state.userId) {
    redirect("/login");
  }

  if (!state.profile || !state.profile.is_active) {
    redirect("/login?error=inactive");
  }

  if (state.profile.role === "admin") {
    redirect("/admin");
  }

  redirect("/cashier");
}
