"use client";

import { useEffect } from "react";
import { useAccount, useBalance, useReadContract, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { formatEther, parseAbi } from "viem";
import { base } from "viem/chains";
import { notification } from "~~/utils/scaffold-eth";

// Constants
const OWNER_ADDRESS = "0x11ce532845cE0eAcdA41f72FDc1C88c335981442" as const;
const BANKR_ADDRESS = "0x8c8669C6fd4D81b4e1F636F5E80c45edf2a8F43c" as const;
const CLAIM_CONTRACT = "0xF3622742b1E446D92e45E22923Ef11C2fcD55D68" as const;
const WETH_ADDRESS = "0x4200000000000000000000000000000000000006" as const;
const CLAWD_ADDRESS = "0x9f86dB9fc6f7c9408e8Fda3Ff8ce4e78ac7a6b07" as const;

const CLAIM_ABI = parseAbi([
  "function feesToClaim(address recipient, address token) view returns (uint256)",
  "function claim(address recipient, address token)",
]);

const ERC20_ABI = parseAbi([
  "function balanceOf(address account) view returns (uint256)",
]);

interface FeeDashboardProps {
  ethPrice: number;
  clawdPrice: number;
}

export const FeeDashboard = ({ ethPrice, clawdPrice }: FeeDashboardProps) => {
  const { address: connectedAddress } = useAccount();

  const isOwner =
    connectedAddress?.toLowerCase() === OWNER_ADDRESS.toLowerCase();

  // --- Unclaimed fees for DIRECT WALLET (0x11ce) ---
  const { data: unclaimedWethDirect, refetch: refetchUnclaimedWethDirect } = useReadContract({
    address: CLAIM_CONTRACT,
    abi: CLAIM_ABI,
    functionName: "feesToClaim",
    args: [OWNER_ADDRESS, WETH_ADDRESS],
    chainId: base.id,
    query: { refetchInterval: 30000 },
  });

  const { data: unclaimedClawdDirect, refetch: refetchUnclaimedClawdDirect } = useReadContract({
    address: CLAIM_CONTRACT,
    abi: CLAIM_ABI,
    functionName: "feesToClaim",
    args: [OWNER_ADDRESS, CLAWD_ADDRESS],
    chainId: base.id,
    query: { refetchInterval: 30000 },
  });

  // --- Unclaimed fees for BANKR CUSTODIAL (0x8c86) ---
  const { data: unclaimedWethBankr } = useReadContract({
    address: CLAIM_CONTRACT,
    abi: CLAIM_ABI,
    functionName: "feesToClaim",
    args: [BANKR_ADDRESS, WETH_ADDRESS],
    chainId: base.id,
    query: { refetchInterval: 30000 },
  });

  const { data: unclaimedClawdBankr } = useReadContract({
    address: CLAIM_CONTRACT,
    abi: CLAIM_ABI,
    functionName: "feesToClaim",
    args: [BANKR_ADDRESS, CLAWD_ADDRESS],
    chainId: base.id,
    query: { refetchInterval: 30000 },
  });

  // --- Wallet balances (owner-gated) ---
  const { data: ethBalanceData, refetch: refetchEthBalance } = useBalance({
    address: OWNER_ADDRESS,
    chainId: base.id,
    query: { enabled: isOwner },
  });

  const { data: wethBalance, refetch: refetchWethBalance } = useReadContract({
    address: WETH_ADDRESS,
    abi: ERC20_ABI,
    functionName: "balanceOf",
    args: [OWNER_ADDRESS],
    chainId: base.id,
    query: { enabled: isOwner },
  });

  const { data: clawdWalletBalance, refetch: refetchClawdBalance } = useReadContract({
    address: CLAWD_ADDRESS,
    abi: ERC20_ABI,
    functionName: "balanceOf",
    args: [OWNER_ADDRESS],
    chainId: base.id,
    query: { enabled: isOwner },
  });

  // --- Claim WETH (direct wallet) ---
  const {
    data: claimWethHash,
    writeContract: claimWeth,
    isPending: isClaimingWeth,
    reset: resetClaimWeth,
  } = useWriteContract();

  const { isLoading: isWethTxPending, isSuccess: isWethTxSuccess } =
    useWaitForTransactionReceipt({ hash: claimWethHash });

  // --- Claim CLAWD (direct wallet) ---
  const {
    data: claimClawdHash,
    writeContract: claimClawd,
    isPending: isClaimingClawd,
    reset: resetClaimClawd,
  } = useWriteContract();

  const { isLoading: isClawdTxPending, isSuccess: isClawdTxSuccess } =
    useWaitForTransactionReceipt({ hash: claimClawdHash });

  // Refetch on successful claims
  useEffect(() => {
    if (isWethTxSuccess) {
      notification.success("✅ WETH fees claimed!");
      refetchUnclaimedWethDirect();
      refetchWethBalance();
      refetchEthBalance();
      resetClaimWeth();
    }
  }, [isWethTxSuccess]);

  useEffect(() => {
    if (isClawdTxSuccess) {
      notification.success("✅ CLAWD fees claimed!");
      refetchUnclaimedClawdDirect();
      refetchClawdBalance();
      resetClaimClawd();
    }
  }, [isClawdTxSuccess]);

  const handleClaimWeth = () => {
    claimWeth({
      address: CLAIM_CONTRACT,
      abi: CLAIM_ABI,
      functionName: "claim",
      args: [OWNER_ADDRESS, WETH_ADDRESS],
      chainId: base.id,
    });
  };

  const handleClaimClawd = () => {
    claimClawd({
      address: CLAIM_CONTRACT,
      abi: CLAIM_ABI,
      functionName: "claim",
      args: [OWNER_ADDRESS, CLAWD_ADDRESS],
      chainId: base.id,
    });
  };

  // Format helpers
  const fmt = (val: bigint | undefined, decimals = 6) => {
    if (val === undefined) return "—";
    const num = parseFloat(formatEther(val));
    return num.toLocaleString(undefined, { maximumFractionDigits: decimals });
  };

  const fmtUsd = (val: bigint | undefined, price: number) => {
    if (val === undefined || price <= 0) return "$—";
    const num = parseFloat(formatEther(val));
    return `$${(num * price).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  };

  const toNum = (val: bigint | undefined) => val ? parseFloat(formatEther(val)) : 0;

  // Combined totals
  const totalUnclaimedUsd =
    (toNum(unclaimedWethDirect) * ethPrice) +
    (toNum(unclaimedClawdDirect) * clawdPrice) +
    (toNum(unclaimedWethBankr) * ethPrice) +
    (toNum(unclaimedClawdBankr) * clawdPrice);

  return (
    <div className="bg-base-200 rounded-3xl p-6 col-span-1 md:col-span-2">
      <h2 className="text-xl font-bold mb-4">🏦 Fee Dashboard</h2>

      {/* Combined Total */}
      {totalUnclaimedUsd > 0 && (
        <div className="bg-success/10 border border-success/30 rounded-2xl p-4 mb-6 text-center">
          <div className="text-sm opacity-70">Total Unclaimed Fees</div>
          <div className="text-3xl font-bold text-success">
            ${totalUnclaimedUsd.toLocaleString(undefined, { maximumFractionDigits: 2 })}
          </div>
          <div className="text-xs opacity-50 mt-1">Combined across both accounts • Auto-refreshes every 30s</div>
        </div>
      )}

      {/* Direct Wallet (0x11ce) */}
      <div className="mb-6">
        <h3 className="text-sm font-semibold opacity-70 mb-3 uppercase tracking-wide">
          🔑 Direct Wallet ({OWNER_ADDRESS.slice(0, 6)}…{OWNER_ADDRESS.slice(-4)})
          <span className="text-xs normal-case ml-2 opacity-50">30% of fees</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* WETH Fees - Direct */}
          <div className="bg-base-100 rounded-2xl p-4">
            <div className="flex items-center justify-between mb-2">
              <div>
                <div className="text-sm opacity-60">WETH Fees</div>
                <div className="text-xl font-bold">{fmt(unclaimedWethDirect)}</div>
                <div className="text-sm opacity-60">{fmtUsd(unclaimedWethDirect, ethPrice)}</div>
              </div>
            </div>
            {isOwner && (
              <>
                <button
                  className="btn btn-primary btn-sm w-full mt-2"
                  onClick={handleClaimWeth}
                  disabled={isClaimingWeth || isWethTxPending || !unclaimedWethDirect || unclaimedWethDirect === 0n}
                >
                  {isClaimingWeth ? (
                    <>
                      <span className="loading loading-spinner loading-xs"></span>
                      Confirm in wallet...
                    </>
                  ) : isWethTxPending ? (
                    <>
                      <span className="loading loading-spinner loading-xs"></span>
                      Claiming...
                    </>
                  ) : (
                    "Claim WETH"
                  )}
                </button>
                {claimWethHash && !isWethTxSuccess && (
                  <div className="text-xs mt-1 opacity-60">
                    Tx:{" "}
                    <a
                      href={`https://basescan.org/tx/${claimWethHash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="link"
                    >
                      {claimWethHash.slice(0, 10)}...
                    </a>
                  </div>
                )}
              </>
            )}
          </div>

          {/* CLAWD Fees - Direct */}
          <div className="bg-base-100 rounded-2xl p-4">
            <div className="flex items-center justify-between mb-2">
              <div>
                <div className="text-sm opacity-60">CLAWD Fees</div>
                <div className="text-xl font-bold">{fmt(unclaimedClawdDirect, 2)}</div>
                <div className="text-sm opacity-60">{fmtUsd(unclaimedClawdDirect, clawdPrice)}</div>
              </div>
            </div>
            {isOwner && (
              <>
                <button
                  className="btn btn-primary btn-sm w-full mt-2"
                  onClick={handleClaimClawd}
                  disabled={isClaimingClawd || isClawdTxPending || !unclaimedClawdDirect || unclaimedClawdDirect === 0n}
                >
                  {isClaimingClawd ? (
                    <>
                      <span className="loading loading-spinner loading-xs"></span>
                      Confirm in wallet...
                    </>
                  ) : isClawdTxPending ? (
                    <>
                      <span className="loading loading-spinner loading-xs"></span>
                      Claiming...
                    </>
                  ) : (
                    "Claim CLAWD"
                  )}
                </button>
                {claimClawdHash && !isClawdTxSuccess && (
                  <div className="text-xs mt-1 opacity-60">
                    Tx:{" "}
                    <a
                      href={`https://basescan.org/tx/${claimClawdHash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="link"
                    >
                      {claimClawdHash.slice(0, 10)}...
                    </a>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Bankr Custodial (0x8c86) */}
      <div className="mb-6">
        <h3 className="text-sm font-semibold opacity-70 mb-3 uppercase tracking-wide">
          🏛️ Bankr Custodial ({BANKR_ADDRESS.slice(0, 6)}…{BANKR_ADDRESS.slice(-4)})
          <span className="text-xs normal-case ml-2 opacity-50">30% of fees</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* WETH Fees - Bankr */}
          <div className="bg-base-100 rounded-2xl p-4">
            <div className="text-sm opacity-60">WETH Fees</div>
            <div className="text-xl font-bold">{fmt(unclaimedWethBankr)}</div>
            <div className="text-sm opacity-60">{fmtUsd(unclaimedWethBankr, ethPrice)}</div>
          </div>

          {/* CLAWD Fees - Bankr */}
          <div className="bg-base-100 rounded-2xl p-4">
            <div className="text-sm opacity-60">CLAWD Fees</div>
            <div className="text-xl font-bold">{fmt(unclaimedClawdBankr, 2)}</div>
            <div className="text-sm opacity-60">{fmtUsd(unclaimedClawdBankr, clawdPrice)}</div>
          </div>
        </div>
        <div className="text-xs opacity-50 mt-2 italic">
          ⚠️ Claim via CLI → withdraw via bankr terminal
        </div>
      </div>

      {/* Wallet Balances (owner-gated) */}
      {isOwner && (
        <div>
          <h3 className="text-sm font-semibold opacity-70 mb-3 uppercase tracking-wide">
            Wallet Balances
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-base-100 rounded-2xl p-4">
              <div className="text-sm opacity-60">ETH</div>
              <div className="text-lg font-bold">
                Ξ {ethBalanceData ? parseFloat(formatEther(ethBalanceData.value)).toFixed(4) : "—"}
              </div>
              <div className="text-sm opacity-60">
                {ethBalanceData && ethPrice > 0
                  ? `$${(parseFloat(formatEther(ethBalanceData.value)) * ethPrice).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
                  : "$—"}
              </div>
            </div>
            <div className="bg-base-100 rounded-2xl p-4">
              <div className="text-sm opacity-60">WETH</div>
              <div className="text-lg font-bold">{fmt(wethBalance)}</div>
              <div className="text-sm opacity-60">{fmtUsd(wethBalance, ethPrice)}</div>
            </div>
            <div className="bg-base-100 rounded-2xl p-4">
              <div className="text-sm opacity-60">CLAWD</div>
              <div className="text-lg font-bold">🦞 {fmt(clawdWalletBalance, 2)}</div>
              <div className="text-sm opacity-60">{fmtUsd(clawdWalletBalance, clawdPrice)}</div>
            </div>
          </div>
        </div>
      )}

      <div className="mt-3 text-xs opacity-40">
        Fee contract:{" "}
        <a
          href={`https://basescan.org/address/${CLAIM_CONTRACT}`}
          target="_blank"
          rel="noreferrer"
          className="link"
        >
          {CLAIM_CONTRACT.slice(0, 10)}...{CLAIM_CONTRACT.slice(-6)}
        </a>
        {" • "}Direct: {OWNER_ADDRESS.slice(0, 8)}...{OWNER_ADDRESS.slice(-4)}
        {" • "}Bankr: {BANKR_ADDRESS.slice(0, 8)}...{BANKR_ADDRESS.slice(-4)}
      </div>
    </div>
  );
};
