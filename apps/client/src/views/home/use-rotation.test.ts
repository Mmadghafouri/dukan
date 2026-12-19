import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useRotation } from "./use-rotation";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test("goes round every few seconds and stops on the visitor's pick", () => {
  const { result } = renderHook(() => useRotation(3, 1000));
  expect(result.current.index).toBe(0);
  act(() => vi.advanceTimersByTime(2000));
  expect(result.current.index).toBe(2);
  act(() => vi.advanceTimersByTime(1000));
  expect(result.current.index).toBe(0);
  act(() => result.current.pick(1));
  act(() => vi.advanceTimersByTime(5000));
  expect(result.current).toMatchObject({ index: 1, running: false });
});
