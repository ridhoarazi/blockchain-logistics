import { NextRequest, NextResponse } from "next/server";
import { login, createSession, setSessionCookie } from "@/lib/auth-local";
import { checkRateLimit, recordFailedAttempt, resetKey } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json();
    if (!email || !password) {
      return NextResponse.json({ error: "Email dan password wajib diisi" }, { status: 400 });
    }

    // Hanya cek — percobaan baru dicatat setelah diketahui gagal.
    const rateLimit = checkRateLimit(req, email);
    if (!rateLimit.allowed) {
      const response = NextResponse.json(
        { error: "Terlalu banyak percobaan login. Coba lagi nanti." },
        { status: 429 }
      );
      response.headers.set("Retry-After", String(rateLimit.retryAfter ?? 900));
      return response;
    }

    const result = await login(email, password);
    if ("error" in result) {
      recordFailedAttempt(req, email);
      return NextResponse.json({ error: result.error }, { status: 401 });
    }
    // Login sukses: reset bucket IP+email agar tidak terkunci oleh gagal sebelumnya.
    resetKey(req, email);
    const token = await createSession(result.user);
    await setSessionCookie(token);
    return NextResponse.json({ user: result.user });
  } catch (e) {
    console.error("Login error:", e);
    return NextResponse.json({ error: "Terjadi kesalahan server" }, { status: 500 });
  }
}