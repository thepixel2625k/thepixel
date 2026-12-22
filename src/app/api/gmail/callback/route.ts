import { completeGmailAuthorization } from "@/lib/gmail-oauth";

export async function GET(request: Request) {
  return completeGmailAuthorization(request);
}
