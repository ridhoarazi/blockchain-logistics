import hre from 'hardhat';
import fs from 'node:fs';

const { ethers } = hre;

async function main() {
  const contract = await ethers.deployContract('Logistics');
  await contract.waitForDeployment();
  const address = await contract.getAddress();
  const deployInfo = {
    address,
    network: hre.network.name,
    chainId: hre.network.config.chainId,
    deployer: (await ethers.getSigners())[0].address,
    timestamp: new Date().toISOString(),
  };
  fs.writeFileSync('deployment.json', JSON.stringify(deployInfo, null, 2));
  console.log('Logistics deployed:', address);
  console.log('Network:', hre.network.name);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});