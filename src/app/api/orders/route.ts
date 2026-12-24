import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createSerialOrderId, db, getSettings, uploadDir } from "@/lib/db";
import { calculateOfferAmount, type OfferPrices } from "@/lib/pricing";
import { sendGmailMessage, type GmailAttachment } from "@/lib/gmail";

export async function POST(request: Request) {
  try {
    return await handlePost(request);
  } catch (error) {
    console.error("Order submission failed:", error);
    return NextResponse.json(
      { error: "Unable to place your order. Please try again." },
      { status: 500 }
    );
  }
}

async function handlePost(request: Request) {
  const form = await request.formData();
  const name = String(form.get("name") || "").trim();
  const mobile = String(form.get("mobile") || "").trim();
  const email = String(form.get("email") || "").trim();
  const address = String(form.get("address") || "").trim();
  const quantity = Number(form.get("quantity") || 0);
  const deliveryMethod = String(form.get("deliveryMethod") || "");
  const localConfirmed = form.get("localConfirmed") === "true";
  const instructions = String(form.get("instructions") || "");
  const transactionRef = String(form.get("transactionRef") || "").trim();

  if (!name || !/^[6-9]\d{9}$/.test(mobile.replace(/\D/g, "").slice(-10))) {
    return NextResponse.json({ error: "Please enter valid customer details." }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  }
  if (!address) {
    return NextResponse.json({ error: "Please enter your complete delivery address." }, { status: 400 });
  }
  if (!["pickup", "local", "agency"].includes(deliveryMethod)) {
    return NextResponse.json({ error: "Please select a delivery method." }, { status: 400 });
  }
  if (deliveryMethod === "local" && !localConfirmed) {
    return NextResponse.json({ error: "Please confirm local delivery availability." }, { status: 400 });
  }

  const settings = getSettings();
  const regularPrice = Number(settings.regularPrice);
  const maxQuantity = Number(settings.maxQuantity || 100);
  if (!regularPrice || quantity < 1 || quantity > maxQuantity) {
    return NextResponse.json({ error: "Price to be confirmed. Please contact The Pixel." }, { status: 422 });
  }

  const photographs = form.getAll("photographs").filter((item): item is File => item instanceof File);
  if (photographs.length === 0) {
    return NextResponse.json({ error: "Please upload at least one photograph." }, { status: 400 });
  }

  const idempotencyKey = String(form.get("idempotencyKey") || "");
  if (idempotencyKey) {
    const existing = db.prepare("SELECT id FROM orders WHERE id = ?").get(idempotencyKey);
    if (existing) return NextResponse.json({ orderId: idempotencyKey, duplicate: true });
  }

  const offerPrices: OfferPrices = {
    1: Number(settings.offerPrice1 || 70),
    2: Number(settings.offerPrice2 || 130),
    3: Number(settings.offerPrice3 || 180),
  };
  const productAmount = Math.round(calculateOfferAmount(quantity, offerPrices) * 100);
  const unitPrice = Math.round(productAmount / quantity);
  const localCharge = deliveryMethod === "local" ? Number(settings.localDeliveryCharge || 0) * 100 : 0;
  const finalAmount = productAmount + localCharge;
  let orderId = idempotencyKey;

  const photoBuffers = await Promise.all(
    photographs.map(async (file) => ({
      file,
      buffer: Buffer.from(await file.arrayBuffer()),
    }))
  );

  const create = db.transaction(() => {
    orderId ||= createSerialOrderId();
    const customer = db.prepare(
      "INSERT INTO customers (name, mobile, email, address) VALUES (?, ?, ?, ?)"
    ).run(name, mobile, email, address);
    db.prepare(`
      INSERT INTO orders (
        id, customer_id, quantity, unit_price, product_amount, discount_amount,
        delivery_amount, final_amount, delivery_method, delivery_confirmed,
        instructions, transaction_ref, order_status
      ) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      orderId, customer.lastInsertRowid, quantity, unitPrice, productAmount,
      localCharge, finalAmount, deliveryMethod, deliveryMethod === "local" && localConfirmed ? 1 : 0,
      instructions, transactionRef, "Upcoming"
    );
    db.prepare("INSERT INTO status_history (order_id, status) VALUES (?, ?)").run(orderId, "Upcoming");

    photoBuffers.forEach(({ file, buffer }, index) => {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Invalid file type.");
      if (file.size > 10 * 1024 * 1024) throw new Error("A photograph exceeds 10 MB.");
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const filename = `${orderId}-${index + 1}-${crypto.randomBytes(4).toString("hex")}.${ext}`;
      fs.writeFileSync(path.join(uploadDir, filename), buffer);
      db.prepare(
        "INSERT INTO photographs (order_id, filename, mime_type, size) VALUES (?, ?, ?, ?)"
      ).run(orderId, filename, file.type, file.size);
    });
  });

  try {
    create();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to save order.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
  const emailStatuses = await queueOrderEmails(
    orderId,
    name,
    email,
    mobile,
    address,
    quantity,
    photoBuffers.map(({ file, buffer }, index) => ({
      filename: file.name || `photograph-${index + 1}`,
      mimeType: file.type,
      buffer,
    })),
    deliveryMethod,
    instructions,
    transactionRef
  );
  return NextResponse.json(
    { orderId, duplicate: false, emailStatuses },
    { status: 201 }
  );
}

async function queueOrderEmails(
  orderId: string,
  customerName: string,
  customerEmail: string,
  customerMobile: string,
  customerAddress: string,
  quantity: number,
  attachments: GmailAttachment[],
  deliveryMethod: string,
  instructions: string,
  transactionRef: string
) {
  const settings = getSettings();
  const customerDetails = [
    `Customer name: ${customerName}`,
    `Email: ${customerEmail}`,
    `Phone: ${customerMobile}`,
    `Address: ${customerAddress}`,
    `Quantity: ${quantity}`,
    `Photographs: ${attachments.length}`,
    `Delivery: ${deliveryMethod}`,
    `Customization instructions: ${instructions || "Not provided"}`,
    `Payment reference: ${transactionRef || "Not submitted"}`,
  ].join("\n");
  const recipientSubjects: Array<[string, string, GmailAttachment[], string]> = [
    [
      customerEmail,
      "Order Confirmation | The Pixel",
      [],
      `Your order has been successfully placed.\n\nDetails provided:\n${customerDetails}`,
    ],
    [
      settings.businessEmail,
      "New Order | The Pixel",
      attachments,
      customerDetails,
    ],
  ];
  const emailStatuses: Array<{ recipient: string; status: string; error: string }> = [];

  for (const [recipient, subject, emailAttachments, emailText] of recipientSubjects) {
    let status = "Pending";
    let error = "";
    try {
      if (process.env.GMAIL_REFRESH_TOKEN) {
        await sendGmailMessage(
          process.env.GMAIL_FROM_EMAIL || settings.businessEmail,
          {
            to: recipient,
            subject,
            text: emailText,
            attachments: emailAttachments,
          }
        );
        status = "Sent";
      } else if (process.env.RESEND_API_KEY) {
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: `The Pixel <${settings.businessEmail}>`,
            to: [recipient],
            subject,
            text: emailText,
          }),
        });
        if (!response.ok) throw new Error(await response.text());
        status = "Sent";
      } else {
        error = "Gmail provider not configured";
      }
    } catch (caught) {
      error = caught instanceof Error ? caught.message : "Email delivery failed";
    }
    db.prepare(
      "INSERT INTO email_notifications (order_id, recipient, subject, status, attempts, error) VALUES (?, ?, ?, ?, 1, ?)"
    ).run(orderId, recipient, subject, status, error);
    emailStatuses.push({ recipient, status, error });
  }
  return emailStatuses;
}

export async function GET() {
  const rows = db.prepare(`
    SELECT o.*, c.name, c.mobile, c.email, c.address,
      (SELECT COUNT(*) FROM photographs p WHERE p.order_id = o.id) AS photograph_count
    FROM orders o JOIN customers c ON c.id = o.customer_id
    ORDER BY o.created_at DESC
  `).all();
  return NextResponse.json(rows);
}
