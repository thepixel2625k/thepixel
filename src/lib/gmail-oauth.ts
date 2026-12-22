import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

function updateEnvValue(content: string, key: string, value: string) {
  const line = `${key}=${value}`;
  const pattern = new RegExp(`^${key}=.*$`, "m");
  return pattern.test(content)
    ? content.replace(pattern, line)
    : `${content.trimEnd()}\n${line}\n`;
}

export async function completeGmailAuthorization(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  if (state !== process.env.GMAIL_OAUTH_STATE) {
    return NextResponse.json({ error: "Invalid OAuth state." }, { status: 400 });
  }
  if (!code) {
    return NextResponse.json({ error: "Authorization code is missing." }, { status: 400 });
  }

  const clientId = process.env.GMAIL_OAUTH_CLIENT_ID;
  const clientSecret = process.env.GMAIL_OAUTH_CLIENT_SECRET;
  const redirectUri = process.env.GMAIL_OAUTH_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri) {
    return NextResponse.json(
      { error: "Gmail OAuth configuration is incomplete." },
      { status: 500 }
    );
  }

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const data = await response.json() as { refresh_token?: string; error?: string };

  if (!response.ok || !data.refresh_token) {
    return NextResponse.json(
      { error: data.error || "No refresh token was returned by Google." },
      { status: 400 }
    );
  }

  const envPath = path.join(process.cwd(), ".env.local");
  const existing = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
  fs.writeFileSync(
    envPath,
    updateEnvValue(existing, "GMAIL_REFRESH_TOKEN", data.refresh_token)
  );
  process.env.GMAIL_REFRESH_TOKEN = data.refresh_token;

  return new NextResponse(
    "<!doctype html><title>Gmail connected</title><p>Gmail authorization completed successfully. You can close this page.</p>",
    { headers: { "Content-Type": "text/html; charset=utf-8" } }
  );
}
