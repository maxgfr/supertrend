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
  return supertrendDetails(props).map((point) => point.value);
}

export function supertrendDetails(
  { initialArray, period = 10, multiplier = 3 }: SupertrendProps
): Array<SupertrendPoint> {
  if (!Number.isInteger(period) || period < 1) {
    throw new RangeError('period must be a positive integer');
  }
  if (!Number.isFinite(multiplier) || multiplier < 0) {
    throw new RangeError('multiplier must be a non-negative number');
  }
  initialArray.forEach((candle, i) => {
    for (const key of ['high', 'low', 'close'] as const) {
      if (!Number.isFinite(candle[key])) {
        throw new TypeError(`initialArray[${i}].${key} must be a finite number`);
      }
    }
  });

  const v = {
    high: [] as number[],
    low: [] as number[],
    close: [] as number[],
    period,
  };
  for (let i = 0; i < initialArray.length; i++) {
    v.high.push(initialArray[i].high);
    v.low.push(initialArray[i].low);
    v.close.push(initialArray[i].close);
  }
  const atr = ATR.calculate(v);

  const r = [...initialArray];

  for (let i = 0; i < period; i++) {
    r.shift();
  }

  const basicUpperBand = [];
  const basicLowerBand = [];
  for (let i = 0; i < r.length; i++) {
    basicUpperBand.push((r[i].high + r[i].low) / 2 + multiplier * atr[i]);
    basicLowerBand.push((r[i].high + r[i].low) / 2 - multiplier * atr[i]);
  }

  const finalUpperBand = [];
  const finalLowerBand = [];
  let previousFinalUpperBand = 0;
  let previousFinalLowerBand = 0;
  for (let i = 0; i < r.length; i++) {
    if (
      basicUpperBand[i] < previousFinalUpperBand ||
      (r[i - 1] && r[i - 1].close > previousFinalUpperBand)
    ) {
      finalUpperBand.push(basicUpperBand[i]);
    } else {
      finalUpperBand.push(previousFinalUpperBand);
    }
    if (
      basicLowerBand[i] > previousFinalLowerBand ||
      (r[i - 1] && r[i - 1].close < previousFinalLowerBand)
    ) {
      finalLowerBand.push(basicLowerBand[i]);
    } else {
      finalLowerBand.push(previousFinalLowerBand);
    }
    previousFinalUpperBand = finalUpperBand[i];
    previousFinalLowerBand = finalLowerBand[i];
  }

  const points: Array<SupertrendPoint> = [];
  let previousSuperTrend = 0;
  for (let i = 0; i < r.length; i++) {
    let nowSuperTrend = 0;
    let direction: SupertrendPoint['direction'] = 'down';
    if (
      previousSuperTrend == finalUpperBand[i - 1] &&
      r[i].close <= finalUpperBand[i]
    ) {
      nowSuperTrend = finalUpperBand[i];
    } else if (
      previousSuperTrend == finalUpperBand[i - 1] &&
      r[i].close > finalUpperBand[i]
    ) {
      nowSuperTrend = finalLowerBand[i];
      direction = 'up';
    } else if (
      previousSuperTrend == finalLowerBand[i - 1] &&
      r[i].close >= finalLowerBand[i]
    ) {
      nowSuperTrend = finalLowerBand[i];
      direction = 'up';
    } else if (
      previousSuperTrend == finalLowerBand[i - 1] &&
      r[i].close < finalLowerBand[i]
    ) {
      nowSuperTrend = finalUpperBand[i];
    }
    points.push({
      value: nowSuperTrend,
      direction,
      upperBand: finalUpperBand[i],
      lowerBand: finalLowerBand[i],
    });
    previousSuperTrend = nowSuperTrend;
  }

  return points;
}
