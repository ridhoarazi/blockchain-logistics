"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";

export default function DashboardPage() {
  const router = useRouter();
  const { user } = useAuth();

  useEffect(() => {
    if (user) {
      router.replace("/dashboard/orders");
    } else {
      router.replace("/login?callbackUrl=/dashboard/orders");
    }
  }, [user, router]);

  return null;
}
