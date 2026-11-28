// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Logistics — Blockchain Logistics Tracking System
/// @notice Turunan dari prototype dosen `Commerce.sol` (folder reference).
///         Logika inti (status, role, escrow, validasi transisi) TIDAK diubah.
///         Tambahan hanya view helper untuk kebutuhan dashboard; tidak mengubah state logic.
contract Logistics {
    // Sama persis dengan prototype: index status tidak boleh diubah.
    enum Status { None, Paid, Accepted, Packed, InTransit, Delivered, Completed, Cancelled }

    struct Order {
        address buyer;      // Receiver di aplikasi
        address seller;
        address warehouse;
        address courier;
        uint256 amount;
        Status status;
        bytes32 evidenceHash;
    }

    address public admin;
    uint256 public nextId = 1;

    mapping(uint256 => Order) public orders;
    mapping(address => bool) public sellers;
    mapping(address => bool) public warehouses;
    mapping(address => bool) public couriers;

    bool private locked;

    event OrderUpdated(uint256 indexed id, Status status, address indexed actor, bytes32 evidenceHash);

    constructor() {
        admin = msg.sender;
    }

    modifier onlyAdmin() {
        require(msg.sender == admin, "admin only");
        _;
    }

    modifier nonReentrant() {
        require(!locked, "reentrancy");
        locked = true;
        _;
        locked = false;
    }

    function setRoles(address account, bool seller, bool warehouse, bool courier) external onlyAdmin {
        require(account != address(0), "zero address");
        sellers[account] = seller;
        warehouses[account] = warehouse;
        couriers[account] = courier;
    }

    /// @notice Buyer/Receiver membuat order dan membayar escrow.
    function buy(address seller, address warehouse, address courier) external payable returns (uint256 id) {
        require(msg.value > 0 && sellers[seller] && warehouses[warehouse] && couriers[courier], "invalid order");
        require(msg.sender != seller, "self purchase");
        id = nextId++;
        orders[id] = Order(msg.sender, seller, warehouse, courier, msg.value, Status.Paid, bytes32(0));
        emit OrderUpdated(id, Status.Paid, msg.sender, bytes32(0));
    }

    function accept(uint256 id) external {
        Order storage o = orders[id];
        require(msg.sender == o.seller && o.status == Status.Paid, "not allowed");
        o.status = Status.Accepted;
        emit OrderUpdated(id, o.status, msg.sender, 0);
    }

    function pack(uint256 id, bytes32 hash) external {
        Order storage o = orders[id];
        require(msg.sender == o.warehouse && o.status == Status.Accepted, "not allowed");
        require(hash != 0, "evidence required");
        o.status = Status.Packed;
        o.evidenceHash = hash;
        emit OrderUpdated(id, o.status, msg.sender, hash);
    }

    function ship(uint256 id, bytes32 hash) external {
        Order storage o = orders[id];
        require(msg.sender == o.courier && o.status == Status.Packed, "not allowed");
        require(hash != 0, "evidence required");
        o.status = Status.InTransit;
        o.evidenceHash = hash;
        emit OrderUpdated(id, o.status, msg.sender, hash);
    }

    function deliver(uint256 id, bytes32 hash) external {
        Order storage o = orders[id];
        require(msg.sender == o.courier && o.status == Status.InTransit, "not allowed");
        require(hash != 0, "evidence required");
        o.status = Status.Delivered;
        o.evidenceHash = hash;
        emit OrderUpdated(id, o.status, msg.sender, hash);
    }

    /// @notice Konfirmasi penerimaan oleh buyer/receiver; escrow cair ke seller.
    function confirm(uint256 id) external nonReentrant {
        Order storage o = orders[id];
        require(msg.sender == o.buyer && o.status == Status.Delivered, "not allowed");
        o.status = Status.Completed;
        (bool ok, ) = payable(o.seller).call{value: o.amount}("");
        require(ok, "payment failed");
        emit OrderUpdated(id, o.status, msg.sender, o.evidenceHash);
    }

    function cancel(uint256 id) external nonReentrant {
        Order storage o = orders[id];
        require(msg.sender == o.buyer && o.status == Status.Paid, "not allowed");
        o.status = Status.Cancelled;
        (bool ok, ) = payable(o.buyer).call{value: o.amount}("");
        require(ok, "refund failed");
        emit OrderUpdated(id, o.status, msg.sender, 0);
    }

    // ---------------------------------------------------------------------
    // View helper (read-only, tidak mengubah logika prototype)
    // ---------------------------------------------------------------------

    /// @notice Ambil role on-chain satu akun dalam satu panggilan.
    function rolesOf(address account) external view returns (bool isSeller, bool isWarehouse, bool isCourier) {
        return (sellers[account], warehouses[account], couriers[account]);
    }

    /// @notice Total order yang pernah dibuat (nextId - 1).
    function orderCount() external view returns (uint256) {
        return nextId - 1;
    }

    /// @notice Ambil order dalam bentuk struct utuh.
    function getOrder(uint256 id) external view returns (Order memory) {
        return orders[id];
    }
}
