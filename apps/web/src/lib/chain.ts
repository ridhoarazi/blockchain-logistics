import { Contract, JsonRpcProvider } from "ethers";
import { LogisticsABI, TARGET_CHAIN_ID, type OnChainOrder } from "./abi";

export const CONTRACT_ADDRESS =
  process.env.NEXT_PUBLIC_CONTRACT_ADDRESS ?? "";
export const RPC_URL =
  process.env.NEXT_PUBLIC_RPC_URL ?? "http://127.0.0.1:8545";

export const isContractConfigured = Boolean(CONTRACT_ADDRESS);

let readProvider: JsonRpcProvider | null = null;

/** Provider read-only untuk server & client (tanpa wallet). */
export function getReadProvider(): JsonRpcProvider {
  if (!readProvider) {
    readProvider = new JsonRpcProvider(RPC_URL, TARGET_CHAIN_ID, {
      staticNetwork: true,
      batchMaxCount: 1,
    });
  }
  return readProvider;
}

export function getReadContract(): Contract | null {
  if (!isContractConfigured) return null;
  return new Contract(CONTRACT_ADDRESS, LogisticsABI, getReadProvider());
}

export function requireReadContract(): Contract {
  const c = getReadContract();
  if (!c) {
    throw new Error(
      "NEXT_PUBLIC_CONTRACT_ADDRESS belum diisi. Jalankan `npm run deploy:local` lalu isi alamat kontrak di apps/web/.env.local."
    );
  }
  return c;
}

export interface OnChainOrderWithId extends OnChainOrder {
  id: number;
}

export function normalizeOrder(raw: unknown): OnChainOrder {
  const o = raw as {
    buyer: string;
    seller: string;
    warehouse: string;
    courier: string;
    amount: bigint;
    status: bigint | number;
    evidenceHash: string;
  };
  return {
    buyer: o.buyer,
    seller: o.seller,
    warehouse: o.warehouse,
    courier: o.courier,
    amount: o.amount,
    status: Number(o.status),
    evidenceHash: o.evidenceHash,
  };
}

export async function fetchOrderCount(): Promise<number> {
  const contract = requireReadContract();
  const count: bigint = await contract.orderCount();
  return Number(count);
}

export async function fetchOrder(id: number): Promise<OnChainOrder | null> {
  const contract = requireReadContract();
  if (!Number.isInteger(id) || id <= 0) return null;
  const count = await fetchOrderCount();
  if (id > count) return null;
  const raw = await contract.getOrder(id);
  return normalizeOrder(raw);
}

export async function fetchAllOrders(): Promise<OnChainOrderWithId[]> {
  const contract = requireReadContract();
  const count: bigint = await contract.orderCount();
  const ids = Array.from({ length: Number(count) }, (_, i) => i + 1);
  const rows = await Promise.all(
    ids.map(async (id) => {
      const raw = await contract.getOrder(id);
      return { id, ...normalizeOrder(raw) };
    })
  );
  return rows.sort((a, b) => b.id - a.id);
}

export interface RoleFlags {
  isSeller: boolean;
  isWarehouse: boolean;
  isCourier: boolean;
}

export async function fetchRoles(address: string): Promise<RoleFlags> {
  const contract = requireReadContract();
  const [isSeller, isWarehouse, isCourier] = await contract.rolesOf(address);
  return { isSeller, isWarehouse, isCourier };
}

export async function fetchAdmin(): Promise<string> {
  const contract = requireReadContract();
  const admin: string = await contract.admin();
  return admin;
}

export interface OrderEvent {
  status: number;
  actor: string;
  evidenceHash: string;
  blockNumber: number;
  txHash: string;
}

/** Riwayat event OrderUpdated. Tanpa filter id = semua event (dipakai admin). */
export async function fetchOrderEvents(id?: number): Promise<OrderEvent[]> {
  const contract = requireReadContract();
  const filter = id ? contract.filters.OrderUpdated(id) : contract.filters.OrderUpdated();
  const logs = await contract.queryFilter(filter, 0, "latest");
  return logs
    .map((log) => {
      const parsed = "args" in log ? log.args : undefined;
      if (!parsed) return null;
      return {
        status: Number(parsed.status),
        actor: String(parsed.actor),
        evidenceHash: String(parsed.evidenceHash),
        blockNumber: log.blockNumber,
        txHash: log.transactionHash,
      } satisfies OrderEvent;
    })
    .filter((e): e is OrderEvent => e !== null)
    .sort((a, b) => a.blockNumber - b.blockNumber);
}

export function shortAddress(address?: string | null): string {
  if (!address) return "—";
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function sameAddress(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  return a.toLowerCase() === b.toLowerCase();
}
