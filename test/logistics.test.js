import assert from "node:assert/strict";
import hre from "hardhat";

const { ethers } = hre;

const AMOUNT = ethers.parseEther("1");
const ZERO_HASH = ethers.ZeroHash;

// Index enum HARUS sama dengan prototype Commerce.sol (tidak boleh bergeser).
const S = {
  None: 0n,
  Paid: 1n,
  Accepted: 2n,
  Packed: 3n,
  InTransit: 4n,
  Delivered: 5n,
  Completed: 6n,
  Cancelled: 7n,
};

const HASH_PACK = ethers.keccak256(ethers.toUtf8Bytes("evidence-pack"));
const HASH_SHIP = ethers.keccak256(ethers.toUtf8Bytes("evidence-ship"));
const HASH_DELIVER = ethers.keccak256(ethers.toUtf8Bytes("evidence-deliver"));

/** Ambil pesan error dari throw ethers/hardhat apa pun. */
function errText(err) {
  const parts = [
    err?.shortMessage,
    err?.reason,
    err?.message,
    err?.info?.error?.message,
    err?.error?.message,
    err?.data?.message,
  ];
  return parts.filter((p) => typeof p === "string" && p.length > 0).join(" | ");
}

/** Assert promise revert dengan reason string tertentu (pengganti chai-matchers). */
async function expectRevert(promise, reason) {
  try {
    const tx = await promise;
    if (tx && typeof tx.wait === "function") await tx.wait();
  } catch (err) {
    const text = errText(err);
    assert.ok(
      text.toLowerCase().includes(reason.toLowerCase()),
      `diharapkan revert "${reason}", tetapi error: ${text || "(tanpa pesan)"}`
    );
    return;
  }
  assert.fail(`diharapkan revert "${reason}", tetapi transaksi BERHASIL`);
}

/** Deploy kontrak segar + daftarkan role standar. */
async function deploy() {
  const [admin, seller, warehouse, courier, buyer, buyer2, stranger] = await ethers.getSigners();
  const Factory = await ethers.getContractFactory("Logistics");
  const logistics = await Factory.deploy();
  await logistics.waitForDeployment();

  await logistics.connect(admin).setRoles(seller.address, true, false, false);
  await logistics.connect(admin).setRoles(warehouse.address, false, true, false);
  await logistics.connect(admin).setRoles(courier.address, false, false, true);

  return { logistics, admin, seller, warehouse, courier, buyer, buyer2, stranger };
}

/** Buat order baru dari `buyer` ke seller/warehouse/courier standar. */
async function createOrder(ctx, buyerSigner = ctx.buyer, value = AMOUNT) {
  const tx = ctx.logistics
    .connect(buyerSigner)
    .buy(ctx.seller.address, ctx.warehouse.address, ctx.courier.address, { value });
  const receipt = await (await tx).wait();
  const id = await ctx.logistics.orderCount();
  return { id, receipt };
}

/** Jalankan alur sampai status tertentu. `buyerSigner` harus pemilik order. */
async function runTo(ctx, id, target, buyerSigner = ctx.buyer) {
  const { logistics, seller, warehouse, courier } = ctx;
  const order = S[target];
  if (order >= S.Accepted) await logistics.connect(seller).accept(id);
  if (order >= S.Packed) await logistics.connect(warehouse).pack(id, HASH_PACK);
  if (order >= S.InTransit) await logistics.connect(courier).ship(id, HASH_SHIP);
  if (order >= S.Delivered) await logistics.connect(courier).deliver(id, HASH_DELIVER);
  if (order >= S.Completed) await logistics.connect(buyerSigner).confirm(id);
}

function parseEvents(receipt, logistics) {
  return receipt.logs
    .filter((log) => log.address === logistics.target)
    .map((log) => {
      try {
        return logistics.interface.parseLog(log);
      } catch {
        return null;
      }
    })
    .filter((e) => e !== null);
}

