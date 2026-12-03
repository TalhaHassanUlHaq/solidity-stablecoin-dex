

// SPDX-License-Identifier: MIT
// File: scripts/testSwaps.js


const { ethers } = require("hardhat");
require("dotenv").config();



async function main() {
  // ==========================================================
  // 1. Setup and Contract Connections
  // ==========================================================
  const [deployer] = await ethers.getSigners();
  console.log("👤 Active Signer:", deployer.address);

  // TODO:
  // - Load contract addresses from your .env file:
  //   STABLE_ADDR, MOCKETH_ADDR, EXCHANGE_ADDR, ETH_USD_ORACLE
  // - Connect to deployed contracts using ethers.getContractAt():
  //   MockERC20 for stable and ETH tokens, CurrencyExchange for exchange.
  // - Print all contract addresses for confirmation.
  const {STABLE_ADDR, MOCKETH_ADDR, EXCHANGE_ADDR,ETH_USD_ORACLE} = process.env;

  if (!STABLE_ADDR || !MOCKETH_ADDR || !EXCHANGE_ADDR || !ETH_USD_ORACLE) {
    throw new Error("Missing one or more required .env addresses.");
  }

  const stable = await ethers.getContractAt("StableCoin", STABLE_ADDR);
  const mockEth = await ethers.getContractAt("MockERC20", MOCKETH_ADDR);
  const exchange = await ethers.getContractAt("CurrencyExchange", EXCHANGE_ADDR);

  console.log("StableCoin (LMC):", STABLE_ADDR);
  console.log("MockETH:", MOCKETH_ADDR);
  console.log("CurrencyExchange:", EXCHANGE_ADDR);
  console.log("ETH/USD Oracle:", ETH_USD_ORACLE);



  // ==========================================================
  // 2. Fetch Initial Balances
  // ==========================================================
  // TODO:
  // - Retrieve user and exchange balances for both StableCoin (LMC) and MockETH.
  // - Use ethers.utils.formatEther() to print values in readable format.
  // - Display them in a neat “Before Swap” section.
  const userStableBefore = await stable.balanceOf(deployer.address);
  const userEthBefore = await mockEth.balanceOf(deployer.address);
  const exchStableBefore = await stable.balanceOf(EXCHANGE_ADDR);
  const exchEthBefore = await mockEth.balanceOf(EXCHANGE_ADDR);

  console.log("===== Before Swaps =====");
  console.log("User Stable:", formatEther(userStableBefore));
  console.log("User ETH:", formatEther(userEthBefore));
  console.log("Exchange Stable:", formatEther(exchStableBefore));
  console.log("Exchange ETH:", formatEther(exchEthBefore));
  console.log("========================");

  // ==========================================================
  // 3. Add Additional StableCoin Liquidity
  // ==========================================================
  // TODO:
  // - Define a liquidity amount (e.g., 300,000 LMC)
  // - Approve the exchange contract to spend that amount
  // - Call exchange.addLiquidityStable(amount)
  // - Wait for the transaction to confirm
  // - Log a success message
  const EXTRA_LIQ = parseEther("300000");
  console.log("Approving extra stable liquidity:", formatEther(EXTRA_LIQ));
  let tx = await stable.approve(EXCHANGE_ADDR, EXTRA_LIQ);
  await tx.wait();
  tx = await exchange.addLiquidityStable(EXTRA_LIQ);
  await tx.wait();
  console.log("Added liquidity");

  // ==========================================================
  // 4. Perform a Small Swap (ETH → LMC)
  // ==========================================================
  // TODO:
  // - Define a small ETH amount for swap (e.g., 0.01)
  // - Approve the exchange contract to spend ETH
  // - Call exchange.swapCurrencyToStable("ETH", amount)
  // - Wait for the transaction
  // - Print a success confirmation message
  const SWAP_ETH_AMOUNT = parseEther("0.01");
  console.log("Approving ETH for swap:", formatEther(SWAP_ETH_AMOUNT));
  tx = await mockEth.approve(EXCHANGE_ADDR, SWAP_ETH_AMOUNT);
  await tx.wait();
  tx = await exchange.swapCurrencyToStable("ETH", SWAP_ETH_AMOUNT);
  await tx.wait();
  console.log("Swap ETH -> LMC complete!");

  // ==========================================================
  // 5. Fetch and Print Balances After Swaps
  // ==========================================================
  // TODO:
  // - Retrieve and print updated user and exchange balances
  // - Compare values before and after to verify swap impact
  // - Use ethers.utils.formatEther() for formatting
  // - Display them in an “After Swap” summary table
  const userStableAfter = await stable.balanceOf(deployer.address);
  const userEthAfter = await mockEth.balanceOf(deployer.address);
  const exchStableAfter = await stable.balanceOf(EXCHANGE_ADDR);
  const exchEthAfter = await mockEth.balanceOf(EXCHANGE_ADDR);

  console.log("===== After Swaps =====");
  console.log("User Stable:", formatEther(userStableAfter));
  console.log("User ETH:", formatEther(userEthAfter));
  console.log("Exchange Stable:", formatEther(exchStableAfter));
  console.log("Exchange ETH:", formatEther(exchEthAfter));
  console.log("=======================");

  // ==========================================================
  // 6. Optional — Oracle Debug
  // ==========================================================
  try {
    const decimals = await oracle.decimals();
    const [, price] = await oracle.latestRoundData();
    console.log("Oracle ETH/USD:", Number(price) / 10 ** Number(decimals));
  } catch {
    console.log("Oracle fetch failed (optional step).");
  }

  console.log(" Swap Test Completed Successfully!");
}

// ==========================================================
// Error Handling
// ==========================================================
main().catch((error) => {
  console.error("❌ Test Swaps Script Failed:", error);
  process.exitCode = 1;
});