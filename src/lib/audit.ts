import "server-only";
import { db } from "./db";
import type { CurrentUser } from "./auth";
import type { Prisma } from "@/generated/prisma/client";

export async function audit(
  user: CurrentUser | null,
  action: string,
  entity: string,
  entityId?: string | null,
  details?: Prisma.InputJsonValue,
  tx: Pick<typeof db, "auditLog"> = db,
) {
  await tx.auditLog.create({
    data: {
      userId: user?.id ?? null,
      userEmail: user?.email ?? null,
      action,
      entity,
      entityId: entityId ?? null,
      details,
    },
  });
}