// =====================================================================
describe("Logistics — role authorization", () => {
  it("admin() = akun deployer", async () => {
    const { logistics, admin } = await deploy();
    assert.equal(await logistics.admin(), admin.address);
  });

  it("admin bisa mendaftarkan role seller/warehouse/courier", async () => {
    const { logistics, seller, warehouse, courier } = await deploy();
    const [isSeller, isWarehouse, isCourier] = await logistics.rolesOf(seller.address);
    assert.equal(isSeller, true);
    assert.equal(isWarehouse, false);
    assert.equal(isCourier, false);
    assert.deepEqual(Array.from(await logistics.rolesOf(warehouse.address)), [false, true, false]);
    assert.deepEqual(Array.from(await logistics.rolesOf(courier.address)), [false, false, true]);
    assert.equal(await logistics.sellers(seller.address), true);
    assert.equal(await logistics.warehouses(warehouse.address), true);
    assert.equal(await logistics.couriers(courier.address), true);
  });

  it("akun tanpa role: semua flag false", async () => {
    const { logistics, stranger } = await deploy();
    const [isSeller, isWarehouse, isCourier] = await logistics.rolesOf(stranger.address);
    assert.equal(isSeller, false);
    assert.equal(isWarehouse, false);
    assert.equal(isCourier, false);
  });

  it("non-admin TIDAK bisa memanggil setRoles", async () => {
    const { logistics, buyer, stranger } = await deploy();
    await expectRevert(logistics.connect(buyer).setRoles(stranger.address, true, true, true), "admin only");
    await expectRevert(logistics.connect(stranger).setRoles(stranger.address, true, true, true), "admin only");
    assert.deepEqual(Array.from(await logistics.rolesOf(stranger.address)), [false, false, false]);
  });

  it("setRoles menolak address(0)", async () => {
    const { logistics } = await deploy();
    await expectRevert(logistics.setRoles(ethers.ZeroAddress, true, true, true), "zero address");
  });

  it("admin bisa mencabut role, dan role yang dicabut tidak bisa dipakai lagi", async () => {
    const { logistics, seller, warehouse, courier, buyer } = await deploy();
    await logistics.setRoles(seller.address, false, false, false);
    assert.deepEqual(Array.from(await logistics.rolesOf(seller.address)), [false, false, false]);
    await expectRevert(
      logistics.connect(buyer).buy(seller.address, warehouse.address, courier.address, { value: AMOUNT }),
      "invalid order"
    );
  });
});

