const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("CurrencyExchange - Atomicity Tests", function () {
  let deployer, user, stable, mockETH, exchange, oracle;

  beforeEach(async function () {
    [deployer, user] = await ethers.getSigners();

    const MockERC20 = await ethers.getContractFactory("MockERC20");
    stable = await MockERC20.deploy("LUMSCoin", "LMC", ethers.utils.parseEther("1000000"));
    mockETH = await MockERC20.deploy("MockETH", "ETH", ethers.utils.parseEther("1000000"));

    const Exchange = await ethers.getContractFactory("CurrencyExchange");
    exchange = await Exchange.deploy(stable.address);

    const Oracle = await ethers.getContractFactory("MockV3Aggregator");
    oracle = await Oracle.deploy(8, "424371220000");
    await exchange.addCurrency("ETH", mockETH.address, oracle.address);

    await stable.transfer(exchange.address, ethers.utils.parseEther("500000"));
    await mockETH.transfer(exchange.address, ethers.utils.parseEther("500000"));

    await stable.transfer(user.address, ethers.utils.parseEther("1000"));
    await mockETH.transfer(user.address, ethers.utils.parseEther("10"));
  });

  it("should revert completely if swap fails (no partial balance changes)", async function () {
    const hugeAmt = ethers.utils.parseEther("200"); // would require >500k LMC
    await mockETH.connect(user).approve(exchange.address, hugeAmt);

    const beforeStable = await stable.balanceOf(user.address);
    const beforeETH = await mockETH.balanceOf(user.address);

    await expect(
  exchange.connect(user).swapCurrencyToStable("ETH", hugeAmt)
).to.be.reverted;

    const afterStable = await stable.balanceOf(user.address);
    const afterETH = await mockETH.balanceOf(user.address);

    expect(afterStable).to.eq(beforeStable);
    expect(afterETH).to.eq(beforeETH);
  });

  it("should execute fully if conditions are valid", async function () {
    const amtIn = ethers.utils.parseEther("1");
    await mockETH.connect(user).approve(exchange.address, amtIn);

    await expect(exchange.connect(user).swapCurrencyToStable("ETH", amtIn))
      .to.emit(exchange, "Swap");
  });
});