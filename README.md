# Meteora DLMM Pro — On-Chain Wallet Directory

Static public dashboard listing Solana wallets interacting with the Meteora DLMM Pro program (`dPro1D5wiqnGMH8vMDG23jh35btTHoWdyqXjqkqxe8n`).

## Data Sources

- **On-chain accounts (Solana Mainnet RPC):** `Pool` creators, open `PositionArray` LP NFT holders, and open `LimitOrder` NFT holders.
- **Recent on-chain transactions:** Parsed DLMM Pro instructions (`open_position`, `close_position`, `add_liquidity*`, `remove_liquidity*`, `claim_fee`, limit orders) to capture closed-position activity.
- **Meteora DLMM Pro API (`dlmm-pro.datapi.meteora.ag`):** Open & closed position counts, all-time deposits, withdrawals, cumulative fees earned, and realized/unrealized PnL per wallet.
- **Meteora Waitlist API (`waitlist-api.meteora.ag`):** Off-chain private beta whitelist verification (`whitelisted` / `onWaitlist`) and total waitlist counter.
