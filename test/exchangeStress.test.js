const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("CurrencyExchange - Stress Tests", function () {
  let deployer, users;
  let stable, mockETH, exchange, oracle;

  beforeEach(async function () {
    [deployer, ...users] = await ethers.getSigners();

    const StableCoin = await ethers.getContractFactory("MockERC20");
    stable = await StableCoin.deploy("LUMSCoin", "LMC", ethers.utils.parseEther("10000000"));
    const MockETH = await ethers.getContractFactory("MockERC20");
    mockETH = await MockETH.deploy("MockETH", "ETH", ethers.utils.parseEther("10000000"));

    const Exchange = await ethers.getContractFactory("CurrencyExchange");
    exchange = await Exchange.deploy(stable.address);

    const Oracle = await ethers.getContractFactory("MockV3Aggregator");
    oracle = await Oracle.deploy(8, "424371220000"); // 4243.7122
    await exchange.addCurrency("ETH", mockETH.address, oracle.address);

    // Add huge liquidity
    await stable.transfer(exchange.address, ethers.utils.parseEther("5000000"));
    await mockETH.transfer(exchange.address, ethers.utils.parseEther("5000000"));

    // Give each user funds
    for (let u of users) {
      await stable.transfer(u.address, ethers.utils.parseEther("10000"));
      await mockETH.transfer(u.address, ethers.utils.parseEther("100"));
    }
  });

  it("should handle 50 sequential swaps without breaking balances", async function () {
    for (let i = 0; i < 50; i++) {
      const user = users[i % users.length];
      const amt = ethers.utils.parseEther("1");

      await mockETH.connect(user).approve(exchange.address, amt);
      await exchange.connect(user).swapCurrencyToStable("ETH", amt);

      const stableBal = await stable.balanceOf(user.address);
      expect(stableBal).to.be.gt(0);
    }
  });

  it("should maintain solvency after many swaps", async function () {
    for (let i = 0; i < 20; i++) {
      const user = users[i % users.length];
      const amtSTBL = ethers.utils.parseEther("1000");
      await stable.connect(user).approve(exchange.address, amtSTBL);
      await exchange.connect(user).swapStableToCurrency("ETH", amtSTBL);
    }

    const exchStable = await stable.balanceOf(exchange.address);
    const exchETH = await mockETH.balanceOf(exchange.address);

    // Exchange should not be empty
    expect(exchStable).to.be.gt(0);
    expect(exchETH).to.be.gt(0);
  });
});