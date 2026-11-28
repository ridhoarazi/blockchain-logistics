// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @dev Mock KHUSUS TEST, tidak dipakai di aplikasi.
/// Tujuan: memverifikasi jalur gagal `confirm()` → require(ok, "payment failed")
/// ketika seller menolak pembayaran ETH (mis. kontrak seller tanpa `receive`).
contract RejectingReceiver {
    receive() external payable {
        revert("no eth accepted");
    }
}
