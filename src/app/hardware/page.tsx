import { createClient } from "@/lib/supabase/server";
import { requireActiveProfile } from "@/lib/auth";
import {
  listWindowsPrinters,
  pickRecommendedXpPrinter,
} from "@/lib/windows-printers";
import type { Branch } from "@/types/database";
import { HardwareClient } from "./hardware-client";

export const dynamic = "force-dynamic";

export default async function HardwarePage() {
  const profile = await requireActiveProfile();

  let sampleBranch: Branch | null = profile.branch ?? null;
  if (!sampleBranch) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("branches")
      .select("*")
      .order("name", { ascending: true })
      .limit(1)
      .maybeSingle();
    sampleBranch = (data as Branch | null) ?? null;
  }

  const printers = await listWindowsPrinters();
  const recommended = pickRecommendedXpPrinter(printers);

  return (
    <HardwareClient
      profile={profile}
      sampleBranch={sampleBranch}
      initialPrinters={printers}
      initialRecommendedPrinter={
        recommended && !recommended.workOffline ? recommended.name : null
      }
    />
  );
}