// =====================================================================
describe("Logistics — buy() membuat order & mengunci escrow", () => {
  it("order tersimpan lengkap dengan status Paid dan evidenceHash kosong", async () => {
    const { logistics, seller, warehouse, courier, buyer } = await deploy();
    const { id } = await createOrder({ logistics, seller, warehouse, courier, buyer });

    const o = await logistics.getOrder(id);
    assert.equal(o.buyer, buyer.address);
    assert.equal(o.seller, seller.address);
    assert.equal(o.warehouse, warehouse.address);
    assert.equal(o.courier, courier.address);
    assert.equal(o.amount, AMOUNT);
    assert.equal(o.status, S.Paid);
    assert.equal(o.evidenceHash, ZERO_HASH);
    assert.equal(id, 1n);
    assert.equal(await logistics.nextId(), 2n);
    assert.equal(await logistics.orderCount(), 1n);
  });

  it("buy() mengunci ETH di kontrak (escrow)", async () => {
    const ctx = await deploy();
    const { id } = await createOrder(ctx);
    const o = await ctx.logistics.getOrder(id);
    assert.equal(o.amount, AMOUNT);
    assert.equal(await ethers.provider.getBalance(await ctx.logistics.getAddress()), AMOUNT);
  });

  it("emit OrderUpdated(id, Paid, buyer, 0)", async () => {
    const ctx = await deploy();
    const { id, receipt } = await createOrder(ctx);
    const events = parseEvents(receipt, ctx.logistics);
    assert.equal(events.length, 1);
    assert.equal(events[0].name, "OrderUpdated");
    assert.equal(events[0].args.id, id);
    assert.equal(events[0].args.status, S.Paid);
    assert.equal(events[0].args.actor, ctx.buyer.address);
    assert.equal(events[0].args.evidenceHash, ZERO_HASH);
  });

  it("menolak msg.value = 0", async () => {
    const { logistics, seller, warehouse, courier, buyer } = await deploy();
    await expectRevert(
      logistics.connect(buyer).buy(seller.address, warehouse.address, courier.address, { value: 0 }),
      "invalid order"
    );
  });

  it("menolak seller tanpa role", async () => {
    const { logistics, warehouse, courier, buyer, stranger } = await deploy();
    await expectRevert(
      logistics.connect(buyer).buy(stranger.address, warehouse.address, courier.address, { value: AMOUNT }),
      "invalid order"
    );
  });

  it("menolak warehouse tanpa role", async () => {
    const { logistics, seller, courier, buyer, stranger } = await deploy();
    await expectRevert(
      logistics.connect(buyer).buy(seller.address, stranger.address, courier.address, { value: AMOUNT }),
      "invalid order"
    );
  });

  it("menolak courier tanpa role", async () => {
    const { logistics, seller, warehouse, buyer, stranger } = await deploy();
    await expectRevert(
      logistics.connect(buyer).buy(seller.address, warehouse.address, stranger.address, { value: AMOUNT }),
      "invalid order"
    );
  });

  it("menolak self purchase (buyer == seller)", async () => {
    const { logistics, warehouse, courier, stranger } = await deploy();
    // stranger diberi role seller lebih dulu, lalu membeli dari dirinya sendiri
    await logistics.setRoles(stranger.address, true, false, false);
    await expectRevert(
      logistics.connect(stranger).buy(stranger.address, warehouse.address, courier.address, { value: AMOUNT }),
      "self purchase"
    );
  });

  it("id order naik berurutan 1,2,3", async () => {
    const ctx = await deploy();
    await createOrder(ctx);
    await createOrder(ctx);
    await createOrder(ctx);
    assert.equal(await ctx.logistics.orderCount(), 3n);
    const o1 = await ctx.logistics.getOrder(1n);
    const o3 = await ctx.logistics.getOrder(3n);
    assert.equal(o1.amount, AMOUNT);
    assert.equal(o3.status, S.Paid);
  });
});

