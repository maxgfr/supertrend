import { transformFileSync } from "@swc/core";
import { execFileSync } from "child_process";
import { supertrend, supertrendDetails } from "../supertrend";
import data from './mocks/data.json';

const toCandles = (closes: number[], spread = 1) =>
  closes.map((close) => ({ high: close + spread, low: close - spread, close }));

/**
 * Runs code on the `exports` of the library with little memory and time, in a
 * process of its own: NODE_OPTIONS would replace the memory limit of a worker.
 */
function runWithLimits(code: string): unknown {
  const source = `${transformFileSync("src/supertrend.ts").code}
    console.log(JSON.stringify(${code}));`;
  const limits = ["--max-old-space-size=26", "--max-semi-space-size=1"];
  const output = execFileSync(process.execPath, [...limits, "-e", source], {
    env: { ...process.env, NODE_OPTIONS: "" },
    stdio: "pipe",
    timeout: 4000,
    killSignal: "SIGKILL",
  });
  return JSON.parse(output.toString());
}

describe("supertrend", () => {

  it("should render good value", () => {
    expect(supertrend({
      initialArray: data,
      multiplier: 3,
      period: 10,
    })).toMatchSnapshot()
  });

  it("should use a period of 10 and a multiplier of 3 by default", () => {
    expect(supertrend({ initialArray: data })).toEqual(
      supertrend({ initialArray: data, period: 10, multiplier: 3 }),
    );
  });

  it("should return one value per candle after the first period", () => {
    expect(supertrend({ initialArray: data })).toHaveLength(data.length - 10);
    expect(supertrend({ initialArray: data.slice(0, 10) })).toEqual([]);
    expect(supertrend({ initialArray: [] })).toEqual([]);
  });

  it("should follow the bands of a known series", () => {
    // Every true range is 2, so the Wilder ATR is 2 and the bands are 3 away
    // from the middle of the candle (multiplier 1.5)
    const closes = [10, 11, 12, 13, 14, 15, 14, 13, 12, 11];
    const initialArray = closes.map((close) => ({
      high: close + 1,
      low: close - 1,
      close,
    }));
    expect(supertrend({ initialArray, period: 2, multiplier: 1.5 })).toEqual([
      0, 16, 16, 16, 16, 16, 15, 14,
    ]);
    expect(supertrend({ initialArray, period: 2, multiplier: 0.375 })).toEqual([
      0, 13.75, 13.25, 14.25, 14.75, 13.75, 12.75, 11.75,
    ]);
  });
});

describe("limits", () => {
  it("should not hold more than the values of a long history in memory", () => {
    const code = "exports.supertrend({ initialArray: new Array(300000).fill({ high: 11, low: 9, close: 10 }) }).length";
    expect(runWithLimits(code)).toBe(299990);
  });

  it("should return at once when the period is longer than the history", () => {
    // With a time limit, as this once never ended
    const candles = "new Array(50).fill({ high: 11, low: 9, close: 10 })";
    for (const input of ["[], period: 1e20", `${candles}, period: ${Number.MAX_VALUE}`]) {
      const code = `exports.supertrend({ initialArray: ${input} })`;
      expect(runWithLimits(code)).toEqual([]);
    }
  });

  it("should not overflow when the bands are finite", () => {
    // Exact values: the middle is 9.5e307, the average range 1e307
    const candle = { high: 1e308, low: 9e307, close: 9.5e307 };
    const initialArray = new Array(4).fill(candle);
    const [first, second] = supertrendDetails({ initialArray, period: 2, multiplier: 1 });
    expect(first).toMatchObject({ value: 0, upperBand: 0 });
    expect(first.lowerBand / 8.5e307).toBeCloseTo(1, 14);
    expect(second.value / 1.05e308).toBeCloseTo(1, 14);
    // The sum of ten ranges overflows too, not their average
    const wide = new Array(20).fill({ high: 1.2e308, low: 1e307, close: 5e307 });
    const points = supertrendDetails({ initialArray: wide, multiplier: 0.5 });
    expect(points[9].upperBand / 1.2e308).toBeCloseTo(1, 14);
    expect(points[9].lowerBand / 1e307).toBeCloseTo(1, 14);
  });

  it("should be proportional to the prices from the smallest to the largest", () => {
    const expected = supertrendDetails({ initialArray: data });
    // Powers of two: the results only change by their exponent
    [2 ** -900, 2 ** -40, 2 ** 40, 2 ** 895, 2 ** 1000].forEach((unit) => {
      const initialArray = data.map(({ high, low, close }) => ({
        high: high * unit,
        low: low * unit,
        close: close * unit,
      }));
      const points = supertrendDetails({ initialArray });
      expect(points.map(({ value }) => value / unit)).toEqual(
        expected.map(({ value }) => value),
      );
      expect(points.map(({ direction }) => direction)).toEqual(
        expected.map(({ direction }) => direction),
      );
    });
  });
});

