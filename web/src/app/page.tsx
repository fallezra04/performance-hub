import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { PerformanceHub } from "@/components/performance-hub";
import { guestViewer } from "@/lib/auth";
import { isSupabaseAuthConfigured } from "@/lib/supabase/config";
import { getViewer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function Page() {
  let viewer = guestViewer;

  if (isSupabaseAuthConfigured()) {
    viewer = await getViewer();
    if (!viewer.userId) {
      const guest = (await cookies()).get("ph_guest")?.value === "1";
      if (!guest) redirect("/login?next=%2F");
    }
  }

  return <PerformanceHub viewer={viewer} />;
}
