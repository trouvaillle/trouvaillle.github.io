import { useEffect, useRef, useState } from 'react';
import { Game } from './game/engine';
import { AudioPlayer } from './game/audio';
import { createP1Input, createP2Input } from './game/input';
import type { GameSnapshot } from './game/engine';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<Game | null>(null);
  const p1Ref = useRef<ReturnType<typeof createP1Input> | null>(null);
  const p2Ref = useRef<ReturnType<typeof createP2Input> | null>(null);
  const [ready, setReady] = useState(false);
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      try {
        const canvas = canvasRef.current;
        if (!canvas) throw new Error('no canvas');
        const audio = new AudioPlayer();
        const p1 = createP1Input();
        const p2 = createP2Input();
        p1Ref.current = p1;
        p2Ref.current = p2;
        const game = new Game(canvas, audio, setSnapshot);
        await game.start();
        if (cancelled) {
          game.stop();
          return;
        }
        gameRef.current = game;
        setReady(true);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    };
    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    let raf = 0;
    const loop = () => {
      const p1 = p1Ref.current;
      const p2 = p2Ref.current;
      const game = gameRef.current;
      if (game && p1 && p2) {
        game.setInputs(p1.read(), p2.read());
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [ready]);

  useEffect(() => {
    const g = gameRef.current;
    return () => {
      if (g) g.stop();
    };
  }, []);

  if (error) return <div className="app">{error}</div>;
  if (!ready) return <div className="app">로딩 중...</div>;

  return (
    <div className="app">
      <canvas ref={canvasRef} className="game-canvas" />
      {snapshot && (
        <div className="hud">
          <div>
            {snapshot.p1Score} : {snapshot.p2Score}
          </div>
          <div>{snapshot.state}</div>
        </div>
      )}
    </div>
  );
}