// =====================================================================
describe("Logistics — transisi status sah (happy path)", () => {
  it("buy → accept → pack → ship → deliver → confirm = Completed", async () => {
    const ctx = await deploy();
    const { logistics, seller, warehouse, courier, buyer } = ctx;
    const { id } = await createOrder(ctx);

    await logistics.connect(seller).accept(id);
    assert.equal((await logistics.getOrder(id)).status, S.Accepted);

    await logistics.connect(warehouse).pack(id, HASH_PACK);
    assert.equal((await logistics.getOrder(id)).status, S.Packed);

    await logistics.connect(courier).ship(id, HASH_SHIP);
    assert.equal((await logistics.getOrder(id)).status, S.InTransit);

    await logistics.connect(courier).deliver(id, HASH_DELIVER);
    assert.equal((await logistics.getOrder(id)).status, S.Delivered);

    await logistics.connect(buyer).confirm(id);
    assert.equal((await logistics.getOrder(id)).status, S.Completed);
  });

  it("setiap tahap emit OrderUpdated dengan actor yang benar", async () => {
    const ctx = await deploy();
    const { logistics, seller, warehouse, courier, buyer } = ctx;
    const { id } = await createOrder(ctx);

    const steps = [
      [await (await logistics.connect(seller).accept(id)).wait(), S.Accepted, seller.address, ZERO_HASH],
      [await (await logistics.connect(warehouse).pack(id, HASH_PACK)).wait(), S.Packed, warehouse.address, HASH_PACK],
      [await (await logistics.connect(courier).ship(id, HASH_SHIP)).wait(), S.InTransit, courier.address, HASH_SHIP],
      [await (await logistics.connect(courier).deliver(id, HASH_DELIVER)).wait(), S.Delivered, courier.address, HASH_DELIVER],
      [await (await logistics.connect(buyer).confirm(id)).wait(), S.Completed, buyer.address, HASH_DELIVER],
    ];

    for (const [receipt, status, actor, hash] of steps) {
      const [ev] = parseEvents(receipt, logistics);
      assert.equal(ev.name, "OrderUpdated");
      assert.equal(ev.args.id, id);
      assert.equal(ev.args.status, status);
      assert.equal(ev.args.actor, actor);
      assert.equal(ev.args.evidenceHash, hash);
    }
  });

  it("accept hanya boleh dari status Paid", async () => {
    const ctx = await deploy();
    const { id } = await createOrder(ctx);
    await ctx.logistics.connect(ctx.seller).accept(id);
    await expectRevert(ctx.logistics.connect(ctx.seller).accept(id), "not allowed");
  });

  it("pack butuh status Accepted (tidak boleh lompat dari Paid)", async () => {
    const ctx = await deploy();
    const { id } = await createOrder(ctx);
    await expectRevert(ctx.logistics.connect(ctx.warehouse).pack(id, HASH_PACK), "not allowed");
  });

  it("ship butuh status Packed", async () => {
    const ctx = await deploy();
    const { id } = await createOrder(ctx);
    await runTo(ctx, id, "Accepted");
    await expectRevert(ctx.logistics.connect(ctx.courier).ship(id, HASH_SHIP), "not allowed");
  });

  it("deliver butuh status InTransit", async () => {
    const ctx = await deploy();
    const { id } = await createOrder(ctx);
    await runTo(ctx, id, "Packed");
    await expectRevert(ctx.logistics.connect(ctx.courier).deliver(id, HASH_DELIVER), "not allowed");
  });

  it("confirm butuh status Delivered", async () => {
    const ctx = await deploy();
    const { id } = await createOrder(ctx);
    await runTo(ctx, id, "InTransit");
    await expectRevert(ctx.logistics.connect(ctx.buyer).confirm(id), "not allowed");
  });

  it("tidak bisa accept order yang sudah Delivered/Completed", async () => {
    const ctx = await deploy();
    const { id } = await createOrder(ctx);
    await runTo(ctx, id, "Delivered");
    await expectRevert(ctx.logistics.connect(ctx.seller).accept(id), "not allowed");
    await ctx.logistics.connect(ctx.buyer).confirm(id);
    await expectRevert(ctx.logistics.connect(ctx.seller).accept(id), "not allowed");
  });
});

