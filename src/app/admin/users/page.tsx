import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import type { Branch, Profile } from "@/types/database";
import { UsersClient } from "./users-client";

export default async function AdminUsersPage() {
  const currentAdmin = await requireAdmin();
  const supabase = await createClient();

  const [{ data: usersData }, { data: branchesData }] = await Promise.all([
    supabase
      .from("profiles")
      .select("*, branch:branches(*)")
      .order("created_at", { ascending: false }),
    supabase.from("branches").select("*").order("name", { ascending: true }),
  ]);

  return (
    <UsersClient
      initialUsers={(usersData as Profile[] | null) ?? []}
      initialBranches={(branchesData as Branch[] | null) ?? []}
      currentUserId={currentAdmin.id}
    />
  );
}
