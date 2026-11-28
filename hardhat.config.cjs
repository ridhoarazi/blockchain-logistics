require('@nomicfoundation/hardhat-ethers');

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: '0.8.24',
    settings: {
      optimizer: { enabled: true, runs: 200 },
    },
  },
  networks: {
    hardhat: {
      chainId: 31337,
    },
    localhost: {
      url: 'http://127.0.0.1:8545',
      chainId: 31337,
    },
    // Sepolia hanya dipakai setelah integrasi lokal berhasil.
    // Private key TIDAK ditulis di file ini; gunakan env SEPOLIA_RPC_URL / SEPOLIA_PRIVATE_KEY
    // (lihat .env.example) dan jangan pernah commit nilai aslinya.
    ...(process.env.SEPOLIA_RPC_URL
      ? {
          sepolia: {
            url: process.env.SEPOLIA_RPC_URL,
            accounts: process.env.SEPOLIA_PRIVATE_KEY ? [process.env.SEPOLIA_PRIVATE_KEY] : [],
          },
        }
      : {}),
  },
};