// =====================================================================
describe("Logistics — otorisasi aktor per tahap", () => {
  it("accept ditolak untuk selain seller", async () => {
    const ctx = await deploy();
    const { id } = await createOrder(ctx);
    for (const signer of [ctx.buyer, ctx.warehouse, ctx.courier, ctx.stranger]) {
      await expectRevert(ctx.logistics.connect(signer).accept(id), "not allowed");
    }
  });

  it("pack ditolak untuk selain warehouse", async () => {
    const ctx = await deploy();
    const { id } = await createOrder(ctx);
    await runTo(ctx, id, "Accepted");
    for (const signer of [ctx.seller, ctx.courier, ctx.buyer, ctx.stranger]) {
      await expectRevert(ctx.logistics.connect(signer).pack(id, HASH_PACK), "not allowed");
    }
  });

  it("ship ditolak untuk selain courier", async () => {
    const ctx = await deploy();
    const { id } = await createOrder(ctx);
    await runTo(ctx, id, "Packed");
    for (const signer of [ctx.seller, ctx.warehouse, ctx.buyer, ctx.stranger]) {
      await expectRevert(ctx.logistics.connect(signer).ship(id, HASH_SHIP), "not allowed");
    }
  });

  it("deliver ditolak untuk selain courier", async () => {
    const ctx = await deploy();
    const { id } = await createOrder(ctx);
    await runTo(ctx, id, "InTransit");
    for (const signer of [ctx.seller, ctx.warehouse, ctx.buyer, ctx.stranger]) {
      await expectRevert(ctx.logistics.connect(signer).deliver(id, HASH_DELIVER), "not allowed");
    }
  });

  it("confirm ditolak untuk selain buyer", async () => {
    const ctx = await deploy();
    const { id } = await createOrder(ctx);
    await runTo(ctx, id, "Delivered");
    for (const signer of [ctx.seller, ctx.warehouse, ctx.courier, ctx.stranger]) {
      await expectRevert(ctx.logistics.connect(signer).confirm(id), "not allowed");
    }
  });

  it("buyer lain tidak bisa confirm order milik buyer pertama", async () => {
    const ctx = await deploy();
    const { id } = await createOrder(ctx);          // milik ctx.buyer
    await runTo(ctx, id, "Delivered");
    await expectRevert(ctx.logistics.connect(ctx.buyer2).confirm(id), "not allowed");
    assert.equal((await ctx.logistics.getOrder(id)).status, S.Delivered);
    // buyer yang benar tetap bisa
    await ctx.logistics.connect(ctx.buyer).confirm(id);
    assert.equal((await ctx.logistics.getOrder(id)).status, S.Completed);
  });

  it("buyer lain tidak bisa cancel order milik buyer pertama", async () => {
    const ctx = await deploy();
    const { id } = await createOrder(ctx);
    await expectRevert(ctx.logistics.connect(ctx.buyer2).cancel(id), "not allowed");
    assert.equal((await ctx.logistics.getOrder(id)).status, S.Paid);
  });

  it("setiap order terpisah: aksi di order 1 tidak memengaruhi order 2", async () => {
    const ctx = await deploy();
    const first = await createOrder(ctx);
    const second = await createOrder(ctx, ctx.buyer2); // order milik buyer2
    await runTo(ctx, first.id, "Accepted");
    assert.equal((await ctx.logistics.getOrder(first.id)).status, S.Accepted);
    assert.equal((await ctx.logistics.getOrder(second.id)).status, S.Paid);
    const o2 = await ctx.logistics.getOrder(second.id);
    assert.equal(o2.buyer, ctx.buyer2.address);
  });
});

// =====================================================================
describe("Logistics — escrow: seller TIDAK dibayar sebelum confirm()", () => {
  it("saldo seller tetap sampai tahap Delivered, dana utuh di kontrak", async () => {
    const ctx = await deploy();
    const { logistics, seller } = ctx;
    const { id } = await createOrder(ctx);

    const start = await ethers.provider.getBalance(seller.address);
    assert.equal(await ethers.provider.getBalance(await logistics.getAddress()), AMOUNT, "escrow di kontrak");

    await runTo(ctx, id, "Delivered");

    // seller memanggil accept() → bayar gas, jadi saldo sedikit berkurang.
    // Yang penting: seller TIDAK menerima pembayaran escrow (tidak naik), kontrak masih menahan AMOUNT.
    const after = await ethers.provider.getBalance(seller.address);
    assert.ok(after <= start, "seller tidak menerima pembayaran escrow (hanya bayar gas)");
    assert.equal(await ethers.provider.getBalance(await logistics.getAddress()), AMOUNT, "escrow masih terkunci");
    assert.equal((await logistics.getOrder(id)).status, S.Delivered);
  });

  it("confirm() membayar seller tepat sebesar amount dan mengosongkan escrow", async () => {
    const ctx = await deploy();
    const { logistics, seller } = ctx;
    const { id } = await createOrder(ctx);
    await runTo(ctx, id, "Delivered");

    const before = await ethers.provider.getBalance(seller.address);
    await logistics.connect(ctx.buyer).confirm(id);
    const after = await ethers.provider.getBalance(seller.address);

    assert.equal(after - before, AMOUNT, "seller menerima tepat amount");
    assert.equal(await ethers.provider.getBalance(await logistics.getAddress()), 0n, "escrow habis");
  });

  it("tidak ada fungsi withdraw", async () => {
    const ctx = await deploy();
    const hasWithdraw = ctx.logistics.interface.fragments.some(
      (f) => f.type === "function" && f.name === "withdraw"
    );
    assert.equal(hasWithdraw, false);
  });

  it("confirm dua kali ditolak (status sudah Completed)", async () => {
    const ctx = await deploy();
    const { id } = await createOrder(ctx);
    await runTo(ctx, id, "Completed");
    await expectRevert(ctx.logistics.connect(ctx.buyer).confirm(id), "not allowed");
    assert.equal(await ethers.provider.getBalance(await ctx.logistics.getAddress()), 0n);
  });

  it("escrow tidak terkirim dua kali antar order berbeda", async () => {
    const ctx = await deploy();
    const a = await createOrder(ctx);
    const b = await createOrder(ctx, ctx.buyer2);
    const contractAddr = await ctx.logistics.getAddress();

    // Dua order aktif → kontrak menahan 2 x AMOUNT
    assert.equal(await ethers.provider.getBalance(contractAddr), AMOUNT * 2n);

    // Order a selesai → hanya escrow a yang cair, escrow b tetap terkunci
    await runTo(ctx, a.id, "Completed");
    assert.equal(await ethers.provider.getBalance(contractAddr), AMOUNT);

    // Order b selesai → escrow b cair, kontrak kosong (confirm oleh buyer2, pemilik order b)
    await runTo(ctx, b.id, "Completed", ctx.buyer2);
    assert.equal(await ethers.provider.getBalance(contractAddr), 0n);
  });
});

