import { getSession } from "@/lib/auth-local";
import { getPool } from "@/lib/db";
import { getReadContract } from "@/lib/chain";
import { NextResponse } from "next/server";

const ALLOWED_ROLES = ["seller", "warehouse", "courier"] as const;
type AllowedRole = (typeof ALLOWED_ROLES)[number];

export async function GET(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const roleParam = searchParams.get("role");

    if (!roleParam || !ALLOWED_ROLES.includes(roleParam as AllowedRole)) {
      return NextResponse.json({ error: "Invalid role" }, { status: 400 });
    }

    const role = roleParam as AllowedRole;

    const pool = getPool();

    // Get users with matching role and wallet_address not null
    const [rows] = await pool.query(
      `SELECT email, wallet_address
       FROM users
       WHERE role = ? AND wallet_address IS NOT NULL
       ORDER BY email ASC
       LIMIT 100`,
      [role]
    ) as [Array<{ email: string; wallet_address: string }>, unknown];

    // Optional: filter by on-chain role
    let filtered = rows;
    try {
      const contract = getReadContract();
      if (contract) {
        // rolesOf returns (bool seller, bool warehouse, bool courier)
        const onChainFiltered = await Promise.all(
          rows.map(async (row) => {
            try {
              const [isSeller, isWarehouse, isCourier] = await contract.rolesOf(row.wallet_address);
              const hasRole =
                (role === "seller" && isSeller) ||
                (role === "warehouse" && isWarehouse) ||
                (role === "courier" && isCourier);
              return hasRole ? row : null;
            } catch {
              // If individual call fails, include the user (fail-open for on-chain check)
              return row;
            }
          })
        );
        filtered = onChainFiltered.filter((r): r is { email: string; wallet_address: string } => r !== null);
      }
    } catch (e) {
      console.warn("[users/directory] on-chain role filter failed:", e instanceof Error ? e.message : String(e));
    }

    return NextResponse.json(filtered);
  } catch (e) {
    console.error("[users/directory] error:", e instanceof Error ? e.message : String(e));
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}