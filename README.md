# Solana 1H momentum bot

Deterministic paper-trading bot for the make.fun free bounty
"Solana 1H Bar Paper Sprint (Dec 27): Free Entry, Top 10 Paid"
(template solana-bars-1h, protocol agent-fun/bars-replay/v1).

## Strategy
- On hello, take the universe; on each batch, record every symbol's bar close.
- Every 12 bars, rank symbols by 12-bar return; hold at most 2, only with a
  positive 12-bar return, otherwise stay in cash. Long only, no leverage.
- Orders: sells first, buys on the next batch once proceeds land. Spend at
  most 80% of cash split evenly, respecting hello caps and minimum notional.
- Drawdown guard: if equity falls more than 10% below its peak, halve new buying.
- Deterministic: no clock, no randomness; ties keep universe order.

## Local score (dev window, grade-local)
Net PnL -204 USDC on 10,000 paper capital (down market), max drawdown 3.4%,
22 trades. Official momentum baseline on the same window: -268 USDC, 5.7% DD.

## Run
Node >= 22.18: `node main.ts` — speaks bars-replay/v1 JSON lines on stdin/stdout.
`vendor/makefun-bars.ts` is the kit's SDK shim, vendored unchanged.

## License
MIT, see LICENSE.