// =====================================================================
describe("Logistics — refund / cancel()", () => {
  it("cancel saat Paid mengembalikan dana penuh ke buyer", async () => {
    const ctx = await deploy();
    const { logistics, buyer } = ctx;
    const { id } = await createOrder(ctx);

    const before = await ethers.provider.getBalance(buyer.address);
    const receipt = await (await logistics.connect(buyer).cancel(id)).wait();
    const after = await ethers.provider.getBalance(buyer.address);

    assert.equal(after + receipt.fee - before, AMOUNT, "refund = amount dikurangi gas");
    assert.equal((await logistics.getOrder(id)).status, S.Cancelled);
    assert.equal(await ethers.provider.getBalance(await logistics.getAddress()), 0n);
  });

  it("emit OrderUpdated(id, Cancelled, buyer, 0)", async () => {
    const ctx = await deploy();
    const { logistics, buyer } = ctx;
    const { id } = await createOrder(ctx);
    const receipt = await (await logistics.connect(buyer).cancel(id)).wait();
    const [ev] = parseEvents(receipt, logistics);
    assert.equal(ev.args.status, S.Cancelled);
    assert.equal(ev.args.actor, buyer.address);
    assert.equal(ev.args.evidenceHash, ZERO_HASH);
  });

  it("cancel ditolak setelah Accepted", async () => {
    const ctx = await deploy();
    const { id } = await createOrder(ctx);
    await runTo(ctx, id, "Accepted");
    await expectRevert(ctx.logistics.connect(ctx.buyer).cancel(id), "not allowed");
    assert.equal((await ctx.logistics.getOrder(id)).status, S.Accepted);
    assert.equal(await ethers.provider.getBalance(await ctx.logistics.getAddress()), AMOUNT);
  });

  it("cancel ditolak saat Delivered (buyer harus confirm, bukan cancel)", async () => {
    const ctx = await deploy();
    const { id } = await createOrder(ctx);
    await runTo(ctx, id, "Delivered");
    await expectRevert(ctx.logistics.connect(ctx.buyer).cancel(id), "not allowed");
  });

  it("cancel dua kali ditolak", async () => {
    const ctx = await deploy();
    const { id } = await createOrder(ctx);
    await ctx.logistics.connect(ctx.buyer).cancel(id);
    await expectRevert(ctx.logistics.connect(ctx.buyer).cancel(id), "not allowed");
    assert.equal(await ethers.provider.getBalance(await ctx.logistics.getAddress()), 0n);
  });

  it("setelah cancel, alur logistik tidak bisa dilanjutkan", async () => {
    const ctx = await deploy();
    const { id } = await createOrder(ctx);
    await ctx.logistics.connect(ctx.buyer).cancel(id);
    await expectRevert(ctx.logistics.connect(ctx.seller).accept(id), "not allowed");
    await expectRevert(ctx.logistics.connect(ctx.warehouse).pack(id, HASH_PACK), "not allowed");
    await expectRevert(ctx.logistics.connect(ctx.buyer).confirm(id), "not allowed");
  });
});

