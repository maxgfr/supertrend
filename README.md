# supertrend

The Super Trend indicator, is a trending indicator that can be used to identify if the price is in an upward or downward trend. If the price is above the line then it acts as a point of support, and if below the line it acts as a point of resistance. The indicator is based on the ATR indicator, and is used to identify the trend direction and strength.

## Installation

```bash
yarn add supertrend
```

## Usage

```typescript
import { supertrend } from 'supertrend';

const closes = [10, 11, 12, 13, 14, 15, 14, 13, 12, 11];

supertrend({
  initialArray: closes.map((close) => ({ high: close + 1, low: close - 1, close })),
  multiplier: 0.375, // default: 3
  period: 2, // default: 10
});
// => [ 0, 13.75, 13.25, 14.25, 14.75, 13.75, 12.75, 11.75 ]
```

The result has one value per candle, starting after the first `period` candles, and its first value is always `0`. A value below the close is a support (upward trend), a value above it is a resistance (downward trend).

The ATR uses Wilder's smoothing. The bands need a few candles to settle, so give more history than the values you need.
