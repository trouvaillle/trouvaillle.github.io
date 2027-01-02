import { useEffect, useRef, useState } from 'react';
import { Game } from './game/engine';
import { AudioPlayer } from './game/audio';
import { BgmPlayer } from './game/music';
import { createP1Input, createP2Input, INPUT_BITS } from './game/input';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<Game | null>(null);
  const audioRef = useRef<AudioPlayer | null>(null);
  const bgmRef = useRef<BgmPlayer | null>(null);
  const p1Ref = useRef<ReturnType<typeof createP1Input> | null>(null);
  const p2Ref = useRef<ReturnType<typeof createP2Input> | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      try {
        const canvas = canvasRef.current;
        if (!canvas) throw new Error('no canvas');
        const audio = new AudioPlayer();
        const bgm = new BgmPlayer(audio);
        void bgm.load('/app/katsu/music/BGM.mid');
        bgmRef.current = bgm;
        const p1 = createP1Input();
        const p2 = createP2Input();
        audioRef.current = audio;
        p1Ref.current = p1;
        p2Ref.current = p2;
        const game = new Game(canvas, audio, () => {});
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
    return () => {
      gameRef.current?.stop();
      p1Ref.current?.dispose();
      p2Ref.current?.dispose();
      bgmRef.current?.dispose();
      audioRef.current?.dispose();
    };
  }, []);

  const setTouch = (bit: number, down: boolean): void => {
    const snap = gameRef.current?.snapshot();
    // Menu and option panel always use P1 input.
    if (!snap || snap.state === 'menu' || snap.optionsOpen) {
      p1Ref.current?.setVirtual(bit, down);
      return;
    }
    // Route touch to the human-controlled side(s).
    if (!snap.p1Computer) p1Ref.current?.setVirtual(bit, down);
    if (!snap.p2Computer) p2Ref.current?.setVirtual(bit, down);
  };

  return (
    <div className="app">
      <canvas ref={canvasRef} className="game-canvas" />
      {!ready && !error && <div className="status">로딩 중...</div>}
      {error && <div className="status">{error}</div>}
      {ready && (
        <div className="touch-controls">
          {/* Left cluster: movement */}
          <div className="touch-cluster touch-cluster--left">
            <button
              type="button"
              className="touch touch__left"
              onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setTouch(INPUT_BITS.left, true); }}
              onPointerUp={(e) => { e.preventDefault(); setTouch(INPUT_BITS.left, false); }}
              onPointerCancel={() => setTouch(INPUT_BITS.left, false)}
              onPointerLeave={(e) => { if (e.buttons === 0) setTouch(INPUT_BITS.left, false); }}
            >
              ◀
            </button>
            <button
              type="button"
              className="touch touch__right"
              onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setTouch(INPUT_BITS.right, true); }}
              onPointerUp={(e) => { e.preventDefault(); setTouch(INPUT_BITS.right, false); }}
              onPointerCancel={() => setTouch(INPUT_BITS.right, false)}
              onPointerLeave={(e) => { if (e.buttons === 0) setTouch(INPUT_BITS.right, false); }}
            >
              ▶
            </button>
          </div>
          {/* Center: option */}
          <div className="touch-cluster touch-cluster--center">
            <button
              type="button"
              className="touch touch__extra"
              onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setTouch(INPUT_BITS.extra, true); }}
              onPointerUp={(e) => { e.preventDefault(); setTouch(INPUT_BITS.extra, false); }}
              onPointerCancel={() => setTouch(INPUT_BITS.extra, false)}
              onPointerLeave={(e) => { if (e.buttons === 0) setTouch(INPUT_BITS.extra, false); }}
            >
              옵션
            </button>
          </div>
          {/* Right cluster: jump, down, power */}
          <div className="touch-cluster touch-cluster--right">
            <button
              type="button"
              className="touch touch__jump"
              onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setTouch(INPUT_BITS.up, true); }}
              onPointerUp={(e) => { e.preventDefault(); setTouch(INPUT_BITS.up, false); }}
              onPointerCancel={() => setTouch(INPUT_BITS.up, false)}
              onPointerLeave={(e) => { if (e.buttons === 0) setTouch(INPUT_BITS.up, false); }}
            >
              ▲
            </button>
            <button
              type="button"
              className="touch touch__down"
              onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setTouch(INPUT_BITS.down, true); }}
              onPointerUp={(e) => { e.preventDefault(); setTouch(INPUT_BITS.down, false); }}
              onPointerCancel={() => setTouch(INPUT_BITS.down, false)}
              onPointerLeave={(e) => { if (e.buttons === 0) setTouch(INPUT_BITS.down, false); }}
            >
              ▼
            </button>
            <button
              type="button"
              className="touch touch__power"
              onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setTouch(INPUT_BITS.power, true); }}
              onPointerUp={(e) => { e.preventDefault(); setTouch(INPUT_BITS.power, false); }}
              onPointerCancel={() => setTouch(INPUT_BITS.power, false)}
              onPointerLeave={(e) => { if (e.buttons === 0) setTouch(INPUT_BITS.power, false); }}
            >
              파워
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
