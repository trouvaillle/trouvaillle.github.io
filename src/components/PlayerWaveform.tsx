import { useEffect, useRef, useState } from "react";

const SIZE = 80;
const CENTER = SIZE / 2;
const BASE_RADIUS = 24;
const MAX_EXTRA = 10;
const POINTS = 160;

export function PlayerWaveform({
  analyser,
  playing,
}: {
  analyser: AnalyserNode | null;
  playing: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dark, setDark] = useState(
    () => typeof document !== "undefined" && document.documentElement.dataset.theme === "dark",
  );

  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setDark(root.dataset.theme === "dark");
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = SIZE * dpr;
    canvas.height = SIZE * dpr;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.imageSmoothingEnabled = false;

    const color = dark ? "#ffffff" : "#000000";
    const data = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;

    const drawBase = () => {
      context.beginPath();
      context.arc(CENTER, CENTER, BASE_RADIUS, 0, Math.PI * 2);
      context.strokeStyle = color;
      context.globalAlpha = 0.22;
      context.lineWidth = 1;
      context.stroke();
      context.globalAlpha = 1;
    };

    const draw = () => {
      context.clearRect(0, 0, SIZE, SIZE);
      drawBase();

      if (playing && analyser && data && !reduced) {
        analyser.getByteFrequencyData(data);
        const nyquist = analyser.context.sampleRate / 2;

        context.beginPath();
        for (let i = 0; i <= POINTS; i++) {
          const t = i / POINTS;
          const frequency = 20 * Math.pow(1000, t);
          const bin = Math.min(
            data.length - 1,
            Math.round((frequency / nyquist) * data.length),
          );
          const level = data[bin] / 255;
          const radius = BASE_RADIUS + Math.pow(level, 1.5) * MAX_EXTRA;
          const angle = -Math.PI / 2 + t * Math.PI * 2;
          const x = CENTER + Math.cos(angle) * radius;
          const y = CENTER + Math.sin(angle) * radius;
          if (i === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
        }
        context.closePath();
        context.strokeStyle = color;
        context.globalAlpha = 0.9;
        context.lineWidth = 1;
        context.stroke();
        context.globalAlpha = 1;
        frame = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => cancelAnimationFrame(frame);
  }, [analyser, playing, dark]);

  return (
    <canvas
      ref={canvasRef}
      className="player__wave"
      width={SIZE}
      height={SIZE}
      aria-hidden="true"
    />
  );
}
