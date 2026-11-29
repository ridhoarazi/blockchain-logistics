import { NextRequest, NextResponse } from "next/server";
import { signup, createSession, setSessionCookie, validateCredentials } from "@/lib/auth-local";
import { checkRateLimit, recordFailedAttempt } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  try {
    const { email, password, role } = await req.json();
    const validRoles = ["buyer", "seller", "warehouse", "courier"];
    if (!role || !validRoles.includes(role)) {
      return NextResponse.json({ error: "Role tidak valid" }, { status: 400 });
    }

    const rateLimit = checkRateLimit(req, email);
    if (!rateLimit.allowed) {
      const response = NextResponse.json(
        { error: "Terlalu banyak percobaan signup. Coba lagi nanti." },
        { status: 429 }
      );
      response.headers.set("Retry-After", String(rateLimit.retryAfter ?? 900));
      return response;
    }

    const check = validateCredentials(email, password);
    if ("error" in check) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }
    const result = await signup(check.email, check.password, role);
    if ("error" in result) {
      recordFailedAttempt(req, email);
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    const token = await createSession(result.user);
    await setSessionCookie(token);
    return NextResponse.json({ user: result.user });
  } catch (e) {
    console.error("Signup error:", e);
    return NextResponse.json({ error: "Terjadi kesalahan server" }, { status: 500 });
  }
}