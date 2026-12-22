import { useEffect, useRef } from 'react';

interface SpectrumVisualizerProps {
  analyser: AnalyserNode | null;
  isPlaying: boolean;
  themePolarity: 'dark' | 'light';
  className?: string;
}

export function SpectrumVisualizer({
  analyser,
  isPlaying,
  themePolarity,
  className = '',
}: SpectrumVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let phase = 0;
    const barCount = 44;
    const smoothed = new Float32Array(barCount);
    const freqData = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;

    const renderFrame = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const targetW = Math.max(200, Math.floor(rect.width * dpr));
      const targetH = Math.max(40, Math.floor(rect.height * dpr));

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      let hasSignal = false;
      if (analyser && freqData && isPlaying) {
        analyser.getByteFrequencyData(freqData);
        for (let i = 0; i < Math.min(24, freqData.length); i += 1) {
          if (freqData[i] > 2) {
            hasSignal = true;
            break;
          }
        }
      }

      phase += isPlaying ? 0.045 : 0.01;
      const gap = canvas.width / barCount;
      const barWidth = Math.max(2 * dpr, gap * 0.48);

      for (let i = 0; i < barCount; i += 1) {
        let targetNorm = 0.08;

        if (isPlaying) {
          if (hasSignal && freqData) {
            // Logarithmic musical mapping across active bins (1..42)
            const t = i / (barCount - 1);
            const maxUsefulBin = Math.min(freqData.length - 1, 46);
            const binIndex = Math.min(
              maxUsefulBin,
              Math.max(1, Math.floor(Math.pow(maxUsefulBin, t)))
            );
            const rawVal = freqData[binIndex] / 255;
            const neighborVal = freqData[Math.max(0, binIndex - 1)] / 255;
            targetNorm = Math.max(0.1, (rawVal * 0.7 + neighborVal * 0.3) * 1.15);
          } else {
            // Smooth organic harmonic wave when playing streams without raw FFT access
            const waveA = Math.sin(phase * 1.4 + i * 0.34) * 0.28;
            const waveB = Math.cos(phase * 0.9 - i * 0.21) * 0.22;
            const envelope = 1 - Math.abs(i / barCount - 0.45) * 0.85;
            targetNorm = Math.max(0.1, (0.42 + waveA + waveB) * envelope);
          }
        } else {
          targetNorm = 0.06 + Math.sin(phase + i * 0.25) * 0.015;
        }

        const lerpRate = prefersReducedMotion ? 1 : 0.18;
        smoothed[i] = smoothed[i] + (targetNorm - smoothed[i]) * lerpRate;

        const barH = Math.max(3 * dpr, smoothed[i] * (canvas.height * 0.85));
        const x = i * gap + (gap - barWidth) / 2;
        const y = (canvas.height - barH) / 2;

        const alpha = isPlaying ? 0.35 + smoothed[i] * 0.65 : 0.22;
        ctx.fillStyle =
          themePolarity === 'dark'
            ? `rgba(255, 255, 255, ${alpha.toFixed(3)})`
            : `rgba(12, 12, 14, ${alpha.toFixed(3)})`;

        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, barWidth / 2);
        ctx.fill();
      }

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [analyser, isPlaying, themePolarity]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="audio-spectrum-canvas"
      className={`w-full h-14 block ${className}`}
      aria-label="Live audio frequency visualizer"
    />
  );
}
