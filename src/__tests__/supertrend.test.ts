import { supertrend, supertrendDetails } from "../supertrend";
import data from './mocks/data.json';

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

describe("supertrendDetails", () => {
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
  });
});
