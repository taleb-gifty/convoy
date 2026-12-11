"use client";

import { openDB, type IDBPDatabase } from "idb";
import type { Op, Snapshot } from "./checkin";

type QueuedOp = Op & { movementId: string; seq: number };

let dbp: Promise<IDBPDatabase> | null = null;
function idb() {
  dbp ??= openDB("convoy-checkin", 1, {
    upgrade(d) {
      d.createObjectStore("snapshots");
      const q = d.createObjectStore("queue", { keyPath: "opId" });
      q.createIndex("movement", "movementId");
    },
  });
  return dbp;
}

export async function saveSnapshot(s: Snapshot) {
  await (await idb()).put("snapshots", s, s.movement.id);
}

export async function loadSnapshot(movementId: string): Promise<Snapshot | undefined> {
  return (await idb()).get("snapshots", movementId);
}

export async function enqueue(movementId: string, op: Op) {
  await (await idb()).put("queue", { ...op, movementId, seq: Date.now() + Math.random() } satisfies QueuedOp);
}

export async function pending(movementId: string): Promise<Op[]> {
  const rows = (await (await idb()).getAllFromIndex("queue", "movement", movementId)) as QueuedOp[];
  return rows
    .sort((a, b) => a.seq - b.seq)
    .map((row) => {
      const op: Partial<QueuedOp> = { ...row };
      delete op.movementId;
      delete op.seq;
      return op as Op;
    });
}

export async function dequeue(opIds: string[]) {
  const tx = (await idb()).transaction("queue", "readwrite");
  await Promise.all(opIds.map((id) => tx.store.delete(id)));
  await tx.done;
}

export async function pendingCountAll(): Promise<number> {
  return (await idb()).count("queue");
}
