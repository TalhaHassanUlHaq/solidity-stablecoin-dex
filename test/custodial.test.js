const { expect } = require("chai");
const { ethers } = require("hardhat");

const TEST_MARKS = {
  "Test 1.1": 2,
  "Test 1.2": 3,
  "Test 1.3": 4,
  "Test 1.4": 1,
  "Test 2.1": 3,
  "Test 2.2": 6,
  "Test 3.1": 3,
  "Test 3.2": 6,
  "Test 4.1": 10,
  "Test 4.2": 10,
  "Test 5.1": 10,
  "Test 5.2": 10,
  "Test 5.3": 5,
  "Test 5.4": 6,
  "Test 5.5": 5,
};

let totalMarks = Object.values(TEST_MARKS).reduce((a, b) => a + b, 0);
let earnedMarks = 0;
let passedTests = [];
let failedTests = [];

function getTestName(testTitle) {
  const match = testTitle.match(/Test \d+\.\d+/);
  return match ? match[0] : null;
}

function displayMarks(testName, passed) {
  const marks = TEST_MARKS[testName] || 0;
  
  if (passed) {
    earnedMarks += marks;
    passedTests.push({ name: testName, marks: marks });
    console.log(`✅ ${testName}: +${marks} marks (Total: ${earnedMarks}/${totalMarks})`);
  } else {
    failedTests.push({ name: testName, marks: marks });
    console.log(`❌ ${testName}: 0/${marks} marks (Total: ${earnedMarks}/${totalMarks})`);
  }
}


function displayFinalResults() {
  console.log("\n" + "=".repeat(60));
  console.log("FINAL TEST RESULTS");
  console.log("=".repeat(60));
  console.log(`Passed Tests: ${passedTests.length}`);
  console.log(`Failed Tests: ${failedTests.length}`);
  console.log(`Total Marks: ${earnedMarks}/${totalMarks}`);
  
  if (failedTests.length > 0) {
    console.log("\nFailed Tests:");
    failedTests.forEach(test => {
      console.log(`   - ${test.name}: 0/${test.marks} marks`);
    });
  }
  
  console.log("\nPassed Tests:");
  passedTests.forEach(test => {
    console.log(`   - ${test.name}: ${test.marks}/${test.marks} marks`);
  });
  
  console.log("=".repeat(60));
}

