"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Truck, Mail, Lock, User } from "lucide-react";
import { useAuth } from "@/lib/auth-context";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user: authedUser, login, signup, loading: authLoading } = useAuth();
  const callbackUrl = searchParams.get("callbackUrl") || "/dashboard";

  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"admin" | "buyer" | "seller" | "warehouse" | "courier">("buyer");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Sudah login → redirect ke dashboard (atau callbackUrl)
  useEffect(() => {
    if (!authLoading && authedUser) {
      router.replace(callbackUrl);
    }
  }, [authedUser, authLoading, callbackUrl, router]);

  // Kosongkan password saat mount / kembali ke halaman (prevent autofill stale password)
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setPassword("");
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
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
      setError("Terjadi kesalahan server");
    } finally {
      setLoading(false);
    }
  }

  // Toggle login/register → reset error & password
  function toggleMode() {
    setIsLogin((prev) => !prev);
    setError("");
    setPassword("");
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/30 px-4 py-12">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Truck className="h-6 w-6" />
          </div>
          <CardTitle>{isLogin ? "Masuk" : "Daftar"}</CardTitle>
          <CardDescription>
            {isLogin
              ? "Masuk ke akun Blockchain Logistics"
              : "Buat akun untuk memulai"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {error && (
            <Alert variant="destructive" className="mb-4">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="nama@contoh.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={loading}
                className="mt-1"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={loading}
                className="mt-1"
                minLength={6}
              />
            </div>
            {!isLogin && (
              <div className="space-y-2">
                <Label>Role Demo</Label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as typeof role)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={loading}
                >
                  <option value="buyer">Buyer — Buat order & konfirmasi</option>
                  <option value="seller">Seller — Terima order & siapkan barang</option>
                  <option value="warehouse">Warehouse — Kemas & unggah bukti packing</option>
                  <option value="courier">Courier — Kirim & antar barang</option>
                  <option value="admin">Admin — Atur role wallet</option>
                </select>
              </div>
            )}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Memproses..." : isLogin ? "Masuk" : "Daftar"}
            </Button>
          </form>
        </CardContent>
        <CardFooter className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground text-center">
            {isLogin ? "Belum punya akun?" : "Sudah punya akun?"}{" "}
            <Button
              variant="ghost"
              size="sm"
              className="p-0 h-auto"
              onClick={toggleMode}
            >
              {isLogin ? "Daftar" : "Masuk"}
            </Button>
          </p>
          <Link href="/demo" className="text-sm text-center text-primary hover:underline">
            Pengaturan Demo (tanpa login)
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}