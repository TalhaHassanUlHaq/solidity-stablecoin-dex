// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;



import "./CurrencyExchange.sol";

contract CustodialExchange is CurrencyExchange {

    struct Account {
        bool exists;
        bool kycVerified;
        uint256 createdAt;
        bytes32 kycHash;
    }

    struct Wallet {
        address addr;
        bool active;
    }

    address public owner;
    uint256 public nextWalletId;
    uint256 public totalUsers;

    mapping(address => Account) private accounts;
    mapping(uint256 => Wallet) private wallets;

    // user balances per currency
    mapping(address => mapping(string => uint256)) private custodialBalances;
    // per-user assigned wallet per currency
    mapping(address => mapping(string => uint256)) private userCurrencyWallet;
    // wallet reserves per currency (for reporting)
    mapping(uint256 => mapping(string => uint256)) private walletReserves;
    // total custodial supply per currency
    mapping(string => uint256) private totalCustody;

    event CustodialAccountCreated(address indexed userId, uint256 createdAt);
    event KYCVerified(address indexed user);
    event StablecoinRegistered(string indexed symbol, address indexed issuer, address token);
    event CustodialDeposit(address indexed user, string indexed symbol, uint256 amount, address fromWallet);
    event CustodialWithdrawal(address indexed user, string indexed symbol, uint256 amount, address toWallet);
    event CustodialTransfer(address indexed from, address indexed to, string indexed symbol, uint256 amount);
    event CustodialTrade(address indexed user, string fromSymbol, string toSymbol, uint256 amountIn, uint256 amountOut);
    event WalletCreated(uint256 indexed walletId, address walletAddress);

    modifier onlyOwner() {
        require(msg.sender == owner, "Not owner");
        _;
    }

    modifier accountExists(address user) {
        require(accounts[user].exists, "Account does not exist");
        _;
    }

    modifier kycVerified(address user) {
        require(accounts[user].kycVerified, "KYC not verified");
        _;
    }

    constructor(address _stableCoin) CurrencyExchange(_stableCoin) {
        owner = msg.sender;
        nextWalletId = 1;
        totalUsers = 0;
    }

    function createExchangeWallet(address walletAddress) external onlyOwner {
        require(walletAddress != address(0), "Invalid wallet");
        uint256 id = nextWalletId++;
        wallets[id] = Wallet({addr: walletAddress, active: true});
        emit WalletCreated(id, walletAddress);
    }

    function createCustodialAccount(string memory kycInfo) external {
        require(!accounts[msg.sender].exists, "Account exists");
        bytes32 h = keccak256(abi.encodePacked(kycInfo));
        accounts[msg.sender] = Account({
            exists: true,
            kycVerified: false,
            createdAt: block.timestamp,
            kycHash: h
        });
        totalUsers += 1;
        emit CustodialAccountCreated(msg.sender, block.timestamp);
    }

    function verifyKYC(address user, string memory kycInfo) external onlyOwner accountExists(user) {
        bytes32 h = keccak256(abi.encodePacked(kycInfo));
        require(h == accounts[user].kycHash, "KYC information mismatch");
        accounts[user].kycVerified = true;
        emit KYCVerified(user);
    }

    function registerStablecoin(
        string memory symbol,
        address tokenAddress,
        address oracleAddress,
        string memory issuerKycInfo
    ) external {
        // Register issuer account if not exists
        if (!accounts[msg.sender].exists) {
            bytes32 h = keccak256(abi.encodePacked(issuerKycInfo));
            accounts[msg.sender] = Account({
                exists: true,
                kycVerified: true, // issuers considered verified upon registration
                createdAt: block.timestamp,
                kycHash: h
            });
            totalUsers += 1;
            emit CustodialAccountCreated(msg.sender, block.timestamp);
            emit KYCVerified(msg.sender);
        }

        this.addCurrency(symbol, tokenAddress, oracleAddress);

        emit StablecoinRegistered(symbol, msg.sender, tokenAddress);
    }

    function requestDeposit(
        string memory symbol,
        uint256 amount,
        address fromExternalWallet
    ) external accountExists(msg.sender) kycVerified(msg.sender) {
        require(amount > 0, "Amount=0");
        IERC20 token = currencies[symbol];
        require(address(token) != address(0), "Unknown currency");

        require(token.transferFrom(fromExternalWallet, address(this), amount), "Token pull failed");

        uint256 wId = userCurrencyWallet[msg.sender][symbol];
        if (wId == 0) {
            require(nextWalletId > 1, "No wallets");
            wId = 1;
            userCurrencyWallet[msg.sender][symbol] = wId;
        }

        address wAddr = wallets[wId].addr;
        require(wAddr != address(0) && wallets[wId].active, "Invalid wallet");
        require(token.transfer(wAddr, amount), "Wallet transfer failed");

        custodialBalances[msg.sender][symbol] += amount;
        walletReserves[wId][symbol] += amount;
        totalCustody[symbol] += amount;

        emit CustodialDeposit(msg.sender, symbol, amount, fromExternalWallet);
    }

    function requestWithdrawal(
        string memory symbol,
        uint256 amount,
        address toExternalWallet
    ) external accountExists(msg.sender) kycVerified(msg.sender) {
        require(amount > 0, "Amount=0");
        IERC20 token = currencies[symbol];
        require(address(token) != address(0), "Unknown currency");

        uint256 wId = userCurrencyWallet[msg.sender][symbol];
        require(wId != 0, "No wallet assigned");
        address wAddr = wallets[wId].addr;
        require(wallets[wId].active, "Wallet inactive");

        require(custodialBalances[msg.sender][symbol] >= amount, "Insufficient custodial balance");
        require(token.transferFrom(wAddr, toExternalWallet, amount), "Wallet transfer failed");

        custodialBalances[msg.sender][symbol] -= amount;
        walletReserves[wId][symbol] -= amount;
        totalCustody[symbol] -= amount;

        emit CustodialWithdrawal(msg.sender, symbol, amount, toExternalWallet);
    }

    function custodialTransfer(
        address to,
        string memory symbol,
        uint256 amount
    ) external accountExists(msg.sender) kycVerified(msg.sender) accountExists(to) kycVerified(to) {
        require(amount > 0, "Amount=0");
        require(custodialBalances[msg.sender][symbol] >= amount, "Insufficient balance");

        custodialBalances[msg.sender][symbol] -= amount;
        custodialBalances[to][symbol] += amount;

        uint256 fromW = userCurrencyWallet[msg.sender][symbol];
        if (fromW == 0) {
            require(nextWalletId > 1, "No wallets");
            fromW = 1;
            userCurrencyWallet[msg.sender][symbol] = fromW;
        }
        userCurrencyWallet[to][symbol] = fromW;

        emit CustodialTransfer(msg.sender, to, symbol, amount);
    }

    function custodialTrade(string memory fromSymbol,string memory toSymbol,uint256 amount)
        external accountExists(msg.sender) kycVerified(msg.sender)
    {
        require(amount > 0, "Amount=0");
        require(custodialBalances[msg.sender][fromSymbol] >= amount, "Insufficient custodial balance");

        IERC20 fromToken = currencies[fromSymbol];
        IERC20 toToken = currencies[toSymbol];
        require(address(fromToken) != address(0) && address(toToken) != address(0), "Unknown currency");

        uint256 outAmount = _calcTradeOut(fromSymbol, toSymbol, amount);
        require(outAmount > 0, "Zero output");

        // Resolve wallets (assign target to source wallet if missing)
        uint256 wIdFrom = _requireWallet(msg.sender, fromSymbol);
        uint256 wIdTo = _ensureTargetWallet(msg.sender, toSymbol, wIdFrom);

        // Check liquidity before any token movement
        _requireLiquidity(toToken, outAmount);

        // Move tokens: pull input from custodial wallet; pay output to target wallet
        _pullFromWallet(fromToken, wallets[wIdFrom].addr, amount);
        _payToWallet(toToken, wallets[wIdTo].addr, outAmount);

        // Update accounting
        _updateTradeAccounting(msg.sender, fromSymbol, toSymbol, wIdFrom, wIdTo, amount, outAmount);

        emit CustodialTrade(msg.sender, fromSymbol, toSymbol, amount, outAmount);
    }

    // =============================
    // Internal helpers (modularized)
    // =============================
    function _requireWallet(address user, string memory symbol) internal view returns (uint256) {
        uint256 wId = userCurrencyWallet[user][symbol];
        require(wId != 0, "No from-wallet");
        return wId;
    }

    function _ensureTargetWallet(address user, string memory symbol, uint256 defaultWalletId) internal returns (uint256) {
        uint256 wId = userCurrencyWallet[user][symbol];
        if (wId == 0) {
            wId = defaultWalletId;
            userCurrencyWallet[user][symbol] = wId;
        }
        return wId;
    }

    function _requireLiquidity(IERC20 toToken, uint256 outAmount) internal view {
        require(toToken.balanceOf(address(this)) >= outAmount, "Insufficient exchange liquidity");
    }

    function _pullFromWallet(IERC20 token, address walletAddr, uint256 amount) internal {
        require(token.transferFrom(walletAddr, address(this), amount), "Input transfer failed");
    }

    function _payToWallet(IERC20 token, address walletAddr, uint256 amount) internal {
        require(token.transfer(walletAddr, amount), "Output transfer failed");
    }

    function _updateTradeAccounting(
        address user,
        string memory fromSymbol,
        string memory toSymbol,
        uint256 wIdFrom,
        uint256 wIdTo,
        uint256 amountIn,
        uint256 amountOut
    ) internal {
        custodialBalances[user][fromSymbol] -= amountIn;
        walletReserves[wIdFrom][fromSymbol] -= amountIn;
        totalCustody[fromSymbol] -= amountIn;

        custodialBalances[user][toSymbol] += amountOut;
        walletReserves[wIdTo][toSymbol] += amountOut;
        totalCustody[toSymbol] += amountOut;
    }

    function _calcTradeOut(
        string memory fromSymbol,
        string memory toSymbol,
        uint256 amount
    ) internal view returns (uint256) {
        AggregatorV3Interface fromOracle = oracles[fromSymbol];
        AggregatorV3Interface toOracle = oracles[toSymbol];
        require(address(fromOracle) != address(0) && address(toOracle) != address(0), "Missing oracle");

        (uint256 pFrom, uint8 dFrom) = getOraclePrice(fromOracle);
        (uint256 pTo, uint8 dTo) = getOraclePrice(toOracle);

        uint256 valueUSD = (amount * pFrom) / (10 ** uint256(dFrom));
        return (valueUSD * (10 ** uint256(dTo))) / pTo;
    }

    function getCustodialBalance(address user, string memory symbol) external view returns (uint256) {
        return custodialBalances[user][symbol];
    }

    function getCurrencyWallet(address user, string memory symbol) external view returns (uint256) {
        return userCurrencyWallet[user][symbol];
    }

    function getCurrencyWalletBalance(address user, string memory symbol, uint256 walletId) external view returns (uint256) {
        if (userCurrencyWallet[user][symbol] != walletId) return 0;
        return custodialBalances[user][symbol];
    }

    function getAccountInfo(address user) external view returns (
        bool exists,
        bool isKycVerified,
        uint256 createdAt
    ) {
        Account memory a = accounts[user];
        return (a.exists, a.kycVerified, a.createdAt);
    }

    function getKycHash(address user) external view returns (bytes32) {
        return accounts[user].kycHash;
    }

    function getExchangeWalletReserves(uint256 walletId, string memory symbol) external view returns (uint256) {
        return walletReserves[walletId][symbol];
    }

    function getExchangeWalletAddress(uint256 walletId) external view returns (address) {
        return wallets[walletId].addr;
    }

    function getTotalCustodialSupply(string memory symbol) external view returns (uint256) {
        return totalCustody[symbol];
    }
}