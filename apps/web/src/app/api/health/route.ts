import { NextResponse } from "next/server";
import { JsonRpcProvider } from "ethers";
import { getPool, errorMessage } from "@/lib/db";
import { RPC_URL } from "@/lib/chain";

export const dynamic = "force-dynamic";

export async function GET() {
  const database: { ok: boolean; error: string | null; rows?: unknown } = {
    ok: false,
    error: null,
  };
  const rpc: { ok: boolean; error: string | null; block?: number } = {
    ok: false,
    error: null,
  };

  try {
    const pool = getPool();
    const [rows] = await pool.query("select 1 as ok");
    database.ok = true;
    database.rows = rows;
  } catch (error) {
    database.error = errorMessage(error);
  }

  try {
    const provider = new JsonRpcProvider(RPC_URL);
    const block = await provider.getBlockNumber();
    rpc.ok = true;
    rpc.block = block;
  } catch (error) {
    rpc.error = errorMessage(error);
  }

  return NextResponse.json({ database, rpc });
}
