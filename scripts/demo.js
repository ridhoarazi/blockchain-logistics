import hre from 'hardhat';
import fs from 'node:fs';

const { ethers } = hre;

async function main() {
  // Baca alamat kontrak hasil deploy
  if (!fs.existsSync('deployment.json')) {
    console.error('deployment.json tidak ditemukan. Jalankan `npm run deploy:local` dulu.');
    process.exit(1);
  }
  const { address } = JSON.parse(fs.readFileSync('deployment.json', 'utf8'));

  // Ambil signers: [admin, seller, warehouse, courier, buyer]
  const [admin, seller, warehouse, courier, buyer] = await ethers.getSigners();
  const c = await ethers.getContractAt('Logistics', address);

  // 1) Admin set role untuk seller, warehouse, courier
  console.log('Setting roles...');
  await (await c.connect(admin).setRoles(seller.address, true, false, false)).wait();
  await (await c.connect(admin).setRoles(warehouse.address, false, true, false)).wait();
  await (await c.connect(admin).setRoles(courier.address, false, false, true)).wait();

  // 2) Buyer membuat order (buy) dengan 0.01 ETH escrow
  console.log('Buyer membuat order...');
  const txBuy = await c.connect(buyer).buy(seller.address, warehouse.address, courier.address, {
    value: ethers.parseEther('0.01'),
  });
  await txBuy.wait();
  const id = 1n;

  // Helper hash
  const hash = (s) => ethers.id(s);

  // 3) Seller accept
  console.log('Seller accept...');
  await (await c.connect(seller).accept(id)).wait();

  // 4) Warehouse pack + evidence
  console.log('Warehouse pack...');
  await (await c.connect(warehouse).pack(id, hash('packing-evidence-demo'))).wait();

  // 5) Courier ship
  console.log('Courier ship...');
  await (await c.connect(courier).ship(id, hash('pickup-evidence-demo'))).wait();

  // 6) Courier deliver
  console.log('Courier deliver...');
  await (await c.connect(courier).deliver(id, hash('delivery-evidence-demo'))).wait();

  // 7) Buyer/Receiver confirm (escrow cair ke seller)
  console.log('Buyer confirm (escrow release)...');
  await (await c.connect(buyer).confirm(id)).wait();

  // Verifikasi
  const order = await c.orders(id);
  console.log('--- RESULT ---');
  console.log('Order ID:', id.toString());
  console.log('Status:', Number(order.status), '(6 = Completed)');
  console.log('Buyer:', order.buyer);
  console.log('Seller:', order.seller);
  console.log('Warehouse:', order.warehouse);
  console.log('Courier:', order.courier);
  console.log('Amount (wei):', order.amount.toString());
  console.log('Evidence Hash:', order.evidenceHash);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});