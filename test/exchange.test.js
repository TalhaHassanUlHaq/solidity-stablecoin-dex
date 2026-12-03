const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("Student CurrencyExchange Assignment", function () {
  let deployer, user;
  let stable, mockETH, exchange, oracle;

  beforeEach(async function () {
    [deployer, user] = await ethers.getSigners();

    // === Deploy MockERC20 as Stable ===
    const MockERC20 = await ethers.getContractFactory("MockERC20");
    stable = await MockERC20.deploy(
      "LUMSCoin",
      "LMC",
      ethers.utils.parseEther("1000000")
    );

    // === Deploy MockERC20 as ETH ===
    mockETH = await MockERC20.deploy(
      "MockETH",
      "ETH",
      ethers.utils.parseEther("1000000")
    );

    // === Deploy Exchange ===
    const Exchange = await ethers.getContractFactory("CurrencyExchange");
    exchange = await Exchange.deploy(stable.address);

    // === Mock Oracle ===
    const Oracle = await ethers.getContractFactory("MockV3Aggregator");
    oracle = await Oracle.deploy(8, "424371220000"); // 4243.7122

    // Register ETH in exchange
    await exchange.addCurrency("ETH", mockETH.address, oracle.address);

    // Provide liquidity
    await stable.transfer(exchange.address, ethers.utils.parseEther("500000"));
    await mockETH.transfer(exchange.address, ethers.utils.parseEther("500000"));

    // Give user funds
    await stable.transfer(user.address, ethers.utils.parseEther("1000"));
    await mockETH.transfer(user.address, ethers.utils.parseEther("10"));
  });

  it("should allow adding liquidity (LMC)", async function () {
    await stable.connect(user).approve(exchange.address, ethers.utils.parseEther("100"));
    await expect(exchange.connect(user).addLiquidityStable(ethers.utils.parseEther("100")))
      .to.emit(exchange, "LiquidityAdded")
      .withArgs(user.address, "LMC", ethers.utils.parseEther("100"));
  });

  it("should allow adding liquidity (ETH token)", async function () {
    await mockETH.connect(user).approve(exchange.address, ethers.utils.parseEther("5"));
    await expect(exchange.connect(user).addLiquidity("ETH", ethers.utils.parseEther("5")))
      .to.emit(exchange, "LiquidityAdded")
      .withArgs(user.address, "ETH", ethers.utils.parseEther("5"));
  });

  it("should swap ETH → LMC correctly", async function () {
    const amtIn = ethers.utils.parseEther("1");
    await mockETH.connect(user).approve(exchange.address, amtIn);

    await expect(exchange.connect(user).swapCurrencyToStable("ETH", amtIn))
      .to.emit(exchange, "Swap");

    const userStable = await stable.balanceOf(user.address);
    expect(userStable).to.be.gt(ethers.utils.parseEther("1000"));
  });

  it("should swap LMC → ETH correctly", async function () {
    const amtIn = ethers.utils.parseEther("1000");
    await stable.connect(user).approve(exchange.address, amtIn);

    await expect(exchange.connect(user).swapStableToCurrency("ETH", amtIn))
      .to.emit(exchange, "Swap");

    const userETH = await mockETH.balanceOf(user.address);
    expect(userETH).to.be.gt(ethers.utils.parseEther("10"));
  });

  it("should revert if insufficient liquidity", async function () {
    const hugeAmt = ethers.utils.parseEther("200"); // requires ~848k LMC > 500k liquidity
    await mockETH.connect(user).approve(exchange.address, hugeAmt);

    await expect(
  exchange.connect(user).swapCurrencyToStable("ETH", hugeAmt)
).to.be.reverted;
  });
});