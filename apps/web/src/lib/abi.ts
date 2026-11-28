// ABI minimal untuk Logistics.sol (hanya yang dipakai frontend)
export const LogisticsABI = [
  "function buy(address seller, address warehouse, address courier) external payable returns (uint256)",
  "function accept(uint256 id) external",
  "function pack(uint256 id, bytes32 hash) external",
  "function ship(uint256 id, bytes32 hash) external",
  "function deliver(uint256 id, bytes32 hash) external",
  "function confirm(uint256 id) external",
  "function cancel(uint256 id) external",
  "function setRoles(address account, bool seller, bool warehouse, bool courier) external",
  "function rolesOf(address account) external view returns (bool,bool,bool)",
  "function orderCount() external view returns (uint256)",
  "function getOrder(uint256 id) external view returns (tuple(address buyer, address seller, address warehouse, address courier, uint256 amount, uint8 status, bytes32 evidenceHash))",
  "function orders(uint256) external view returns (tuple(address buyer, address seller, address warehouse, address courier, uint256 amount, uint8 status, bytes32 evidenceHash))",
  "function admin() external view returns (address)",
  "event OrderUpdated(uint256 indexed id, uint8 status, address indexed actor, bytes32 evidenceHash)",
] as const;

// Chain target (lokal Hardhat default)
export const TARGET_CHAIN_ID = Number(process.env.NEXT_PUBLIC_CHAIN_ID || 31337);

// Status enum (harus sama persis dengan kontrak Logistics.sol)
export const OrderStatus = {
  None: 0,
  Paid: 1,
  Accepted: 2,
  Packed: 3,
  InTransit: 4,
  Delivered: 5,
  Completed: 6,
  Cancelled: 7,
} as const;

export type OrderStatusValue = (typeof OrderStatus)[keyof typeof OrderStatus];

export interface OnChainOrder {
  buyer: string;
  seller: string;
  warehouse: string;
  courier: string;
  amount: bigint;
  status: number;
  evidenceHash: string;
}

export function getStatusLabel(status: number): string {
  const labels: Record<number, string> = {
    0: "None",
    1: "Paid",
    2: "Accepted",
    3: "Packed",
    4: "In Transit",
    5: "Delivered",
    6: "Completed",
    7: "Cancelled",
  };
  return labels[status] ?? "Unknown";
}

export function getStatusColor(status: number): string {
  const colors: Record<number, string> = {
    0: "bg-muted text-muted-foreground",
    1: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-200",
    2: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900 dark:text-indigo-200",
    3: "bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-200",
    4: "bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-200",
    5: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-200",
    6: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-200",
    7: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-200",
  };
  return colors[status] ?? "bg-muted text-muted-foreground";
}
