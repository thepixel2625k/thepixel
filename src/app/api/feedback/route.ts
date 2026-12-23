import { NextResponse } from "next/server";
import { db, getSettings } from "@/lib/db";
import { sendGmailMessage } from "@/lib/gmail";

type GoogleProfile = {
  aud?: string;
  email?: string;
  email_verified?: string;
  iss?: string;
  name?: string;
  sub?: string;
};

export async function GET() {
  const feedback = db.prepare(`
    SELECT name, rating, feedback, created_at
    FROM feedback
    ORDER BY created_at DESC
    LIMIT 50
  `).all();

  return NextResponse.json({ feedback });
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as {
      credential?: string;
      feedback?: string;
      name?: string;
      rating?: number;
    };
    const feedback = String(body.feedback || "").trim();
    const rating = Number(body.rating);
    const submittedName = String(body.name || "").trim();
    const credential = String(body.credential || "").trim();
    const googleClientId =
      process.env.GOOGLE_CLIENT_ID ||
      process.env.GMAIL_OAUTH_CLIENT_ID ||
      "";

    if (!feedback || feedback.length > 1000) {
      return NextResponse.json(
        { error: "Please write a feedback between 1 and 1000 characters." },
        { status: 400 }
      );
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json(
        { error: "Please select a rating from 1 to 5." },
        { status: 400 }
      );
    }

    let name = submittedName;
    let email = "";
    let googleSub = "";

    if (credential) {
      try {
        const profile = await verifyGoogleCredential(credential, googleClientId);
        name = profile.name || "";
        email = profile.email || "";
        googleSub = profile.sub || "";
      } catch (error) {
        const message = error instanceof Error
          ? error.message
          : "Google sign-in could not be verified.";
        return NextResponse.json({ error: message }, { status: 401 });
      }
    } else if (googleClientId) {
      return NextResponse.json(
        { error: "Please sign in with Google before submitting feedback." },
        { status: 401 }
      );
    }

    if (!name || name.length > 100) {
      return NextResponse.json(
        { error: "Please enter your name." },
        { status: 400 }
      );
    }

    const result = db.prepare(`
      INSERT INTO feedback (name, email, google_sub, rating, feedback)
      VALUES (?, ?, ?, ?, ?)
    `).run(name, email || null, googleSub || null, rating, feedback);
    const createdAt = db.prepare(
      "SELECT created_at FROM feedback WHERE id = ?"
    ).get(result.lastInsertRowid) as { created_at: string };

    const notification = await notifyBusiness(name, email, rating, feedback);

    return NextResponse.json({
      feedback: {
        name,
        rating,
        feedback,
        created_at: createdAt.created_at,
      },
      notification,
    }, { status: 201 });
  } catch (error) {
    console.error("Feedback submission failed:", error);
    return NextResponse.json(
      { error: "Unable to submit feedback. Please try again." },
      { status: 500 }
    );
  }
}

async function verifyGoogleCredential(
  credential: string,
  googleClientId: string
) {
  if (!googleClientId) {
    throw new Error("Google sign-in is not configured.");
  }

  const response = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
  );
  if (!response.ok) {
    throw new Error("Google sign-in could not be verified.");
  }

  const profile = await response.json() as GoogleProfile;
  const validIssuer =
    profile.iss === "https://accounts.google.com" ||
    profile.iss === "accounts.google.com";

  if (
    profile.aud !== googleClientId ||
    !validIssuer ||
    profile.email_verified !== "true" ||
    !profile.name ||
    !profile.email ||
    !profile.sub
  ) {
    throw new Error("Google sign-in could not be verified.");
  }

  return profile;
}

async function notifyBusiness(
  name: string,
  email: string,
  rating: number,
  feedback: string
) {
  const settings = getSettings();
  const recipient = settings.businessEmail;
  const subject = `New Customer Feedback | The Pixel | ${rating}/5`;
  const text = [
    `Customer: ${name}`,
    `Google email: ${email || "Not provided"}`,
    `Rating: ${rating}/5`,
    "",
    feedback,
  ].join("\n");
  let status = "Pending";
  let error = "";

  try {
    if (process.env.GMAIL_REFRESH_TOKEN) {
      await sendGmailMessage(
        process.env.GMAIL_FROM_EMAIL || recipient,
        { to: recipient, subject, text }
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
          from: `The Pixel <${recipient}>`,
          to: [recipient],
          subject,
          text,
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

  db.prepare(`
    INSERT INTO email_notifications (order_id, recipient, subject, status, attempts, error)
    VALUES (NULL, ?, ?, ?, 1, ?)
  `).run(recipient, subject, status, error);

  return { status, error };
}
