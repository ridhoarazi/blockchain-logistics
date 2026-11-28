import hre from 'hardhat';
import fs from 'node:fs';

const { ethers } = hre;

const ok = (label, extra = '') => console.log(`PASS  ${label}${extra ? '  ' + extra : ''}`);
const fail = (label, e) => {
  console.log(`FAIL  ${label}  ${e?.shortMessage ?? e?.message ?? e}`);
  process.exitCode = 1;
};

async function main() {
  const { address } = JSON.parse(fs.readFileSync('deployment.json', 'utf8'));
  const [admin, seller, warehouse, courier, buyer, stranger] = await ethers.getSigners();
  const c = await ethers.getContractAt('Logistics', address);

  await (await c.connect(admin).setRoles(seller.address, true, false, false)).wait();
  await (await c.connect(admin).setRoles(warehouse.address, false, true, false)).wait();
  await (await c.connect(admin).setRoles(courier.address, false, false, true)).wait();
  ok('setRoles (seller/warehouse/courier)', `contract=${address}`);

  const roles = await c.rolesOf(seller.address);
  if (!roles.isSeller) throw new Error('rolesOf seller salah');

  const hash = (s) => ethers.id(s);
  const AMOUNT = ethers.parseEther('0.5');

  // ---------- Alur penuh ----------
  const sellerBefore = await ethers.provider.getBalance(seller.address);
  ok('saldo seller sebelum buy', ethers.formatEther(sellerBefore));

  const contractBalBefore = await ethers.provider.getBalance(address);
  const txBuy = await c.connect(buyer).buy(seller.address, warehouse.address, courier.address, { value: AMOUNT });
  await txBuy.wait();
  const id = Number(await c.orderCount());
  ok('buyer buy → escrow', `order #${id}`);

  let o = await c.orders(id);
  if (Number(o.status) !== 1) throw new Error(`status setelah buy = ${o.status}`);
  ok('status Paid');

  await (await c.connect(seller).accept(id)).wait();
  ok('seller accept');

  const packHash = hash(`pack-${id}`);
  await (await c.connect(warehouse).pack(id, packHash)).wait();
  ok('warehouse pack(hash)');

  await (await c.connect(courier).ship(id, hash(`ship-${id}`))).wait();
  ok('courier ship(hash)');

  const deliverHash = hash(`deliver-${id}`);
  await (await c.connect(courier).deliver(id, deliverHash)).wait();
  ok('courier deliver(hash)');

  const txConfirm = await c.connect(buyer).confirm(id);
  await txConfirm.wait();
  ok('buyer confirm');

  o = await c.orders(id);
  if (Number(o.status) !== 6) throw new Error(`status setelah confirm = ${o.status}`);
  ok('status Completed (6)');

  const sellerAfter = await ethers.provider.getBalance(seller.address);
  const delta = sellerAfter - sellerBefore;
  // Seller juga membayar gas untuk accept(), jadi selisih = amount - gasAccept.
  if (delta <= 0n || delta > AMOUNT) throw new Error(`escrow tidak cair: ${delta}`);
  if (AMOUNT - delta > ethers.parseEther('0.01')) {
    throw new Error(`escrow kurang dari amount (selisih gas tidak wajar): ${AMOUNT - delta}`);
  }
  ok('escrow cair ke seller', `${ethers.formatEther(delta)} ETH (amount 0.5 - gas accept)`);

  const contractBal = await ethers.provider.getBalance(address);
  if (contractBal !== contractBalBefore) {
    throw new Error(`saldo kontrak tidak kembali ke nilai awal: ${contractBalBefore} -> ${contractBal}`);
  }
  ok('saldo kontrak kembali ke nilai awal setelah settlement');

  // ---------- Unauthorized ----------
  const id2 = Number(await c.orderCount()) + 1;
  await (await c.connect(buyer).buy(seller.address, warehouse.address, courier.address, { value: AMOUNT })).wait();
  ok('order kedua dibuat', `#${id2}`);

  let reverted = false;
  try {
    await (await c.connect(stranger).accept(id2)).wait();
  } catch {
    reverted = true;
  }
  if (!reverted) throw new Error('accept oleh address tanpa role TIDAK revert');
  ok('accept oleh non-seller ditolak kontrak');

  // ---------- Cancel sebelum accepted + refund ----------
  const buyerBeforeCancel = await ethers.provider.getBalance(buyer.address);
  const txCancel = await c.connect(buyer).cancel(id2);
  const rc = await txCancel.wait();
  const gas = rc.gasUsed * rc.gasPrice;
  const buyerAfterCancel = await ethers.provider.getBalance(buyer.address);
  const refunded = buyerAfterCancel - buyerBeforeCancel + gas;
  if (refunded !== AMOUNT) throw new Error(`refund salah: ${refunded}`);
  ok('buyer cancel sebelum accepted → refund penuh', `${ethers.formatEther(refunded)} ETH`);

  o = await c.orders(id2);
  if (Number(o.status) !== 7) throw new Error(`status setelah cancel = ${o.status}`);
  ok('status Cancelled (7)');

  // ---------- Cancel setelah accepted ditolak ----------
  const id3 = Number(await c.orderCount()) + 1;
  await (await c.connect(buyer).buy(seller.address, warehouse.address, courier.address, { value: AMOUNT })).wait();
  await (await c.connect(seller).accept(id3)).wait();
  reverted = false;
  try {
    await (await c.connect(buyer).cancel(id3)).wait();
  } catch {
    reverted = true;
  }
  if (!reverted) throw new Error('cancel setelah Accepted TIDAK revert');
  ok('cancel setelah Accepted ditolak kontrak');

  // ---------- Bukti hash tersimpan on-chain ----------
  o = await c.orders(id);
  if (String(o.evidenceHash).toLowerCase() !== deliverHash.toLowerCase()) {
    throw new Error(`evidenceHash on-chain tidak cocok: ${o.evidenceHash} vs ${deliverHash}`);
  }
  ok('evidenceHash tersimpan on-chain (hash deliver terakhir)', o.evidenceHash.slice(0, 18) + '…');

  console.log(`\nTotal order on-chain: ${(await c.orderCount()).toString()}`);
}

main().catch((e) => fail('skrip e2e', e));
