import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { AppShell } from "@/components/AppShell";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  const drafts = await db.movement.count({ where: { status: "DRAFT" } });
  return (
    <AppShell user={{ name: user.name, email: user.email }} drafts={drafts}>
      {children}
    </AppShell>
  );
}