describe("---- Custodial Exchange System ---- \n\n", function () {
  let deployer, admin, issuer1, issuer2, customer1, customer2;
  let exchangeWallet1, exchangeWallet2, exchangeWallet3;
  let customerExternalWallet1, customerExternalWallet2;
  let custodialExchange, stableCoin, userToken1, userToken2;
  let oracle1, oracle2;

  const deployerKYC = "John Doe|12345-6789012-3|john.doe@email.com|+92-300-1234567|secret-string-1";
  const issuer1KYC = "Alice Smith|23456-7890123-4|alice.smith@company.com|+92-301-2345678|secret-string-2";
  const issuer2KYC = "Bob Johnson|34567-8901234-5|bob.johnson@finance.com|+92-302-3456789|secret-string-3";
  const customer1KYC = "Sarah Wilson|45678-9012345-6|sarah.wilson@email.com|+92-303-4567890|secret-string-4";
  const customer2KYC = "Mike Brown|56789-0123456-7|mike.brown@email.com|+92-304-5678901|secret-string-5";

  beforeEach(async function () {
    [deployer, admin, issuer1, issuer2, customer1, customer2, exchangeWallet1, exchangeWallet2, exchangeWallet3, customerExternalWallet1, customerExternalWallet2] = await ethers.getSigners();

    const StableCoin = await ethers.getContractFactory("StableCoin");
    stableCoin = await StableCoin.deploy(ethers.utils.parseEther("1000000"));

    const CustodialExchange = await ethers.getContractFactory("CustodialExchange");
    custodialExchange = await CustodialExchange.deploy(stableCoin.address);

    // Give admin some tokens for liquidity testing
    await stableCoin.connect(deployer).transfer(admin.address, ethers.utils.parseEther("50000"));

    // Exchange creates wallets that IT controls (not users)
    await custodialExchange.connect(deployer).createExchangeWallet(exchangeWallet1.address);
    await custodialExchange.connect(deployer).createExchangeWallet(exchangeWallet2.address);
    await custodialExchange.connect(deployer).createExchangeWallet(exchangeWallet3.address);

    const Oracle = await ethers.getContractFactory("MockV3Aggregator");
    oracle1 = await Oracle.deploy(8, "100000000000"); // $1000 USD
    oracle2 = await Oracle.deploy(8, "200000000000");

    userToken1 = await StableCoin.connect(issuer1).deploy(ethers.utils.parseEther("100000"));
    userToken2 = await StableCoin.connect(issuer2).deploy(ethers.utils.parseEther("100000"));

    // Simulate customers having tokens in their own wallets initially
    await userToken1.connect(issuer1).transfer(customerExternalWallet1.address, ethers.utils.parseEther("1000"));
    await userToken1.connect(issuer1).transfer(customerExternalWallet2.address, ethers.utils.parseEther("1000"));
    await userToken2.connect(issuer2).transfer(customerExternalWallet1.address, ethers.utils.parseEther("1000"));
    await userToken2.connect(issuer2).transfer(customerExternalWallet2.address, ethers.utils.parseEther("1000"));
  });

  describe("\n\nTest 1: Custodial Account Management\n", function () {
    it("Test 1.1: should create custodial account with KYC information string", async function () {
      try {
        await expect(custodialExchange.connect(customer1).createCustodialAccount(customer1KYC)).to.emit(custodialExchange, "CustodialAccountCreated")

        const [exists, isKycVerified, createdAt] = await custodialExchange.getAccountInfo(customer1.address);
      
        expect(exists).to.be.true;
        expect(isKycVerified).to.be.false;
        expect(createdAt).to.be.gt(0);
        
        displayMarks("Test 1.1", true);
      } catch (error) {
        displayMarks("Test 1.1", false);
        throw error;
      }
    });

    it("Test 1.2: should verify KYC with the same information string", async function () {
      try {
        await custodialExchange.connect(customer1).createCustodialAccount(customer1KYC);
        
        await expect(custodialExchange.connect(deployer).verifyKYC(customer1.address, customer1KYC)).to.emit(custodialExchange, "KYCVerified")

        const [exists, isKycVerified, createdAt] = await custodialExchange.getAccountInfo(customer1.address);
        
        expect(isKycVerified).to.be.true;
        
        displayMarks("Test 1.2", true);
      } catch (error) {
        displayMarks("Test 1.2", false);
        throw error;
      }
    });

    it("Test 1.3: should reject KYC verification with incorrect information", async function () {
      try {
        await custodialExchange.connect(customer1).createCustodialAccount(customer1KYC);
        
        const incorrectKYC = "Wrong Name|12345-6789012-3|wrong@email.com|+92-300-1234567";
        
        await expect(custodialExchange.connect(deployer).verifyKYC(customer1.address, incorrectKYC)).to.be.revertedWith("KYC information mismatch");
        
        displayMarks("Test 1.3", true);
      } catch (error) {
        displayMarks("Test 1.3", false);
        throw error;
      }
    });

    it("Test 1.4: should verify that users don't control their custodial wallets", async function () {
      try {
      await custodialExchange.connect(customer1).createCustodialAccount(customer1KYC);
      await custodialExchange.connect(deployer).verifyKYC(customer1.address, customer1KYC);

        // User cannot directly send transactions from exchange wallets because they don't have the private keys - only the exchange does
        expect(customer1.address).to.not.equal(exchangeWallet1.address);
        expect(customer1.address).to.not.equal(exchangeWallet2.address);
        expect(customer1.address).to.not.equal(exchangeWallet3.address);
        
        displayMarks("Test 1.4", true);
      } catch (error) {
        displayMarks("Test 1.4", false);
        throw error;
      }
    });
  });

  describe("\n\nTest 2: Stablecoin Registration in Custodial System\n", function () {
    it("Test 2.1: should auto-create custodial accounts for stablecoin issuers with KYC strings", async function () {
      try {
      await expect(custodialExchange.connect(issuer1).registerStablecoin(
        "I1USD", userToken1.address, oracle1.address, issuer1KYC
        )).to.emit(custodialExchange, "StablecoinRegistered").and.to.emit(custodialExchange, "CustodialAccountCreated")

        const [exists, isKycVerified] = await custodialExchange.getAccountInfo(issuer1.address);
      expect(exists).to.be.true;

        displayMarks("Test 2.1", true);
      } catch (error) {
        displayMarks("Test 2.1", false);
        throw error;
      }
    });

    it("Test 2.2: should verify registerStablecoin enables parent contract functionality", async function () {
      try {
        await custodialExchange.connect(issuer1).registerStablecoin("I1USD", userToken1.address, oracle1.address, issuer1KYC);
        
        await userToken1.connect(issuer1).approve(custodialExchange.address, ethers.utils.parseEther("1000"));
        await expect(custodialExchange.connect(issuer1).addLiquidity("I1USD", ethers.utils.parseEther("1000"))).to.not.be.reverted;
        
        await stableCoin.connect(deployer).approve(custodialExchange.address, ethers.utils.parseEther("100000"));
        await custodialExchange.connect(deployer).addLiquidityStable(ethers.utils.parseEther("100000"));
        
        await userToken1.connect(issuer1).approve(custodialExchange.address, ethers.utils.parseEther("10"));
        await expect(custodialExchange.connect(issuer1).swapCurrencyToStable("I1USD", ethers.utils.parseEther("10"))).to.not.be.reverted;
        
        displayMarks("Test 2.2", true);
      } catch (error) {
        displayMarks("Test 2.2", false);
        throw error;
      }
    });
  });

  describe("\n\nTest 3: KYC Validation and Security\n", function () {

    it("Test 3.1: should handle KYC information properly", async function () {
      try {
        const specialKYC = "José María|12345-6789012-3|jose.maria@email.com|+92-300-1234567|Address: 123 Main St, Karachi";
        
        await expect(custodialExchange.connect(customer1).createCustodialAccount(specialKYC)).to.emit(custodialExchange, "CustodialAccountCreated");
        
        await expect(custodialExchange.connect(deployer).verifyKYC(customer1.address, specialKYC)).to.emit(custodialExchange, "KYCVerified");
        
        displayMarks("Test 3.1", true);
      } catch (error) {
        displayMarks("Test 3.1", false);
        throw error;
      }
    });

    it("Test 3.2: should demonstrate KYC information privacy", async function () {
      try {
        await custodialExchange.connect(customer1).createCustodialAccount(customer1KYC);
        
        const storedKycHash = await custodialExchange.getKycHash(customer1.address);
        
        const expectedHash = ethers.utils.keccak256(ethers.utils.toUtf8Bytes(customer1KYC));
        
        expect(storedKycHash).to.equal(expectedHash);
        
        expect(storedKycHash).to.not.equal(customer1KYC);
        
        expect(storedKycHash).to.not.equal(ethers.constants.HashZero);
        
        displayMarks("Test 3.2", true);
      } catch (error) {
        displayMarks("Test 3.2", false);
        throw error;
      }
    });
  });

  describe("\n\nTest 4: Deposits and Withdrawals\n", function () {
    beforeEach(async function () {
      await custodialExchange.connect(customer1).createCustodialAccount(customer1KYC);
      await custodialExchange.connect(customer2).createCustodialAccount(customer2KYC);
      await custodialExchange.connect(deployer).verifyKYC(customer1.address, customer1KYC);
      await custodialExchange.connect(deployer).verifyKYC(customer2.address, customer2KYC);

      await custodialExchange.connect(issuer1).registerStablecoin("I1USD", userToken1.address, oracle1.address, issuer1KYC);
    });

    it("Test 4.1: should handle custodial deposits where exchange controls the receiving wallet", async function () {
      try {
        const depositAmount = ethers.utils.parseEther("100");
        
        const depositWalletId = await custodialExchange.getCurrencyWallet(customer1.address, "I1USD");
        const depositWalletAddress = await custodialExchange.getExchangeWalletAddress(depositWalletId);
      
        // console.log("BEFORE DEPOSIT:");
        // console.log(`Customer1 external wallet balance: ${ethers.utils.formatEther(await userToken1.balanceOf(customerExternalWallet1.address))} I1USD`);
        // console.log(`Customer1 custodial balance: ${ethers.utils.formatEther(await custodialExchange.getCustodialBalance(customer1.address, "I1USD"))} I1USD`);
        // console.log(`Exchange wallet ${depositWalletId} balance: ${ethers.utils.formatEther(await userToken1.balanceOf(depositWalletAddress))} I1USD`);
      
        // Customer's external wallet approves the EXCHANGE CONTRACT, not the custodial wallet
        await userToken1.connect(customerExternalWallet1).approve(custodialExchange.address, depositAmount);
      
        // Exchange executes deposit on behalf of customer
        await expect(custodialExchange.connect(customer1).requestDeposit("I1USD", depositAmount, customerExternalWallet1.address)).to.emit(custodialExchange, "CustodialDeposit").withArgs(customer1.address, "I1USD", depositAmount, customerExternalWallet1.address);

        // console.log("\nAFTER DEPOSIT:");
        // console.log(`Customer1 external wallet balance: ${ethers.utils.formatEther(await userToken1.balanceOf(customerExternalWallet1.address))} I1USD`);
        // console.log(`Customer1 custodial balance: ${ethers.utils.formatEther(await custodialExchange.getCustodialBalance(customer1.address, "I1USD"))} I1USD`);
        // console.log(`Exchange wallet ${depositWalletId} balance: ${ethers.utils.formatEther(await userToken1.balanceOf(depositWalletAddress))} I1USD`);

        expect(await custodialExchange.getCustodialBalance(customer1.address, "I1USD")).to.equal(depositAmount);
        
        const walletId = await custodialExchange.getCurrencyWallet(customer1.address, "I1USD");
        const custodialWalletAddress = await custodialExchange.getExchangeWalletAddress(walletId);
        expect(await userToken1.balanceOf(custodialWalletAddress)).to.equal(depositAmount);
        expect(await userToken1.balanceOf(customerExternalWallet1.address)).to.equal(ethers.utils.parseEther("900"));
        displayMarks("Test 4.1", true);
      } catch (error) {
        displayMarks("Test 4.1", false);
        throw error;
      }
    });

    it("Test 4.2: should handle custodial withdrawals where exchange controls the sending wallet", async function () {
      try {
        const depositAmount = ethers.utils.parseEther("100");
        const withdrawAmount = ethers.utils.parseEther("50");
        
        await userToken1.connect(customerExternalWallet1).approve(custodialExchange.address, depositAmount);
        await custodialExchange.connect(customer1).requestDeposit("I1USD", depositAmount, customerExternalWallet1.address);
        
        // Get the wallet that holds the customer's tokens
        const walletId = await custodialExchange.getCurrencyWallet(customer1.address, "I1USD");
        const custodialWalletAddress = await custodialExchange.getExchangeWalletAddress(walletId);
        
        // console.log("BEFORE WITHDRAWAL:");
        // console.log(`Customer1 custodial balance: ${ethers.utils.formatEther(await custodialExchange.getCustodialBalance(customer1.address, "I1USD"))} I1USD`);
        // console.log(`Customer1 external wallet balance: ${ethers.utils.formatEther(await userToken1.balanceOf(customerExternalWallet1.address))} I1USD`);
        // console.log(`Exchange wallet ${walletId} balance: ${ethers.utils.formatEther(await userToken1.balanceOf(custodialWalletAddress))} I1USD`);



        // The exchange contract needs to be able to transfer FROM the custodial wallet
        // In a real system, the exchange would use its private key to execute this
        await userToken1.connect(exchangeWallet1).approve(custodialExchange.address, withdrawAmount);
        
        // Customer requests withdrawal - exchange executes it
        await expect(custodialExchange.connect(customer1).requestWithdrawal("I1USD", withdrawAmount, customerExternalWallet1.address)).to.emit(custodialExchange, "CustodialWithdrawal");



        // console.log("\nAFTER WITHDRAWAL:");
        // console.log(`Customer1 custodial balance: ${ethers.utils.formatEther(await custodialExchange.getCustodialBalance(customer1.address, "I1USD"))} I1USD`);
        // console.log(`Customer1 external wallet balance: ${ethers.utils.formatEther(await userToken1.balanceOf(customerExternalWallet1.address))} I1USD`);
        // console.log(`Exchange wallet ${walletId} balance: ${ethers.utils.formatEther(await userToken1.balanceOf(custodialWalletAddress))} I1USD`);

        expect(await custodialExchange.getCustodialBalance(customer1.address, "I1USD")).to.equal(depositAmount.sub(withdrawAmount));
        expect(await userToken1.balanceOf(customerExternalWallet1.address)).to.equal(ethers.utils.parseEther("950"));
        expect(await userToken1.balanceOf(custodialWalletAddress)).to.equal(depositAmount.sub(withdrawAmount));
        
        displayMarks("Test 4.2", true);
      } catch (error) {
        displayMarks("Test 4.2", false);
        throw error;
      }
    });
  });

  describe("\n\nTest 5: Custodial Operations\n", function () {
    beforeEach(async function () {
      
      await custodialExchange.connect(customer1).createCustodialAccount(customer1KYC);
      await custodialExchange.connect(customer2).createCustodialAccount(customer2KYC);
      await custodialExchange.connect(deployer).verifyKYC(customer1.address, customer1KYC);
      await custodialExchange.connect(deployer).verifyKYC(customer2.address, customer2KYC);

      await custodialExchange.connect(issuer1).registerStablecoin("I1USD", userToken1.address, oracle1.address, issuer1KYC);
      await custodialExchange.connect(issuer2).registerStablecoin("I2EUR", userToken2.address, oracle2.address, issuer2KYC);

      const liquidityAmount = ethers.utils.parseEther("10000");
      await userToken1.connect(issuer1).approve(custodialExchange.address, liquidityAmount);
      await userToken2.connect(issuer2).approve(custodialExchange.address, liquidityAmount);
      await custodialExchange.connect(issuer1).addLiquidity("I1USD", liquidityAmount);
      await custodialExchange.connect(issuer2).addLiquidity("I2EUR", liquidityAmount);

      const depositAmount = ethers.utils.parseEther("500");
      
      // approve the exchange contract for deposits
      await userToken1.connect(customerExternalWallet1).approve(custodialExchange.address, depositAmount);
      await userToken2.connect(customerExternalWallet1).approve(custodialExchange.address, depositAmount);
      
      await custodialExchange.connect(customer1).requestDeposit("I1USD", depositAmount, customerExternalWallet1.address);
      await custodialExchange.connect(customer1).requestDeposit("I2EUR", depositAmount, customerExternalWallet1.address);
      
      // Approve the exchange to transfer from custodial wallets for trading
      await userToken1.connect(exchangeWallet1).approve(custodialExchange.address, ethers.utils.parseEther("10000"));
      await userToken2.connect(exchangeWallet1).approve(custodialExchange.address, ethers.utils.parseEther("10000"));
    });

    it("Test 5.1: should perform internal custodial transfers (no blockchain transactions)", async function () {
      try {
        const transferAmount = ethers.utils.parseEther("100");
      
        const customer1WalletId = await custodialExchange.getCurrencyWallet(customer1.address, "I1USD");
        const customer2WalletId = await custodialExchange.getCurrencyWallet(customer2.address, "I1USD");
        const customer1WalletAddress = await custodialExchange.getExchangeWalletAddress(customer1WalletId);
        const customer2WalletAddress = await custodialExchange.getExchangeWalletAddress(customer2WalletId);
        
        const initialCustomer1WalletBalance = await userToken1.balanceOf(customer1WalletAddress);
        const initialCustomer2WalletBalance = await userToken1.balanceOf(customer2WalletAddress);
        
        // console.log("BEFORE INTERNAL TRANSFER:");
        // console.log(`Customer1 I1USD balance: ${ethers.utils.formatEther(await custodialExchange.getCustodialBalance(customer1.address, "I1USD"))}`);
        // console.log(`Customer2 I1USD balance: ${ethers.utils.formatEther(await custodialExchange.getCustodialBalance(customer2.address, "I1USD"))}`);
        // console.log(`Customer1 assigned to wallet ${customer1WalletId} with physical balance: ${ethers.utils.formatEther(initialCustomer1WalletBalance)} I1USD`);
        // console.log(`Customer2 assigned to no wallet - physical balance: ${ethers.utils.formatEther(initialCustomer2WalletBalance)} I1USD`);

        // Pure accounting transfer - no blockchain transaction needed
        await expect(custodialExchange.connect(customer1).custodialTransfer(customer2.address, "I1USD", transferAmount)).to.emit(custodialExchange, "CustodialTransfer").withArgs(customer1.address, customer2.address, "I1USD", transferAmount);

        // console.log("AFTER INTERNAL TRANSFER:");
        // console.log(`Customer1 I1USD balance: ${ethers.utils.formatEther(await custodialExchange.getCustodialBalance(customer1.address, "I1USD"))}`);
        // console.log(`Customer2 I1USD balance: ${ethers.utils.formatEther(await custodialExchange.getCustodialBalance(customer2.address, "I1USD"))}`);
        ``
        // Get updated wallet assignments after the transfer
        const finalCustomer1WalletId = await custodialExchange.getCurrencyWallet(customer1.address, "I1USD");
        const finalCustomer2WalletId = await custodialExchange.getCurrencyWallet(customer2.address, "I1USD");
        const finalCustomer1WalletAddress = await custodialExchange.getExchangeWalletAddress(finalCustomer1WalletId);
        const finalCustomer2WalletAddress = await custodialExchange.getExchangeWalletAddress(finalCustomer2WalletId);
        
        // console.log(`Customer1 assigned to wallet ${finalCustomer1WalletId} with physical balance: ${ethers.utils.formatEther(await userToken1.balanceOf(finalCustomer1WalletAddress))} I1USD`);
        // console.log(`Customer2 assigned to wallet ${finalCustomer2WalletId} with physical balance: ${ethers.utils.formatEther(await userToken1.balanceOf(finalCustomer2WalletAddress))} I1USD`);

        expect(await custodialExchange.getCustodialBalance(customer1.address, "I1USD")).to.equal(ethers.utils.parseEther("400"));
        expect(await custodialExchange.getCustodialBalance(customer2.address, "I1USD")).to.equal(transferAmount);
          
        // Verify physical wallet balances DID NOT change (no blockchain transaction)
        // Both customers should now be in the same wallet (wallet 1) since that's where the tokens are
        expect(await userToken1.balanceOf(finalCustomer1WalletAddress)).to.equal(initialCustomer1WalletBalance);
        
        // Customer2 should now be assigned to the same wallet as Customer1 (where the tokens actually are)
        expect(finalCustomer2WalletId).to.equal(finalCustomer1WalletId);
        expect(await userToken1.balanceOf(finalCustomer2WalletAddress)).to.equal(initialCustomer1WalletBalance);
    
        displayMarks("Test 5.1", true);
      } catch (error) {
        displayMarks("Test 5.1", false);
        throw error;
      }
    });

    it("Test 5.2: should perform custodial trading (blockchain transactions)", async function () {
      try {
        const tradeAmount = ethers.utils.parseEther("200");
    
        const initialExchangeI1USDLiquidity = await custodialExchange.balanceOf("I1USD");
        const initialExchangeI2EURLiquidity = await custodialExchange.balanceOf("I2EUR");
        
        // console.log("BEFORE CUSTODIAL TRADE:");
        // console.log(`Customer1 I1USD: ${ethers.utils.formatEther(await custodialExchange.getCustodialBalance(customer1.address, "I1USD"))}`);
        // console.log(`Customer1 I2EUR: ${ethers.utils.formatEther(await custodialExchange.getCustodialBalance(customer1.address, "I2EUR"))}`);
        // console.log(`Exchange I1USD liquidity: ${ethers.utils.formatEther(initialExchangeI1USDLiquidity)}`);
        // console.log(`Exchange I2EUR liquidity: ${ethers.utils.formatEther(initialExchangeI2EURLiquidity)}`);
    
        // Customer trades within custodial system
        await expect(custodialExchange.connect(customer1).custodialTrade("I1USD", "I2EUR", tradeAmount)).to.emit(custodialExchange, "CustodialTrade");

        // console.log("\nAFTER CUSTODIAL TRADE:");
        // console.log(`Customer1 I1USD: ${ethers.utils.formatEther(await custodialExchange.getCustodialBalance(customer1.address, "I1USD"))}`);
        // console.log(`Customer1 I2EUR: ${ethers.utils.formatEther(await custodialExchange.getCustodialBalance(customer1.address, "I2EUR"))}`);
        
        const finalExchangeI1USDLiquidity = await custodialExchange.balanceOf("I1USD");
        const finalExchangeI2EURLiquidity = await custodialExchange.balanceOf("I2EUR");
        // console.log(`Exchange I1USD liquidity: ${ethers.utils.formatEther(finalExchangeI1USDLiquidity)}`);
        // console.log(`Exchange I2EUR liquidity: ${ethers.utils.formatEther(finalExchangeI2EURLiquidity)}`);

        const finalUSD = await custodialExchange.getCustodialBalance(customer1.address, "I1USD");
        const finalEUR = await custodialExchange.getCustodialBalance(customer1.address, "I2EUR");
        
        expect(finalUSD).to.equal(ethers.utils.parseEther("300")); 
        expect(finalEUR).to.be.gt(0);
    
        // Verify exchange liquidity changed (blockchain transaction occurred)
        expect(finalExchangeI1USDLiquidity).to.be.gt(initialExchangeI1USDLiquidity);
        expect(finalExchangeI2EURLiquidity).to.be.lt(initialExchangeI2EURLiquidity);
        
   
        displayMarks("Test 5.2", true);
      } catch (error) {
        displayMarks("Test 5.2", false);
        throw error;
      }
    });

    it("Test 5.3: trade should fail when exchange has insufficient liquidity", async function () {
      try {
        const additionalDeposit = ethers.utils.parseEther("25000");
        await userToken1.connect(issuer1).transfer(customerExternalWallet1.address, additionalDeposit);
        await userToken1.connect(customerExternalWallet1).approve(custodialExchange.address, additionalDeposit);
        await custodialExchange.connect(customer1).requestDeposit("I1USD", additionalDeposit, customerExternalWallet1.address);
        
        const exchangeI2EURLiquidity = await custodialExchange.balanceOf("I2EUR");
        const customerBalance = await custodialExchange.getCustodialBalance(customer1.address, "I1USD");
        
        // console.log(`Customer I1USD balance: ${ethers.utils.formatEther(customerBalance)}`);
        // console.log(`Exchange I2EUR liquidity: ${ethers.utils.formatEther(exchangeI2EURLiquidity)}`);
        
        // Calculate how much I2EUR a large trade would require
        // With oracle prices: 1 I1USD = $1000, 1 I2EUR = $2000
        // So 1 I1USD = 0.5 I2EUR
        // A trade of 25,000 I1USD would require 12,500 I2EUR, which exceeds the 10,000 available
        
        const largeTradeAmount = ethers.utils.parseEther("25000");
        
        // console.log(`Attempting large trade for: ${ethers.utils.formatEther(largeTradeAmount)} I1USD -> I2EUR`);
        // console.log(`Expected I2EUR required: ~${ethers.utils.formatEther(largeTradeAmount.div(2))} I2EUR`);
        
        await expect(custodialExchange.connect(customer1).custodialTrade("I1USD", "I2EUR", largeTradeAmount)).to.be.revertedWith("Insufficient exchange liquidity");
        
        displayMarks("Test 5.3", true);
      } catch (error) {
        displayMarks("Test 5.3", false);
        throw error;
      }
    });

    it("Test 5.4: should correctly update exchange liquidity during trades", async function () {
      try {
        const tradeAmount = ethers.utils.parseEther("100");
        
        await userToken1.connect(exchangeWallet1).approve(custodialExchange.address, tradeAmount);
        
        const initialI1USDLiquidity = await userToken1.balanceOf(custodialExchange.address);
        const initialI2EURLiquidity = await userToken2.balanceOf(custodialExchange.address);
        
        // console.log("BEFORE TRADE - Exchange Liquidity:");
        // console.log(`I1USD: ${ethers.utils.formatEther(initialI1USDLiquidity)}`);
        // console.log(`I2EUR: ${ethers.utils.formatEther(initialI2EURLiquidity)}`);
        
        const i1USDOracle = await custodialExchange.oracles("I1USD");
        const i2EUROracle = await custodialExchange.oracles("I2EUR");
        
        await custodialExchange.connect(customer1).custodialTrade("I1USD", "I2EUR", tradeAmount);
        
        const finalI1USDLiquidity = await userToken1.balanceOf(custodialExchange.address);
        const finalI2EURLiquidity = await userToken2.balanceOf(custodialExchange.address);
        
        // console.log("AFTER TRADE - Exchange Liquidity:");
        // console.log(`I1USD: ${ethers.utils.formatEther(finalI1USDLiquidity)}`);
        // console.log(`I2EUR: ${ethers.utils.formatEther(finalI2EURLiquidity)}`);
        
        expect(finalI1USDLiquidity).to.equal(initialI1USDLiquidity.add(tradeAmount));
        
        expect(finalI2EURLiquidity).to.be.lt(initialI2EURLiquidity);
        
        const i1USDGained = finalI1USDLiquidity.sub(initialI1USDLiquidity);
        const i2EURLost = initialI2EURLiquidity.sub(finalI2EURLiquidity);
        
        // console.log(`Exchange gained: ${ethers.utils.formatEther(i1USDGained)} I1USD`);
        // console.log(`Exchange lost: ${ethers.utils.formatEther(i2EURLost)} I2EUR`);
        
        expect(i1USDGained).to.equal(tradeAmount);
        expect(i2EURLost).to.be.gt(0);
      
        displayMarks("Test 5.4", true);
      } catch (error) {
        displayMarks("Test 5.4", false);
        throw error;
      }
    });

    it("Test 5.5: should verify custodial trade sends target tokens to where user already has that currency", async function () {
      try{
        const tradeAmount = ethers.utils.parseEther("100");
        
        const initialI2EURWallet = await custodialExchange.getCurrencyWallet(customer1.address, "I2EUR");
        const initialI2EURBalance = await custodialExchange.getCustodialBalance(customer1.address, "I2EUR");
        
        const initialI1USDBalance = await custodialExchange.getCustodialBalance(customer1.address, "I1USD");
        
        await custodialExchange.connect(customer1).custodialTrade("I1USD", "I2EUR", tradeAmount);
        
        const finalI1USDBalance = await custodialExchange.getCustodialBalance(customer1.address, "I1USD");
        const finalI2EURBalance = await custodialExchange.getCustodialBalance(customer1.address, "I2EUR");
        
        expect(finalI1USDBalance).to.equal(initialI1USDBalance.sub(tradeAmount));
        expect(finalI2EURBalance).to.be.gt(initialI2EURBalance);
        
        const finalI2EURWallet = await custodialExchange.getCurrencyWallet(customer1.address, "I2EUR");
        

        if (initialI2EURBalance.gt(0)) {
          expect(finalI2EURWallet).to.equal(initialI2EURWallet);
          // console.log("Optimization: New I2EUR sent to existing wallet");
        } else {
          // console.log("No existing I2EUR, so any wallet assignment is acceptable");
        }
        
        // console.log(`Trade completed: ${ethers.utils.formatEther(tradeAmount)} I1USD → I2EUR`);
        // console.log(`User received: ${ethers.utils.formatEther(finalI2EURBalance.sub(initialI2EURBalance))} I2EUR`);
        
        displayMarks("Test 5.5", true);
      } catch (error) {
        displayMarks("Test 5.5", false);
        throw error;
      }
    });
  });

  // Display final results after all tests
  // after(function() {
  //   displayFinalResults();
  // });
});