// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;




import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@chainlink/contracts/src/v0.8/shared/interfaces/AggregatorV3Interface.sol";

contract CurrencyExchange {
    IERC20 public stableCoin;

    mapping(string => IERC20) public currencies;
    mapping(string => AggregatorV3Interface) public oracles;

    uint256 private stableReserve;   
    mapping(string => uint256) private reserves;

    event Swap(address user, string pair, uint256 inAmt, uint256 outAmt);
    event LiquidityAdded(address user, string symbol, uint256 amount);
    event Debug(string msg, uint256 val);

    constructor(address _stableCoin) {
        require(_stableCoin != address(0), "Invalid stable address");
        stableCoin = IERC20(_stableCoin);
    }

    function addCurrency(string memory symbol, address token, address oracle) external {
        require(bytes(symbol).length > 0, "Empty symbol");
        require(token != address(0) && oracle != address(0), "Invalid address");
        require(address(currencies[symbol]) == address(0), "Already registered");

        currencies[symbol] = IERC20(token);
        oracles[symbol] = AggregatorV3Interface(oracle);
    }

    function balanceOf(string memory symbol) external view returns (uint256) {
        IERC20 token = currencies[symbol];
        if (address(token) == address(0)) return 0;
        return token.balanceOf(address(this));
    }

    function stableBalance() external view returns (uint256) {
        return stableCoin.balanceOf(address(this));
    }

    function addLiquidityStable(uint256 amount) external {
        require(amount > 0, "Amount=0");
        bool ok = stableCoin.transferFrom(msg.sender, address(this), amount);
        require(ok, "Stable transfer failed");

        stableReserve += amount;
        emit LiquidityAdded(msg.sender, "LMC", amount);
    }

    function addLiquidity(string memory symbol, uint256 amount) external {
        require(amount > 0, "Amount=0");
        IERC20 token = currencies[symbol];
        require(address(token) != address(0), "Unknown currency");

        bool ok = token.transferFrom(msg.sender, address(this), amount);
        require(ok, "Token transfer failed");

        reserves[symbol] += amount;
        emit LiquidityAdded(msg.sender, symbol, amount);
    }
 
    function getOraclePrice(AggregatorV3Interface oracle) internal view returns (uint256 price, uint8 odec) {
        (, int256 p, , , ) = oracle.latestRoundData();
        require(p > 0, "Invalid price");
        odec = oracle.decimals();
        price = uint256(p);
    }

    function calcTokenOut(uint256 stableIn, uint256 price, uint8 odec) internal pure returns (uint256) {
        uint256 scale = 10 ** uint256(odec);
        return (stableIn * scale) / price;
    }

    function pullStable(uint256 amount) internal {
        bool ok = stableCoin.transferFrom(msg.sender, address(this), amount);
        require(ok, "Stable transfer failed");
    }

    function payToken(IERC20 token, uint256 amountOut) internal {
        bool ok = token.transfer(msg.sender, amountOut);
        require(ok, "Token transfer failed");
    }

    function swapStableToCurrency(string memory symbol, uint256 amount) external {
        require(amount > 0, "Amount=0");
        IERC20 token = currencies[symbol];
        AggregatorV3Interface oracle = oracles[symbol];
        require(address(token) != address(0) && address(oracle) != address(0), "Unknown currency");

        pullStable(amount);

        (uint256 price, uint8 odec) = getOraclePrice(oracle);
        uint256 outAmount = calcTokenOut(amount, price, odec);

        uint256 tokenBal = token.balanceOf(address(this));
        require(tokenBal >= outAmount, "Not enough liquidity");

        payToken(token, outAmount);

        string memory pair = string(abi.encodePacked("LMC", unicode"→", symbol));
        emit Swap(msg.sender, pair, amount, outAmount);
    }

    // function swapStableToCurrency(string memory symbol, uint256 amount) external {
    //     require(amount > 0, "Amount=0");
    //     IERC20 token = currencies[symbol];
    //     AggregatorV3Interface oracle = oracles[symbol];
    //     require(address(token) != address(0) && address(oracle) != address(0), "Unknown currency");

    //     bool pulled = stableCoin.transferFrom(msg.sender, address(this), amount);
    //     require(pulled, "Stable transfer failed");

    //     (, int256 price, , , ) = oracle.latestRoundData();
    //     require(price > 0, "Invalid price");

    //     uint8 odec = oracle.decimals();
    //     uint256 scale = 10 ** uint256(odec);
    //     uint256 outAmount = (amount * scale) / uint256(price);

    //     uint256 tokenBal = token.balanceOf(address(this));
    //     require(tokenBal >= outAmount, "Not enough liquidity");

    //     bool sent = token.transfer(msg.sender, outAmount);
    //     require(sent, "Token transfer failed");

    //     string memory pair = string(abi.encodePacked("LMC", unicode"→", symbol));
    //     emit Swap(msg.sender, pair, amount, outAmount);
    // }
    // ...existing code...
    function getOraclePrice(AggregatorV3Interface oracle) internal view returns (uint256 price, uint8 odec) {
        (, int256 p, , , ) = oracle.latestRoundData();
        require(p > 0, "Invalid price");
        odec = oracle.decimals();
        price = uint256(p);
    }

    function calcStableOut(uint256 amountIn, uint256 price, uint8 odec) internal pure returns (uint256) {
        uint256 scale = 10 ** uint256(odec);
        return (amountIn * price) / scale;
    }

    function pullInput(IERC20 token, uint256 amount) internal {
        bool ok = token.transferFrom(msg.sender, address(this), amount);
        require(ok, "Token pull failed");
    }

    function payStable(uint256 amountOut) internal {
        bool sent = stableCoin.transfer(msg.sender, amountOut);
        require(sent, "Stable send failed");
    }

    function swapCurrencyToStable(string memory symbol, uint256 amount) external {
        require(amount > 0, "Amount=0");
        IERC20 token = currencies[symbol];
        AggregatorV3Interface oracle = oracles[symbol];
        require(address(token) != address(0) && address(oracle) != address(0), "Unknown currency");

        pullInput(token, amount);

        (uint256 price, uint8 odec) = getOraclePrice(oracle);
        uint256 outAmount = calcStableOut(amount, price, odec);

        uint256 lmcBal = stableCoin.balanceOf(address(this));
        require(lmcBal >= outAmount, "Not enough liquidity");

        payStable(outAmount);

        string memory pair = string(abi.encodePacked(symbol, unicode"→", "LMC"));
        emit Swap(msg.sender, pair, amount, outAmount);
    }
// ...existing code...

    // Swap Token -> LMC
    // function swapCurrencyToStable(string memory symbol, uint256 amount) external {
    //    require(amount > 0, "Amount=0");
    //     IERC20 token = currencies[symbol];
    //     AggregatorV3Interface oracle = oracles[symbol];
    //     require(address(token) != address(0) && address(oracle) != address(0), "Unknown currency"); // <- this
    //     bool pulled = token.transferFrom(msg.sender, address(this), amount);
    //     require(pulled, "Token transfer failed");

    //     (, int256 price, , , ) = oracle.latestRoundData();
    //     require(price > 0, "Invalid price");

    //     uint8 odec = oracle.decimals();
    //     uint256 scale = 10 ** uint256(odec);
    //     uint256 outAmount = (amount * uint256(price)) / scale;

    //     uint256 lmcBal = stableCoin.balanceOf(address(this));
    //     require(lmcBal >= outAmount, "Not enough liquidity");

    //     bool sent = stableCoin.transfer(msg.sender, outAmount);
    //     require(sent, "Stable transfer failed");

    //     string memory pair = string(abi.encodePacked(symbol, unicode"→", "LMC"));
    //     emit Swap(msg.sender, pair, amount, outAmount);
    // }
}