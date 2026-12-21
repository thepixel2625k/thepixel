import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function POST(request: Request) {
  const { orderId, mobile } = await request.json();
  const order = db.prepare(`
    SELECT o.*, c.name, c.mobile, c.email, c.address,
      (SELECT COUNT(*) FROM photographs p WHERE p.order_id = o.id) AS photograph_count
    FROM orders o JOIN customers c ON c.id = o.customer_id
    WHERE o.id = ? AND c.mobile = ?
  `).get(String(orderId || "").trim(), String(mobile || "").trim()) as Record<string, unknown> | undefined;

  if (!order) {
    return NextResponse.json({ error: "No matching order found." }, { status: 404 });
  }
  const history = db.prepare(
    "SELECT status, created_at FROM status_history WHERE order_id = ? ORDER BY created_at ASC"
  ).all(String(orderId));
  return NextResponse.json({ order, history });
}
