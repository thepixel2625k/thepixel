import { NextResponse } from "next/server";
import { getSettings, setSettings } from "@/lib/db";

export async function GET() {
  return NextResponse.json(getSettings());
}

export async function PUT(request: Request) {
  const body = await request.json();
  const allowed = [
    "businessName",
    "businessEmail",
    "businessPhone",
    "upiId",
    "regularPrice",
    "offerPrice1",
    "offerPrice2",
    "offerPrice3",
    "maxQuantity",
    "pickupAddress",
    "pickupInstructions",
    "localDeliveryCharge",
  ];
  const values = Object.fromEntries(
    Object.entries(body).filter(([key]) => allowed.includes(key))
  ) as Record<string, string>;
  setSettings(values);
  return NextResponse.json(getSettings());
}
