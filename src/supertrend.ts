import { ATR } from 'technicalindicators';

export type SupertrendProps = {
  initialArray: Array<{
    high: number;
    low: number;
    close: number;
  }>,
  period?: number,
  multiplier?: number,
}

export type SupertrendPoint = {
  /** The Supertrend line: the lower band in an upward trend, the upper band otherwise */
  value: number,
  /** `up` when the line is a support, `down` when it is a resistance */
  direction: 'up' | 'down',
  upperBand: number,
  lowerBand: number,
}

export function supertrend(props: SupertrendProps): Array<number> {
  const values: Array<number> = [];
  forEachPoint(props, (value) => values.push(value));
  return values;
}

export function supertrendDetails(props: SupertrendProps): Array<SupertrendPoint> {
  const points: Array<SupertrendPoint> = [];
  forEachPoint(props, (value, direction, upperBand, lowerBand) =>
    points.push({ value, direction, upperBand, lowerBand })
  );
  return points;
}

// Gives the points one by one: a long history of plain values does not have to
// hold an object for each of them in memory
function forEachPoint(
  { initialArray, period = 10, multiplier = 3 }: SupertrendProps,
  visit: (
    value: number,
    direction: SupertrendPoint['direction'],
    upperBand: number,
    lowerBand: number
  ) => void
): void {
  if (!Number.isInteger(period) || period < 1) {
    throw new RangeError('period must be a positive integer');
  }
  if (!Number.isFinite(multiplier) || multiplier < 0) {
    throw new RangeError('multiplier must be a non-negative number');
  }
  let largest = 0;
  for (let i = 0; i < initialArray.length; i++) {
    for (const key of ['high', 'low', 'close'] as const) {
      const price = initialArray[i]?.[key];
      if (!Number.isFinite(price)) {
        throw new TypeError(`initialArray[${i}].${key} must be a finite number`);
      }
      largest = Math.max(largest, Math.abs(price));
    }
  }
  if (initialArray.length <= period) {
    return;
  }

  // The bands are proportional to the prices. Near the largest double, a sum of
  // prices or of ranges overflows: compute with smaller prices, exactly as a
  // power of two only changes the exponent
  const scale = largest > 2 ** 900 ? 2 ** -64 : 1;
  const high = initialArray.map((candle) => candle.high * scale);
  const low = initialArray.map((candle) => candle.low * scale);
  const close = initialArray.map((candle) => candle.close * scale);
  const atr = ATR.calculate({ high, low, close, period });

  let direction: SupertrendPoint['direction'] = 'down';
  let upperBand = 0;
  let lowerBand = 0;
  // A first lower band under 0 is shown as 0 until a band above 0 or a negative
  // price comes. The prices are compared with the real one: with the 0, any price
  // under it would turn the trend
  let isFloored = false;
  for (let i = period; i < close.length; i++) {
    const middle = (high[i] + low[i]) / 2;
    const distance = multiplier * atr[i - period];
    const basicUpperBand = middle + distance;
    const basicLowerBand = middle - distance;

    if (i === period) {
      // By convention, the first value and the first upper band are 0, and the
      // first lower band is not under 0 unless the price is
      lowerBand = basicLowerBand;
      isFloored = lowerBand < 0 && close[i] >= 0;
      visit(0, direction, 0, isFloored ? 0 : lowerBand / scale);
      continue;
    }

    // The 0 of the first upper band is not a price: the second one replaces it
    if (
      i === period + 1 ||
      basicUpperBand < upperBand ||
      close[i - 1] > upperBand
    ) {
      upperBand = basicUpperBand;
    }
    if (basicLowerBand > lowerBand || close[i - 1] < lowerBand) {
      lowerBand = basicLowerBand;
    }

    if (direction === 'down' && close[i] > upperBand) {
      direction = 'up';
    } else if (direction === 'up' && close[i] < lowerBand) {
      direction = 'down';
    }
    isFloored = isFloored && basicLowerBand <= 0 && close[i] >= 0;
    const shownLowerBand = isFloored ? 0 : lowerBand;
    visit(
      (direction === 'up' ? shownLowerBand : upperBand) / scale,
      direction,
      upperBand / scale,
      shownLowerBand / scale
    );
  }
}
