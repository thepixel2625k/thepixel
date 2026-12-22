import { NextResponse } from "next/server";
import { completeGmailAuthorization } from "@/lib/gmail-oauth";

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (url.searchParams.has("code") || url.searchParams.has("state")) {
    return completeGmailAuthorization(request);
  }

  const clientId = process.env.GMAIL_OAUTH_CLIENT_ID;
  const redirectUri = process.env.GMAIL_OAUTH_REDIRECT_URI;
  const state = process.env.GMAIL_OAUTH_STATE;

  if (!clientId || !redirectUri || !state) {
    return NextResponse.json(
      { error: "Gmail OAuth configuration is incomplete." },
      { status: 500 }
    );
  }

  const authorizationUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authorizationUrl.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "https://www.googleapis.com/auth/gmail.send",
    access_type: "offline",
    prompt: "consent",
    state,
  }).toString();

  return NextResponse.redirect(authorizationUrl);
}
