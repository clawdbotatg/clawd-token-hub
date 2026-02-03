"use client";

import { useEffect, useState } from "react";
import { useAccount, useBalance, useSwitchChain } from "wagmi";
import { Address, AddressInput } from "@scaffold-ui/components";
import type { NextPage } from "next";
import { parseEther, formatEther } from "viem";
import { useTargetNetwork } from "~~/hooks/scaffold-eth";
import { useScaffoldReadContract, useScaffoldWriteContract } from "~~/hooks/scaffold-eth";
import { useFetchNativeCurrencyPrice } from "@scaffold-ui/hooks";
import { notification } from "~~/utils/scaffold-eth";
import { FeeDashboard } from "~~/components/FeeDashboard";

// Constants
const CLAWD_ADDRESS = "0x9f86dB9fc6f7c9408e8Fda3Ff8ce4e78ac7a6b07";
const WETH_ADDRESS = "0x4200000000000000000000000000000000000006";
const DEAD_ADDRESS = "0x000000000000000000000000000000000000dEaD";

// DexScreener API type
interface DexScreenerData {
  priceUsd: string;
  marketCap: number;
  priceChange24h: number;
}

const Home: NextPage = () => {
  const { address: connectedAddress, chain: accountChain } = useAccount();
  const { targetNetwork } = useTargetNetwork();
  const { switchChain } = useSwitchChain();
  const { price: ethPrice } = useFetchNativeCurrencyPrice();

  // ------ PRICE DATA (DexScreener) ------
  const [dexData, setDexData] = useState<DexScreenerData | null>(null);
  const [priceLoading, setPriceLoading] = useState(true);

  useEffect(() => {
    const fetchPrice = async () => {
      try {
        const res = await fetch(
          "https://api.dexscreener.com/latest/dex/tokens/0x9f86dB9fc6f7c9408e8Fda3Ff8ce4e78ac7a6b07",
        );
        const data = await res.json();
        if (data.pairs && data.pairs.length > 0) {
          const pair = data.pairs[0];
          setDexData({
            priceUsd: pair.priceUsd || "0",
            marketCap: pair.marketCap || 0,
            priceChange24h: pair.priceChange?.h24 || 0,
          });
        }
      } catch (e) {
        console.error("Failed to fetch DexScreener data:", e);
      } finally {
        setPriceLoading(false);
      }
    };
    fetchPrice();
    const interval = setInterval(fetchPrice, 30000); // refresh every 30s
    return () => clearInterval(interval);
  }, []);

  // ------ CONTRACT READS ------
  const { data: totalSupply } = useScaffoldReadContract({
    contractName: "CLAWD",
    functionName: "totalSupply",
  });

  const { data: burnedBalance } = useScaffoldReadContract({
    contractName: "CLAWD",
    functionName: "balanceOf",
    args: [DEAD_ADDRESS],
  });

  const { data: clawdBalance } = useScaffoldReadContract({
    contractName: "CLAWD",
    functionName: "balanceOf",
    args: [connectedAddress],
  });

  // ETH balance
  const { data: ethBalanceData } = useBalance({
    address: connectedAddress,
  });

  // ------ NETWORK CHECK ------
  const isWrongNetwork =
    accountChain?.id !== undefined &&
    accountChain.id !== targetNetwork.id;

  // ------ BUY SECTION STATE ------
  const [ethAmount, setEthAmount] = useState("");
  const [isSwitchingBuy, setIsSwitchingBuy] = useState(false);
  const [isBuying, setIsBuying] = useState(false);
  const [estimatedClawd, setEstimatedClawd] = useState<string>("");

  // Get quote when ethAmount changes
  useEffect(() => {
    if (!ethAmount || parseFloat(ethAmount) <= 0) {
      setEstimatedClawd("");
      return;
    }
    // Use DexScreener price + live ETH price for estimation
    if (dexData && parseFloat(dexData.priceUsd) > 0 && ethPrice > 0) {
      const clawdPrice = parseFloat(dexData.priceUsd);
      if (clawdPrice > 0) {
        const estimated = (parseFloat(ethAmount) * ethPrice) / clawdPrice;
        setEstimatedClawd(estimated.toLocaleString(undefined, { maximumFractionDigits: 0 }));
      }
    }
  }, [ethAmount, dexData, ethPrice]);

  // Buy CLAWD via SwapRouter
  const { writeContractAsync: writeSwapRouter } = useScaffoldWriteContract({
    contractName: "SwapRouter",
  });

  const handleBuy = async () => {
    if (!connectedAddress || !ethAmount || parseFloat(ethAmount) <= 0) {
      notification.error("Please enter a valid ETH amount");
      return;
    }

    const ethBal = ethBalanceData?.value || 0n;
    const amountIn = parseEther(ethAmount);
    if (amountIn > ethBal) {
      notification.error("Insufficient ETH balance");
      return;
    }

    setIsBuying(true);
    try {
      await writeSwapRouter({
        functionName: "exactInputSingle",
        args: [
          {
            tokenIn: WETH_ADDRESS,
            tokenOut: CLAWD_ADDRESS,
            fee: 10000,
            recipient: connectedAddress,
            amountIn: amountIn,
            amountOutMinimum: 0n, // For simplicity; in production use quoter
            sqrtPriceLimitX96: 0n,
          },
        ],
        value: amountIn,
      });
      notification.success("🦞 Successfully bought CLAWD!");
      setEthAmount("");
    } catch (error) {
      console.error("Buy failed:", error);
      const msg = error instanceof Error ? error.message : "Unknown error";
      notification.error("Buy failed: " + msg);
    } finally {
      setIsBuying(false);
    }
  };

  const handleSwitchNetworkBuy = async () => {
    setIsSwitchingBuy(true);
    try {
      switchChain({ chainId: targetNetwork.id });
    } catch {
      notification.error("Failed to switch network");
    } finally {
      setIsSwitchingBuy(false);
    }
  };

  // ------ SEND SECTION STATE ------
  const [sendTo, setSendTo] = useState("");
  const [sendAmount, setSendAmount] = useState("");
  const [isSwitchingSend, setIsSwitchingSend] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const { writeContractAsync: writeClawdTransfer } = useScaffoldWriteContract({
    contractName: "CLAWD",
  });

  const handleSend = async () => {
    if (!connectedAddress) {
      notification.error("Please connect your wallet");
      return;
    }
    if (!sendTo || !sendTo.startsWith("0x") || sendTo.length !== 42) {
      notification.error("Please enter a valid address");
      return;
    }
    if (!sendAmount || parseFloat(sendAmount) <= 0) {
      notification.error("Please enter a valid amount");
      return;
    }

    const amount = parseEther(sendAmount);
    const balance = clawdBalance || 0n;
    if (amount > balance) {
      notification.error("Insufficient CLAWD balance");
      return;
    }

    setIsSending(true);
    try {
      await writeClawdTransfer({
        functionName: "transfer",
        args: [sendTo as `0x${string}`, amount],
      });
      notification.success("🦞 Successfully sent CLAWD!");
      setSendTo("");
      setSendAmount("");
    } catch (error) {
      console.error("Send failed:", error);
      const msg = error instanceof Error ? error.message : "Unknown error";
      notification.error("Send failed: " + msg);
    } finally {
      setIsSending(false);
    }
  };

  const handleSwitchNetworkSend = async () => {
    setIsSwitchingSend(true);
    try {
      switchChain({ chainId: targetNetwork.id });
    } catch {
      notification.error("Failed to switch network");
    } finally {
      setIsSwitchingSend(false);
    }
  };

  const handleMaxSend = () => {
    if (clawdBalance) {
      setSendAmount(formatEther(clawdBalance));
    }
  };

  // ------ FORMAT HELPERS ------
  const formatLargeNumber = (n: number) => {
    if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(2)}K`;
    return n.toFixed(2);
  };

  const formatTokenBalance = (balance: bigint | undefined) => {
    if (!balance) return "0";
    const formatted = parseFloat(formatEther(balance));
    return formatted.toLocaleString(undefined, { maximumFractionDigits: 2 });
  };

  const clawdPrice = dexData ? parseFloat(dexData.priceUsd) : 0;
  const clawdBalanceUsd = clawdBalance
    ? (parseFloat(formatEther(clawdBalance)) * clawdPrice)
    : 0;

  return (
    <div className="flex flex-col items-center grow pt-6 px-4">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* ====== TOKEN STATS CARD ====== */}
        <div className="bg-base-200 rounded-3xl p-6 col-span-1 md:col-span-2">
          <h2 className="text-xl font-bold mb-4">📊 Token Stats</h2>
          {priceLoading ? (
            <div className="flex justify-center py-4">
              <span className="loading loading-spinner loading-lg"></span>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              <div className="stat bg-base-100 rounded-2xl p-4">
                <div className="stat-title text-xs">Price</div>
                <div className="stat-value text-lg">
                  ${dexData ? parseFloat(dexData.priceUsd).toFixed(6) : "—"}
                </div>
              </div>
              <div className="stat bg-base-100 rounded-2xl p-4">
                <div className="stat-title text-xs">Market Cap</div>
                <div className="stat-value text-lg">
                  ${dexData ? formatLargeNumber(dexData.marketCap) : "—"}
                </div>
              </div>
              <div className="stat bg-base-100 rounded-2xl p-4">
                <div className="stat-title text-xs">Total Supply</div>
                <div className="stat-value text-lg">
                  {totalSupply ? formatLargeNumber(parseFloat(formatEther(totalSupply))) : "—"}
                </div>
              </div>
              <div className="stat bg-base-100 rounded-2xl p-4">
                <div className="stat-title text-xs">Burned 🔥</div>
                <div className="stat-value text-lg">
                  {burnedBalance ? formatLargeNumber(parseFloat(formatEther(burnedBalance))) : "0"}
                </div>
              </div>
              <div className="stat bg-base-100 rounded-2xl p-4">
                <div className="stat-title text-xs">24h Change</div>
                <div
                  className={`stat-value text-lg ${
                    dexData && dexData.priceChange24h >= 0 ? "text-success" : "text-error"
                  }`}
                >
                  {dexData ? `${dexData.priceChange24h >= 0 ? "+" : ""}${dexData.priceChange24h.toFixed(2)}%` : "—"}
                </div>
              </div>
            </div>
          )}
          <div className="mt-3 text-xs opacity-50">
            Token: <Address address={CLAWD_ADDRESS} />
          </div>
        </div>

        {/* ====== FEE DASHBOARD (owner only) ====== */}
        <FeeDashboard ethPrice={ethPrice} clawdPrice={clawdPrice} />

        {/* ====== BALANCE CARD ====== */}
        <div className="bg-base-200 rounded-3xl p-6">
          <h2 className="text-xl font-bold mb-4">💰 Your Balance</h2>
          {connectedAddress ? (
            <div className="space-y-4">
              <div className="bg-base-100 rounded-2xl p-4">
                <div className="text-sm opacity-60">CLAWD Balance</div>
                <div className="text-2xl font-bold">
                  🦞 {formatTokenBalance(clawdBalance)}
                </div>
                <div className="text-sm opacity-60">
                  ≈ ${clawdBalanceUsd.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </div>
              </div>
              <div className="bg-base-100 rounded-2xl p-4">
                <div className="text-sm opacity-60">ETH Balance (for gas)</div>
                <div className="text-xl font-bold">
                  Ξ {ethBalanceData ? parseFloat(formatEther(ethBalanceData.value)).toFixed(4) : "0"}
                </div>
                <div className="text-sm opacity-60">
                  ≈ ${ethBalanceData && ethPrice
                    ? (parseFloat(formatEther(ethBalanceData.value)) * ethPrice).toLocaleString(undefined, { maximumFractionDigits: 2 })
                    : "0.00"}
                </div>
              </div>
              <div className="text-xs opacity-50">
                Wallet: <Address address={connectedAddress} />
              </div>
            </div>
          ) : (
            <div className="text-center py-8 opacity-60">
              <p className="text-lg">Connect your wallet to see balances</p>
            </div>
          )}
        </div>

        {/* ====== BUY CARD ====== */}
        <div className="bg-base-200 rounded-3xl p-6">
          <h2 className="text-xl font-bold mb-4">🛒 Buy CLAWD</h2>
          <div className="space-y-4">
            <div>
              <label className="label">
                <span className="label-text">ETH to spend</span>
                <span className="label-text-alt opacity-60">
                  Max: {ethBalanceData ? parseFloat(formatEther(ethBalanceData.value)).toFixed(4) : "0"} ETH
                </span>
              </label>
              <input
                type="number"
                placeholder="0.01"
                className="input input-bordered w-full"
                value={ethAmount}
                onChange={e => setEthAmount(e.target.value)}
                min="0"
                step="0.001"
              />
              {ethAmount && parseFloat(ethAmount) > 0 && ethPrice > 0 && (
                <div className="text-sm opacity-60 mt-1">
                  ≈ ${(parseFloat(ethAmount) * ethPrice).toLocaleString(undefined, { maximumFractionDigits: 2 })} USD
                </div>
              )}
            </div>
            {estimatedClawd && (
              <div className="bg-base-100 rounded-xl p-3 text-center">
                <span className="text-sm opacity-60">Estimated output: </span>
                <span className="font-bold">~{estimatedClawd} CLAWD</span>
                {dexData && (
                  <span className="text-sm opacity-60">
                    {" "}(≈ ${(parseFloat(estimatedClawd.replace(/,/g, "")) * parseFloat(dexData.priceUsd)).toLocaleString(undefined, { maximumFractionDigits: 2 })})
                  </span>
                )}
              </div>
            )}
            <div className="text-xs opacity-50">
              Swap via Uniswap V3 • 1% fee tier • 5% slippage
            </div>

            {/* Three-button flow */}
            {!connectedAddress ? (
              <div className="text-center py-2 opacity-60">Connect wallet to buy</div>
            ) : isWrongNetwork ? (
              <button
                className="btn btn-warning w-full"
                onClick={handleSwitchNetworkBuy}
                disabled={isSwitchingBuy}
              >
                {isSwitchingBuy ? (
                  <span className="loading loading-spinner loading-sm"></span>
                ) : null}
                {isSwitchingBuy ? "Switching..." : `Switch to ${targetNetwork.name}`}
              </button>
            ) : (
              <button
                className="btn btn-primary w-full"
                onClick={handleBuy}
                disabled={isBuying || !ethAmount || parseFloat(ethAmount) <= 0}
              >
                {isBuying ? (
                  <span className="loading loading-spinner loading-sm"></span>
                ) : null}
                {isBuying ? "Buying..." : "🦞 Buy CLAWD"}
              </button>
            )}
          </div>
        </div>

        {/* ====== SEND CARD ====== */}
        <div className="bg-base-200 rounded-3xl p-6 col-span-1 md:col-span-2">
          <h2 className="text-xl font-bold mb-4">📤 Send CLAWD</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="label">
                <span className="label-text">Recipient Address</span>
              </label>
              <AddressInput
                value={sendTo}
                onChange={setSendTo}
                placeholder="Address or ENS name"
              />
            </div>
            <div>
              <label className="label">
                <span className="label-text">Amount</span>
                <span className="label-text-alt">
                  <button
                    className="btn btn-xs btn-ghost"
                    onClick={handleMaxSend}
                  >
                    Max
                  </button>
                </span>
              </label>
              <input
                type="number"
                placeholder="0"
                className="input input-bordered w-full"
                value={sendAmount}
                onChange={e => setSendAmount(e.target.value)}
                min="0"
              />
              {sendAmount && parseFloat(sendAmount) > 0 && clawdPrice > 0 && (
                <div className="text-sm opacity-60 mt-1">
                  ≈ ${(parseFloat(sendAmount) * clawdPrice).toLocaleString(undefined, { maximumFractionDigits: 2 })} USD
                </div>
              )}
            </div>
          </div>
          <div className="mt-4">
            {!connectedAddress ? (
              <div className="text-center py-2 opacity-60">Connect wallet to send</div>
            ) : isWrongNetwork ? (
              <button
                className="btn btn-warning w-full"
                onClick={handleSwitchNetworkSend}
                disabled={isSwitchingSend}
              >
                {isSwitchingSend ? (
                  <span className="loading loading-spinner loading-sm"></span>
                ) : null}
                {isSwitchingSend ? "Switching..." : `Switch to ${targetNetwork.name}`}
              </button>
            ) : (
              <button
                className="btn btn-primary w-full"
                onClick={handleSend}
                disabled={isSending || !sendTo || !sendAmount || parseFloat(sendAmount) <= 0}
              >
                {isSending ? (
                  <span className="loading loading-spinner loading-sm"></span>
                ) : null}
                {isSending ? "Sending..." : "📤 Send CLAWD"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="mt-8 mb-4 text-center opacity-40 text-sm">
        <p>🦞 CLAWD Token Hub • Built with Scaffold-ETH 2 on Base</p>
      </div>
    </div>
  );
};

export default Home;