// =====================================================================
describe("Logistics — evidence hash", () => {
  it("hash wajib diisi pada pack/ship/deliver", async () => {
    const ctx = await deploy();
    const { id } = await createOrder(ctx);
    await runTo(ctx, id, "Accepted");
    await expectRevert(ctx.logistics.connect(ctx.warehouse).pack(id, ZERO_HASH), "evidence required");
    await ctx.logistics.connect(ctx.warehouse).pack(id, HASH_PACK);
    await expectRevert(ctx.logistics.connect(ctx.courier).ship(id, ZERO_HASH), "evidence required");
    await ctx.logistics.connect(ctx.courier).ship(id, HASH_SHIP);
    await expectRevert(ctx.logistics.connect(ctx.courier).deliver(id, ZERO_HASH), "evidence required");
  });

  it("hash terbaru menimpa hash sebelumnya dan tetap tersimpan setelah confirm", async () => {
    const ctx = await deploy();
    const { logistics } = ctx;
    const { id } = await createOrder(ctx);

    await logistics.connect(ctx.seller).accept(id);
    assert.equal((await logistics.getOrder(id)).evidenceHash, ZERO_HASH);
    await logistics.connect(ctx.warehouse).pack(id, HASH_PACK);
    assert.equal((await logistics.getOrder(id)).evidenceHash, HASH_PACK);
    await logistics.connect(ctx.courier).ship(id, HASH_SHIP);
    assert.equal((await logistics.getOrder(id)).evidenceHash, HASH_SHIP);
    await logistics.connect(ctx.courier).deliver(id, HASH_DELIVER);
    assert.equal((await logistics.getOrder(id)).evidenceHash, HASH_DELIVER);
    await logistics.connect(ctx.buyer).confirm(id);
    assert.equal((await logistics.getOrder(id)).evidenceHash, HASH_DELIVER);
  });

  it("hash tidak bisa diganti oleh pihak yang tidak berwenang", async () => {
    const ctx = await deploy();
    const { id } = await createOrder(ctx);
    await runTo(ctx, id, "Accepted");
    // seller & buyer tidak berhak menulis evidence pada tahap pack
    await expectRevert(ctx.logistics.connect(ctx.seller).pack(id, HASH_PACK), "not allowed");
    await expectRevert(ctx.logistics.connect(ctx.buyer).pack(id, HASH_PACK), "not allowed");
    assert.equal((await ctx.logistics.getOrder(id)).evidenceHash, ZERO_HASH);
  });

  it("hash berbeda per order tidak saling bocor", async () => {
    const ctx = await deploy();
    const a = await createOrder(ctx);
    const b = await createOrder(ctx, ctx.buyer2);
    await runTo(ctx, a.id, "Packed");
    const otherHash = ethers.keccak256(ethers.toUtf8Bytes("evidence-lain"));
    await runTo(ctx, b.id, "Accepted");
    await ctx.logistics.connect(ctx.warehouse).pack(b.id, otherHash);
    assert.equal((await ctx.logistics.getOrder(a.id)).evidenceHash, HASH_PACK);
    assert.equal((await ctx.logistics.getOrder(b.id)).evidenceHash, otherHash);
  });
});

