import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { applyOps, loadSnapshot } from "@/server/checkin";
import type { Op } from "@/lib/checkin";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Signed out" }, { status: 401 });
  const { id } = await params;
  const snap = await loadSnapshot(id);
  if (!snap) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (snap.movement.status === "DRAFT") return NextResponse.json({ error: "Not finalized yet" }, { status: 409 });
  return NextResponse.json(snap, { headers: { "Cache-Control": "no-store" } });
}

const OPS = new Set(["status", "driver", "move", "time", "finish"]);

export async function POST(req: Request, { params }: Ctx) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Signed out" }, { status: 401 });
  const { id } = await params;
  let body: { ops?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad JSON" }, { status: 400 });
  }
  const ops = Array.isArray(body.ops) ? (body.ops as Op[]) : [];
  if (ops.length > 2000 || ops.some((o) => !o || typeof o.opId !== "string" || !OPS.has(o.op) || Number.isNaN(Date.parse(o.at)))) {
    return NextResponse.json({ error: "Invalid ops" }, { status: 400 });
  }
  const results = await applyOps(user, id, ops);
  const snapshot = await loadSnapshot(id);
  return NextResponse.json({ results, snapshot }, { headers: { "Cache-Control": "no-store" } });
}