describe("supertrendDetails", () => {
  it("should keep the trend when both bands meet", () => {
    // Both bands are 14 at the close of 15, and the prices never fall
    const initialArray = toCandles([10, 11, 12, 13, 14, 15, 16]);
    expect(supertrendDetails({ initialArray, period: 2, multiplier: 0.5 })).toEqual([
      { value: 0, direction: "down", upperBand: 0, lowerBand: 11 },
      { value: 14, direction: "down", upperBand: 14, lowerBand: 12 },
      { value: 14, direction: "down", upperBand: 14, lowerBand: 13 },
      { value: 14, direction: "up", upperBand: 14, lowerBand: 14 },
      { value: 15, direction: "up", upperBand: 17, lowerBand: 15 },
    ]);
  });

  it("should start with 0 and a downward trend for negative prices too", () => {
    const initialArray = toCandles([-1, -2, -3, -4, -5, -6]);
    expect(supertrendDetails({ initialArray, period: 2, multiplier: 0.375 })).toEqual([
      { value: 0, direction: "down", upperBand: 0, lowerBand: -3.75 },
      { value: -3.25, direction: "down", upperBand: -3.25, lowerBand: -3.75 },
      { value: -4.25, direction: "down", upperBand: -4.25, lowerBand: -5.75 },
      { value: -5.25, direction: "down", upperBand: -5.25, lowerBand: -5.75 },
    ]);
  });

  it("should follow negative prices like the same prices moved up", () => {
    // Exact in floating point: whole prices, and a multiplier that is a power of two
    const closes = Array.from({ length: 300 }, (_, i) =>
      Math.round(100 * Math.sin(i / 9) + 40 * Math.sin(i * 1.7)),
    );
    const compute = (shift: number) =>
      supertrendDetails({
        initialArray: toCandles(closes.map((close) => close + shift), 8),
        period: 1,
        multiplier: 0.5,
      }).slice(1);
    expect(compute(-4096)).toEqual(
      compute(4096).map(({ value, direction, upperBand, lowerBand }) => ({
        value: value - 8192,
        direction,
        upperBand: upperBand - 8192,
        lowerBand: lowerBand - 8192,
      })),
    );
  });

  it("should keep the trend when prices cross zero", () => {
    const compute = (shift: number) =>
      supertrendDetails({
        initialArray: toCandles([1, 1, 1, 5, -1].map((close) => close + shift)),
        period: 1,
        multiplier: 1.5,
      });
    expect(compute(10)[3]).toEqual({
      value: 8, direction: "up", upperBand: 19.5, lowerBand: 8,
    });
    expect(compute(0)).toEqual([
      { value: 0, direction: "down", upperBand: 0, lowerBand: 0 },
      { value: 4, direction: "down", upperBand: 4, lowerBand: 0 },
      { value: 0, direction: "up", upperBand: 4, lowerBand: 0 },
      // Not under the lower band, which was -2 behind the 0 shown so far
      { value: -2, direction: "up", upperBand: 9.5, lowerBand: -2 },
    ]);
  });

  const points = supertrendDetails({ initialArray: data });

  it("should have the same line as supertrend", () => {
    expect(points.map((point) => point.value)).toEqual(
      supertrend({ initialArray: data }),
    );
  });

  it("should put the line on the band of the trend", () => {
    // The first value is always 0
    points.slice(1).forEach(({ value, direction, upperBand, lowerBand }) => {
      expect(value).toBe(direction === "up" ? lowerBand : upperBand);
    });
  });

  it("should change direction where the reference does", () => {
    // Computed apart, with exact Wilder smoothing and TradingView's definition
    const flips = points
      .map((_, i) => i)
      .filter((i) => i > 0 && points[i].direction !== points[i - 1].direction);
    expect(flips).toHaveLength(48);
    expect(flips.slice(0, 6)).toEqual([78, 108, 121, 164, 203, 217]);
    expect(flips.slice(-3)).toEqual([2075, 2094, 2100]);
    expect(points[78].value).toBeCloseTo(1913.8597028333297, 8);
    expect(points[108].value).toBeCloseTo(2766.9958523723863, 8);
    expect(points[2134].value).toBeCloseTo(2923.7321810382755, 8);
    expect(points[2134].direction).toBe("down");
  });

  it("should return nothing without enough candles", () => {
    expect(supertrendDetails({ initialArray: data.slice(0, 10) })).toEqual([]);
  });
});

describe("invalid input", () => {
  const candle = { high: 2, low: 0, close: 1 };
  const candles = Array.from({ length: 14 }, () => candle);

  it.each([0, -1, 1.5, NaN])("should refuse a period of %s", (period) => {
    expect(() => supertrend({ initialArray: candles, period })).toThrow(
      new RangeError("period must be a positive integer"),
    );
  });

  it.each([-1, NaN, Infinity])("should refuse a multiplier of %s", (multiplier) => {
    expect(() => supertrend({ initialArray: candles, multiplier })).toThrow(
      new RangeError("multiplier must be a non-negative number"),
    );
  });

  it("should refuse prices that are not numbers, such as the strings of an exchange", () => {
    const text = { high: "2", low: "0", close: "1" } as unknown as typeof candle;
    expect(() => supertrend({ initialArray: [candle, text] })).toThrow(
      new TypeError("initialArray[1].high must be a finite number"),
    );
    expect(() =>
      supertrendDetails({ initialArray: [{ ...candle, close: NaN }] }),
    ).toThrow(new TypeError("initialArray[0].close must be a finite number"));
    // A hole left by `delete`
    const candlesWithHole = [candle, candle, candle];
    delete candlesWithHole[1];
    expect(() => supertrend({ initialArray: candlesWithHole })).toThrow(
      new TypeError("initialArray[1].high must be a finite number"),
    );
  });
});
