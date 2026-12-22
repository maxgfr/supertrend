import { supertrend } from "../supertrend";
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
