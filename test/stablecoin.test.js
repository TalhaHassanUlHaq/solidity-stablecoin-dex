const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("Student StableCoin Implementation", function () {
  let deployer, user, stable;

  beforeEach(async function () {
    [deployer, user] = await ethers.getSigners();

    const StableCoin = await ethers.getContractFactory("StableCoin");
    stable = await StableCoin.deploy(1000000); // constructor takes only initial supply
  });

  it("should have correct name and symbol", async function () {
    expect(await stable.name()).to.equal("LUMSCoin");
    expect(await stable.symbol()).to.equal("LMC");
  });

  it("should mint only by owner", async function () {
    await stable.mint(deployer.address, 1000);
    expect(await stable.totalSupply()).to.be.gt(1000000);
    await expect(stable.connect(user).mint(user.address, 1000)).to.be.revertedWith("Not owner");
  });

  it("should burn correctly", async function () {
    const supplyBefore = await stable.totalSupply();
    await stable.burn(1000);
    expect(await stable.totalSupply()).to.eq(supplyBefore.sub(1000));
  });

  it("should handle transfers", async function () {
    await stable.transfer(user.address, 1000);
    expect(await stable.balanceOf(user.address)).to.eq(1000);
  });

  it("should handle allowances and transferFrom", async function () {
    await stable.approve(user.address, 500);
    await stable.connect(user).transferFrom(deployer.address, user.address, 500);
    expect(await stable.balanceOf(user.address)).to.eq(500);
  });
});