"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";

/**
 * Steps through `count` items every `ms`. It stops for good once the visitor picks one or calls
 * `stop`, and never starts when the device asks for reduced motion.
 */
export function useRotation(count: number, ms: number) {
  const still = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [stopped, setStopped] = useState(false);
  const running = !stopped && !still && count > 1;

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % count), ms);
    return () => clearInterval(timer);
  }, [running, count, ms]);

  const stop = () => setStopped(true);
  return {
    index,
    running,
    stop,
    pick: (i: number) => {
      setIndex(i);
      stop();
    },
  };
}
