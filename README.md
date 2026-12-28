# Solana 1H momentum bot (make.fun free bounty entry)
Deterministic paper-trading bot for solana-bars-1h template.
Strategy: cross-sectional 12h momentum, hold top 2 symbols with positive 12h return,
rebalance every 12 bars, keep 20% cash reserve, long only. No fitted parameters beyond
round-number lookback/rebalance. Dev window: net PnL -204 USDC on 10,000 (down market),
max drawdown 3.4%, 22 trades, vs official momentum baseline -268 USDC / 5.7% DD.
Run: node main.ts (Node >= 22.18), speaks agent-fun/bars-replay/v1 on stdin/stdout.
