// SPDX-License-Identifier: MIT
// File: scripts/deployExchange.js



const hre = require("hardhat");
const { ethers } = hre;
require("dotenv").config();



async function main() {
  // ==========================================================
  // 1. Setup
  // ==========================================================
  const [deployer] = await ethers.getSigners();
  console.log("Deployer Address:", deployer.address);

 
  const INITIAL_SUPPLY = parseEther("1000000"); 
  const EXTRA_MINT = parseEther("1000000");     
  const LIQUIDITY = parseEther("500000");       

  // ==========================================================
  // 2. Deploy StableCoin (LUMSCoin)
  // ==========================================================
  // TODO:
  // - Get the contract factory for StableCoin
  // - Deploy the contract with an initial supply (e.g., 1,000,000 tokens)
  // - Wait for deployment and print its address
  // Example: "StableCoin deployed at: 0x1234..."
  const StableCoin = await ethers.getContractFactory("StableCoin");
  const stableCoin = await StableCoin.deploy(INITIAL_SUPPLY);
  if (stableCoin.waitForDeployment) {
    await stableCoin.waitForDeployment();
  } else {
    await stableCoin.deployed();
  }
  const stableAddress = await getAddressOf(stableCoin);
  console.log("StableCoin deployed at:", stableAddress);

  // ==========================================================
  // 3. Deploy MockETH
  // ==========================================================
  // TODO:
  // - Deploy a mock ERC20 token named "Mock ETH" with symbol "ETH"
  // - Use the same initial supply value as the stablecoin
  // - Wait for deployment and print address
  const MockERC20 = await ethers.getContractFactory("MockERC20");
  const mockETH = await MockERC20.deploy("Mock ETH", "ETH", INITIAL_SUPPLY);
  if (mockETH.waitForDeployment) {
    await mockETH.waitForDeployment();
  } else {
    await mockETH.deployed();
  }
  const mockETHAddress = await getAddressOf(mockETH);
  console.log("MockETH deployed at:", mockETHAddress);

  // ==========================================================
  // 4. Deploy CurrencyExchange
  // ==========================================================
  // TODO:
  // - Get the contract factory for CurrencyExchange
  // - Deploy the contract, passing in the address of your stablecoin
  // - Wait for deployment and log its address
  const CurrencyExchange = await ethers.getContractFactory("CurrencyExchange");
  const exchange = await CurrencyExchange.deploy(stableAddress);
  if (exchange.waitForDeployment) {
    await exchange.waitForDeployment();
  } else {
    await exchange.deployed();
  }
  const exchangeAddress = await getAddressOf(exchange);
  console.log("CurrencyExchange deployed at:", exchangeAddress);

  // ==========================================================
  // 5. Register ETH with Chainlink Oracle
  // ==========================================================
  // TODO:
  // - Use the Chainlink ETH/USD oracle address for Sepolia
  //   (Address: 0x694AA1769357215DE4FAC081bf1f309aDC325306)
  // - Call `addCurrency("ETH", mockETH.address, ORACLE_ADDRESS)`
  // - Wait for confirmation and print message
  let oracleAddress;
  if (hre.network.name === "sepolia") {
    oracleAddress = "0x694AA1769357215DE4FAC081bf1f309aDC325306";
    console.log("Using Sepolia ETH/USD oracle:", oracleAddress);
  } else {
    console.log(" Local network detected, deploying MockV3Aggregator...");
    const MockV3Aggregator = await ethers.getContractFactory("MockV3Aggregator");
    // decimals=8, price=3000 * 10^8
    const mockOracle = await MockV3Aggregator.deploy(8, 3000n * 10n ** 8n);
    if (mockOracle.waitForDeployment) {
      await mockOracle.waitForDeployment();
    } else {
      await mockOracle.deployed();
    }
    oracleAddress = await getAddressOf(mockOracle);
    console.log("MockV3Aggregator deployed at:", oracleAddress);
  }
  const txAdd = await exchange.addCurrency("ETH", mockETHAddress, oracleAddress);
  await txAdd.wait();
  console.log(" Registered ETH with oracle.");

  // ==========================================================
  // 6. Mint Additional Tokens for Deployer
  // ==========================================================
  // TODO:
  // - Mint extra tokens for the deployer for testing & liquidity
  // - Mint both stablecoin (LMC) and MockETH (e.g., 1,000,000 each)
  // - Wait for transactions and print balances
  const mintStableTx = await stableCoin.mint(deployer.address, EXTRA_MINT);
  await mintStableTx.wait();
  console.log(" Minted extra LMC to deployer:", formatEther(EXTRA_MINT));

  try {
    const mintEthTx = await mockETH.mint(deployer.address, EXTRA_MINT);
    await mintEthTx.wait();
    console.log("Minted extra MockETH to deployer:", formatEther(EXTRA_MINT));
  } catch {
    console.log(" MockERC20.mint not available. Skipping extra MockETH mint.");
  }

  const deployerStableBal = await stableCoin.balanceOf(deployer.address);
  const deployerEthBal = await mockETH.balanceOf(deployer.address);
  console.log(" Deployer LMC balance:", formatEther(deployerStableBal));
  console.log(" Deployer MockETH balance:", formatEther(deployerEthBal));

  // ==========================================================
  // 7. Approve and Add Liquidity
  // ==========================================================
  // TODO:
  // - Approve the exchange contract to spend tokens on deployer’s behalf
  // - Add liquidity for both StableCoin and MockETH
  // - Suggested liquidity amount: 500,000 each
  // - Wait for transactions and confirm successful addition
  const approveStableTx = await stableCoin.approve(exchangeAddress, LIQUIDITY);
  await approveStableTx.wait();
  const approveEthTx = await mockETH.approve(exchangeAddress, LIQUIDITY);
  await approveEthTx.wait();
  console.log(" Approved exchange to spend LMC and MockETH.");

  const addLmcTx = await exchange.addLiquidityStable(LIQUIDITY);
  await addLmcTx.wait();
  const addEthTx = await exchange.addLiquidity("ETH", LIQUIDITY);
  await addEthTx.wait();
  console.log(" Added liquidity - LMC and ETH:", formatEther(LIQUIDITY));

  // ==========================================================
  // 8. Print Final Balances
  // ==========================================================
  // TODO:
  // - Fetch and log the exchange contract’s StableCoin and ETH balances
  // - Verify they match the added liquidity amounts
  const exchStableBal = await stableCoin.balanceOf(exchangeAddress);
  const exchEthBal = await mockETH.balanceOf(exchangeAddress);
  console.log(" Exchange LMC reserve (token balance):", formatEther(exchStableBal));
  console.log(" Exchange ETH reserve (token balance):", formatEther(exchEthBal));

  console.log(" Deployment Completed Successfully!");
}

main().catch((error) => {
  console.error("❌ Deployment Failed:", error);
  process.exitCode = 1;
});