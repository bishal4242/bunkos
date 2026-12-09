"use client";

import { useCallback, useRef, useState } from "react";

/**
 * New-order chime with the Web Audio API (no audio file). Browsers only allow sound after a
 * user gesture, so the kitchen screen shows an "enable sound" button once per session.
 */
export function useChime() {
  const ctx = useRef<AudioContext | null>(null);
  const [enabled, setEnabled] = useState(false);

  const enable = useCallback(async () => {
    ctx.current ??= new AudioContext();
    await ctx.current.resume();
    setEnabled(true);
  }, []);

  const play = useCallback(() => {
    const ac = ctx.current;
    if (!ac || ac.state !== "running") return;
    const now = ac.currentTime;
    [659.25, 987.77].forEach((freq, i) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.25, now + i * 0.16 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.16 + 0.5);
      osc.connect(gain).connect(ac.destination);
      osc.start(now + i * 0.16);
      osc.stop(now + i * 0.16 + 0.55);
    });
  }, []);

  return { enabled, enable, play };
}
