import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const order = db.prepare(`
    SELECT o.*, c.name, c.mobile, c.email, c.address,
      (SELECT COUNT(*) FROM photographs p WHERE p.order_id = o.id) AS photograph_count
    FROM orders o JOIN customers c ON c.id = o.customer_id
    WHERE o.id = ?
  `).get(id);
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  const history = db.prepare(
    "SELECT status, created_at FROM status_history WHERE order_id = ? ORDER BY created_at ASC"
  ).all(id);
  return NextResponse.json({ order, history });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await request.json();
  const allowedStatuses = [
    "Order Received", "Order Confirmed", "Payment Verified", "Processing",
    "Ready for Pickup", "Dispatched", "Out for Delivery", "Delivered", "Cancelled",
  ];
  if (body.status && !allowedStatuses.includes(body.status)) {
    return NextResponse.json({ error: "Invalid order status." }, { status: 400 });
  }
  if (body.status) {
    db.prepare("UPDATE orders SET order_status = ? WHERE id = ?").run(body.status, id);
    db.prepare("INSERT INTO status_history (order_id, status) VALUES (?, ?)").run(id, body.status);
  }
  if (body.paymentStatus) {
    db.prepare("UPDATE orders SET payment_status = ? WHERE id = ?").run(body.paymentStatus, id);
  }
  if (typeof body.internalNotes === "string") {
    db.prepare("UPDATE orders SET internal_notes = ? WHERE id = ?").run(body.internalNotes, id);
  }
  if (body.transactionRef !== undefined) {
    db.prepare("UPDATE orders SET transaction_ref = ? WHERE id = ?").run(body.transactionRef, id);
  }
  return NextResponse.json({ updated: true });
}
