export type GmailAttachment = {
  filename: string;
  mimeType: string;
  buffer: Buffer;
};

type GmailMessage = {
  to: string;
  subject: string;
  text: string;
  attachments?: GmailAttachment[];
};

async function getAccessToken() {
  const clientId = process.env.GMAIL_OAUTH_CLIENT_ID;
  const clientSecret = process.env.GMAIL_OAUTH_CLIENT_SECRET;
  const refreshToken = process.env.GMAIL_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error("Gmail OAuth credentials are not configured.");
  }

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const data = await response.json() as { access_token?: string; error?: string };

  if (!response.ok || !data.access_token) {
    throw new Error(data.error || "Unable to refresh the Gmail access token.");
  }
  return data.access_token;
}

function createRawMessage(from: string, message: GmailMessage) {
  const boundary = `thepixel-${crypto.randomUUID()}`;
  const lines = [
    `From: The Pixel <${from}>`,
    `To: ${message.to}`,
    `Subject: ${message.subject}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    Buffer.from(message.text).toString("base64"),
  ];

  for (const attachment of message.attachments || []) {
    lines.push(
      "",
      `--${boundary}`,
      `Content-Type: ${attachment.mimeType}; name="${attachment.filename}"`,
      `Content-Disposition: attachment; filename="${attachment.filename}"`,
      "Content-Transfer-Encoding: base64",
      "",
      attachment.buffer.toString("base64")
    );
  }

  lines.push("", `--${boundary}--`);
  return Buffer.from(lines.join("\r\n")).toString("base64url");
}

export async function sendGmailMessage(from: string, message: GmailMessage) {
  const accessToken = await getAccessToken();
  const response = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ raw: createRawMessage(from, message) }),
    }
  );
  const data = await response.json() as { error?: { message?: string } };

  if (!response.ok) {
    throw new Error(data.error?.message || "Unable to send Gmail message.");
  }
}
import crypto from "node:crypto";

