// Solana 1H momentum paper-trading bot for the make.fun free bounty.
// Protocol: agent-fun/bars-replay/v1 via vendor/makefun-bars.ts.
// Strategy, in plain terms:
//   - On hello, remember the universe; on each batch, record every symbol's bar close.
//   - Every 12 bars (once 12 bars of history exist), rank symbols by 12-bar return.
//   - Hold at most 2 symbols, only ones whose 12-bar return is positive; else sit in cash.
//   - Sell holdings that fall out of the target set; buys go out on the next batch so
//     sell proceeds have landed. Spend at most 80% of cash, split evenly, respecting
//     the hello caps (max weight, max orders per bar, minimum notional).
// Deterministic: no clock, no randomness, ties broken by universe order.

import { BPS, runBars, type BarsState, type OrderInput } from './vendor/makefun-bars.ts';

const LOOKBACK = 12; // bars of history used to rank momentum
const REBALANCE_EVERY = 12; // bars between rebalances
const MAX_HOLDINGS = 2;
const SLIPPAGE_BPS = 10_000; // accept the modelled fill; size is what costs, not the bound

const closes = new Map<string, (bigint | null)[]>();
let nextRebalanceAt = LOOKBACK;
let pendingBuys: string[] | null = null;
let peakEquity = 0n; // highest equity seen; used by the drawdown guard below

function targetSymbols(state: BarsState, seq: number): string[] {
  const scored: { symbol: string; now: bigint; before: bigint }[] = [];
  for (const { symbol } of state.hello.symbols) {
    const series = closes.get(symbol) ?? [];
    const now = series[seq];
    const before = series[seq - LOOKBACK];
    if (now != null && before != null && now > before) scored.push({ symbol, now, before });
  }
  scored.sort((a, b) => {
    const left = a.now * b.before;
    const right = b.now * a.before;
    return left > right ? -1 : left < right ? 1 : 0;
  });
  const limit = Math.min(MAX_HOLDINGS, state.hello.caps.max_open_positions, state.hello.caps.max_orders_per_bar);
  return scored.slice(0, limit).map((entry) => entry.symbol);
}

function buyOrders(state: BarsState, wanted: string[]): OrderInput[] {
  const room = MAX_HOLDINGS - state.positions.size;
  const fresh = wanted.filter((symbol) => !state.positions.has(symbol) && state.close(symbol) !== null).slice(0, Math.max(room, 0));
  if (fresh.length === 0) return [];
  // Keep a 20% cash reserve; in a >10% drawdown from peak equity, halve new buying.
  const inDrawdown = peakEquity > 0n && state.equity * 10n < peakEquity * 9n;
  const budget = inDrawdown ? (state.cash * 2n) / 5n : (state.cash * 4n) / 5n;
  const evenShare = budget / BigInt(fresh.length);
  const weightCap = (BigInt(state.hello.caps.max_weight_bps) * state.equity) / BPS;
  const notional = evenShare < weightCap ? evenShare : weightCap;
  if (notional < BigInt(state.hello.fees.min_notional_quote_units)) return [];
  return fresh.map((symbol) => ({ side: 'buy' as const, symbol, notional_quote_units: notional, max_slippage_bps: SLIPPAGE_BPS }));
}

await runBars({
  onHello(state) {
    nextRebalanceAt = Math.max(LOOKBACK, state.warmupBars);
  },
  onBatch(state, batch) {
    if (state.equity > peakEquity) peakEquity = state.equity;
    for (const { symbol } of state.hello.symbols) {
      const series = closes.get(symbol) ?? [];
      series.push(state.close(symbol));
      closes.set(symbol, series);
    }
    if (pendingBuys !== null) {
      const orders = buyOrders(state, pendingBuys);
      pendingBuys = null;
      return orders;
    }
    if (batch.seq < nextRebalanceAt) return [];
    nextRebalanceAt = batch.seq + REBALANCE_EVERY;
    const wanted = targetSymbols(state, batch.seq);
    const sells: OrderInput[] = [...state.positions]
      .filter(([symbol]) => !wanted.includes(symbol))
      .map(([symbol, position]) => ({ side: 'sell' as const, symbol, qty: position.qty, max_slippage_bps: SLIPPAGE_BPS }));
    if (sells.length > 0) {
      pendingBuys = wanted;
      return sells;
    }
    return buyOrders(state, wanted);
  },
});