// =====================================================================
describe("Logistics — order tidak ada / id invalid", () => {
  it("aksi pada id yang tidak ada ditolak", async () => {
    const ctx = await deploy();
    const ghost = 999n;
    await expectRevert(ctx.logistics.connect(ctx.seller).accept(ghost), "not allowed");
    await expectRevert(ctx.logistics.connect(ctx.warehouse).pack(ghost, HASH_PACK), "not allowed");
    await expectRevert(ctx.logistics.connect(ctx.courier).ship(ghost, HASH_SHIP), "not allowed");
    await expectRevert(ctx.logistics.connect(ctx.courier).deliver(ghost, HASH_DELIVER), "not allowed");
    await expectRevert(ctx.logistics.connect(ctx.buyer).confirm(ghost), "not allowed");
    await expectRevert(ctx.logistics.connect(ctx.buyer).cancel(ghost), "not allowed");
  });

  it("getOrder(id tidak ada) mengembalikan struct kosong berstatus None", async () => {
    const ctx = await deploy();
    const o = await ctx.logistics.getOrder(42n);
    assert.equal(o.buyer, ethers.ZeroAddress);
    assert.equal(o.seller, ethers.ZeroAddress);
    assert.equal(o.amount, 0n);
    assert.equal(o.status, S.None);
    assert.equal(o.evidenceHash, ZERO_HASH);
    assert.equal(await ctx.logistics.orderCount(), 0n);
  });
});

// =====================================================================
describe("Logistics — jalur pembayaran gagal (atomicity)", () => {
  it("confirm revert 'payment failed' jika seller menolak ETH, status tetap Delivered", async () => {
    const ctx = await deploy();
    const { logistics, buyer, warehouse, courier } = ctx;

    const Rejecting = await ethers.getContractFactory("RejectingReceiver");
    const rejecting = await Rejecting.deploy();
    await rejecting.waitForDeployment();
    const sellerAddr = await rejecting.getAddress();

    // Impersonasi alamat kontrak seller agar bisa mengirim transaksi (accept/pack/ship/deliver)
    // sebagai pemegang role tersebut; sinkronisasi balance untuk bayar gas.
    await ctx.logistics.setRoles(sellerAddr, true, false, false);
    await hre.network.provider.request({
      method: "hardhat_setBalance",
      params: [sellerAddr, ethers.toBeHex(ethers.parseEther("10"))],
    });
    await hre.network.provider.request({ method: "hardhat_impersonateAccount", params: [sellerAddr] });
    const impersonatedSeller = await ethers.getSigner(sellerAddr);

    // Order: buyer = ctx.buyer, seller = rejecting contract (tidak bisa menerima ETH)
    const id = 1n;
    await logistics.connect(buyer).buy(sellerAddr, warehouse.address, courier.address, { value: AMOUNT });
    await logistics.connect(impersonatedSeller).accept(id);
    await logistics.connect(warehouse).pack(id, HASH_PACK);
    await logistics.connect(courier).ship(id, HASH_SHIP);
    await logistics.connect(courier).deliver(id, HASH_DELIVER);

    assert.equal((await logistics.getOrder(id)).status, S.Delivered);

    // confirm() panggil seller.call{value} → receive() revert → require(ok,"payment failed")
    await expectRevert(logistics.connect(buyer).confirm(id), "payment failed");

    // State di-rollback atomic: status kembali Delivered, escrow masih terkunci penuh
    const o = await logistics.getOrder(id);
    assert.equal(o.status, S.Delivered);
    assert.equal(await ethers.provider.getBalance(await logistics.getAddress()), AMOUNT);
  });
});

// =====================================================================
describe("Logistics — view helper tambahan", () => {
  it("rolesOf/orderCount/getOrder konsisten dengan public mapping", async () => {
    const ctx = await deploy();
    await createOrder(ctx);
    const o = await ctx.logistics.getOrder(1n);
    const raw = await ctx.logistics.orders(1n);
    assert.equal(o.buyer, raw.buyer);
    assert.equal(o.seller, raw.seller);
    assert.equal(o.warehouse, raw.warehouse);
    assert.equal(o.courier, raw.courier);
    assert.equal(o.amount, raw.amount);
    assert.equal(o.status, raw.status);
    assert.equal(o.evidenceHash, raw.evidenceHash);
    assert.equal(await ctx.logistics.orderCount(), (await ctx.logistics.nextId()) - 1n);
  });
});
