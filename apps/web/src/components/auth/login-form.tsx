"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Truck } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { cn } from "cn";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user: authedUser, login, signup, loading: authLoading } = useAuth();
  const callbackUrl = searchParams.get("callbackUrl") || "/dashboard";

  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"buyer" | "seller" | "warehouse" | "courier">("buyer");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!authLoading && authedUser) {
      router.replace(callbackUrl);
    }
  }, [authedUser, authLoading, callbackUrl, router]);

  useEffect(() => {
    // Kosongkan password saat mount (prevent autofill stale password).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPassword("");
  }, []);

  function validateEmail(value: string): string | null {
    if (!value) return "Email wajib diisi";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return "Format email tidak valid";
    return null;
  }

  function validatePassword(value: string, isLogin: boolean): string | null {
    if (!value) return "Password wajib diisi";
    if (!isLogin && value.length < 6) return "Password minimal 6 karakter";
    return null;
  }

  function clearError(field?: string) {
    if (field) {
      setFieldErrors((prev) => ({ ...prev, [field]: "" }));
    } else {
      setError("");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const emailErr = validateEmail(email);
    const passwordErr = validatePassword(password, isLogin);
    const newFieldErrors: Record<string, string> = {};
    if (emailErr) newFieldErrors.email = emailErr;
    if (passwordErr) newFieldErrors.password = passwordErr;
    setFieldErrors(newFieldErrors);

    if (emailErr || passwordErr) return;

    setLoading(true);
    try {
      let result;
      if (isLogin) {
        result = await login(email, password);
      } else {
        result = await signup(email, password, role);
      }
      if (result.error) {
        setError(result.error);
      } else {
        setPassword("");
        router.replace(callbackUrl);
      }
    } catch {
      setError("Terjadi kesalahan server. Coba lagi atau hubungi admin.");
    } finally {
      setLoading(false);
    }
  }

  function toggleMode() {
    setIsLogin((prev) => !prev);
    setError("");
    setPassword("");
    setFieldErrors({});
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4 py-12">
      <Card className="w-full max-w-[400px] shadow-sm">
        <CardHeader className="text-center pb-2">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Truck className="h-6 w-6" />
          </div>
          <CardTitle className="text-[16px] font-semibold">Blockchain Logistics</CardTitle>
          <CardDescription className="text-sm">
            Sistem pelacakan paket transparan dengan escrow on-chain
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Tabs value={isLogin ? "login" : "register"} onValueChange={(v) => setIsLogin(v === "login")} className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="login">Masuk</TabsTrigger>
              <TabsTrigger value="register">Daftar</TabsTrigger>
            </TabsList>
          </Tabs>

          {error && (
            <Alert variant="destructive" className="text-sm">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-sm font-medium">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="nama@contoh.com"
                value={email}
                onChange={(e) => { setEmail(e.target.value); clearError("email"); }}
                required
                disabled={loading}
                className={cn("mt-1", fieldErrors.email && "border-destructive focus-visible:ring-destructive")}
                aria-invalid={!!fieldErrors.email}
                aria-describedby={fieldErrors.email ? "email-error" : undefined}
              />
              {fieldErrors.email && (
                <p id="email-error" className="text-xs text-destructive" role="alert">{fieldErrors.email}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-sm font-medium">Password</Label>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => { setPassword(e.target.value); clearError("password"); }}
                required
                disabled={loading}
                minLength={6}
                className={cn("mt-1", fieldErrors.password && "border-destructive focus-visible:ring-destructive")}
                aria-invalid={!!fieldErrors.password}
                aria-describedby={fieldErrors.password ? "password-error" : undefined}
              />
              {fieldErrors.password && (
                <p id="password-error" className="text-xs text-destructive" role="alert">{fieldErrors.password}</p>
              )}
            </div>

            {!isLogin && (
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">Role Demo</Label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as typeof role)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={loading}
                >
                  <option value="buyer">Pembeli — Buat order & konfirmasi penerimaan</option>
                  <option value="seller">Penjual — Terima order & siapkan barang</option>
                  <option value="warehouse">Gudang — Kemas & unggah bukti packing</option>
                  <option value="courier">Kurir — Kirim & antar barang</option>
                </select>
              </div>
            )}

            <Button type="submit" className="w-full" disabled={loading}>
                          {loading ? "Memproses..." : isLogin ? "Masuk" : "Daftar"}
                        </Button>
                      </form>
                    </CardContent>
                    <CardFooter className="flex flex-col gap-3 pt-4">
                      <p className="text-sm text-muted-foreground text-center">
                        {isLogin ? "Belum punya akun?" : "Sudah punya akun?"}{" "}
                        <Button variant="ghost" size="sm" className="p-0 h-auto" onClick={toggleMode}>
                          {isLogin ? "Daftar" : "Masuk"}
                        </Button>
                      </p>
                    </CardFooter>
                  </Card>
                </div>
              );
}