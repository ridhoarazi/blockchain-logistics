import hre from 'hardhat';
import fs from 'node:fs';

const { ethers } = hre;

const STAGES = ['Paid', 'Accepted', 'Packed', 'InTransit', 'Delivered'];

async function main() {
  if (!fs.existsSync('deployment.json')) {
    console.error('deployment.json tidak ditemukan. Jalankan `npm run deploy:local` dulu.');
    process.exit(1);
  }
  const { address } = JSON.parse(fs.readFileSync('deployment.json', 'utf8'));
  const [admin, seller, warehouse, courier, buyer] = await ethers.getSigners();
  const c = await ethers.getContractAt('Logistics', address);

  // Pastikan role ada (idempotent)
  await (await c.connect(admin).setRoles(seller.address, true, false, false)).wait();
  await (await c.connect(admin).setRoles(warehouse.address, false, true, false)).wait();
  await (await c.connect(admin).setRoles(courier.address, false, false, true)).wait();

  const hash = (s) => ethers.id(s);

  for (const stage of STAGES) {
    const tx = await c.connect(buyer).buy(seller.address, warehouse.address, courier.address, {
      value: ethers.parseEther('0.01'),
    });
    await tx.wait();
    const id = await c.orderCount();

    if (stage !== 'Paid') await (await c.connect(seller).accept(id)).wait();
    if (stage === 'Packed' || stage === 'InTransit' || stage === 'Delivered') {
      await (await c.connect(warehouse).pack(id, hash(`pack-${id}`))).wait();
    }
    if (stage === 'InTransit' || stage === 'Delivered') {
      await (await c.connect(courier).ship(id, hash(`ship-${id}`))).wait();
    }
    if (stage === 'Delivered') {
      await (await c.connect(courier).deliver(id, hash(`deliver-${id}`))).wait();
    }

    const order = await c.orders(id);
    console.log(`Order #${id} → status ${Number(order.status)} (${stage})`);
  }

  console.log('Total order:', (await c.orderCount()).toString());
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
