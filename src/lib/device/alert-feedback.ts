export function triggerAlertFeedback(urgent = false) {
  if (
    typeof navigator !== "undefined" &&
    typeof navigator.vibrate === "function"
  ) {
    try {
      navigator.vibrate(urgent ? [300, 100, 300, 100, 400] : [200, 100, 200]);
    } catch {
      // Ignore if vibration blocked
    }
  }

  if (typeof window !== "undefined") {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = urgent ? "square" : "sine";
      osc.frequency.setValueAtTime(urgent ? 880 : 660, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
      osc.onended = () => {
        void ctx.close().catch(() => null);
      };
    } catch {
      // Ignore if AudioContext requires gesture
    }
  }
}
