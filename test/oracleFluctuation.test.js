const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("Oracle Fluctuation Simulation", function () {
  let stable, mockETH, exchange, oracle, deployer, user;

  beforeEach(async () => {
    [deployer, user] = await ethers.getSigners();

    const Stable = await ethers.getContractFactory("MockERC20");
    stable = await Stable.deploy(
      "LUMSCoin",
      "LMC",
      ethers.utils.parseEther("1000000")
    );

    const MockETH = await ethers.getContractFactory("MockERC20");
    mockETH = await MockETH.deploy(
      "MockETH",
      "ETH",
      ethers.utils.parseEther("1000000")
    );

    const Exchange = await ethers.getContractFactory("CurrencyExchange");
    exchange = await Exchange.deploy(stable.address);

    const Oracle = await ethers.getContractFactory("MockV3Aggregator");
    oracle = await Oracle.deploy(8, "424371220000"); // 4243.7122

    await exchange.addCurrency("ETH", mockETH.address, oracle.address);
    await stable.transfer(exchange.address, ethers.utils.parseEther("500000"));
    await mockETH.transfer(exchange.address, ethers.utils.parseEther("500000"));
    await stable.transfer(user.address, ethers.utils.parseEther("1000"));
    await mockETH.transfer(user.address, ethers.utils.parseEther("10"));
  });

  it("should give different swap outputs when price changes", async function () {
    const amtIn = ethers.utils.parseEther("1");
    await mockETH.connect(user).approve(exchange.address, amtIn);

    // Swap at original price
    await exchange.connect(user).swapCurrencyToStable("ETH", amtIn);
    const stableAfter1 = await stable.balanceOf(user.address);

    // Change oracle price (simulate ETH crash)
    // Change oracle price (simulate ETH crash)
    await oracle.updateAnswer("200000000000"); // 2000 USD

    // Reapprove before the second swap
    await mockETH.connect(user).approve(exchange.address, amtIn);

    await exchange.connect(user).swapCurrencyToStable("ETH", amtIn);
    const stableAfter2 = await stable.balanceOf(user.address);

    expect(stableAfter2.sub(stableAfter1)).to.be.lt(
      ethers.utils.parseEther("4243")
    );
  });
});
