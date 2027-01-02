import { useEffect, useRef, useState } from 'react';
import { Game } from './game/engine';
import { AudioPlayer } from './game/audio';
import { BgmPlayer } from './game/music';
import { createP1Input, createP2Input, INPUT_BITS } from './game/input';
import type { GameSnapshot } from './game/engine';

const TOUCH_BUTTONS = [
  { label: '◀', bit: INPUT_BITS.left, className: 'touch__left' },
  { label: '▶', bit: INPUT_BITS.right, className: 'touch__right' },
  { label: '▲', bit: INPUT_BITS.up, className: 'touch__jump' },
  { label: '▼', bit: INPUT_BITS.down, className: 'touch__down' },
  { label: '파워', bit: INPUT_BITS.power, className: 'touch__power' },
  { label: '옵션', bit: INPUT_BITS.extra, className: 'touch__extra' },
];

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<Game | null>(null);
  const audioRef = useRef<AudioPlayer | null>(null);
  const bgmRef = useRef<BgmPlayer | null>(null);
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
        const bgm = new BgmPlayer(audio);
        void bgm.load('/app/katsu/music/BGM.mid');
        bgmRef.current = bgm;
        const p1 = createP1Input();
        const p2 = createP2Input();
        audioRef.current = audio;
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
    // Menu always uses P1 input.
    if (!snap || snap.state === 'menu') {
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
      {ready && snapshot && (
        <div className="hud">
          <div>
            {snapshot.p1Score} : {snapshot.p2Score}
          </div>
          <div className="state">{snapshot.state}</div>
          {snapshot.state === 'menu' && (
            <div className="hint">
              ↑/↓ 모드 · ←/→ 점수 · Z/Enter 시작 · 1P D/G/R/F Z/X · 2P 방향키 Enter/Shift · {snapshot.winScore}점 ·{' '}
              {snapshot.powerOption ? '2P vs 2P' : snapshot.selection === 0 ? '1P vs CPU' : 'CPU vs 2P'}
            </div>
          )}
        </div>
      )}
      {ready && (
        <div className="touch-controls">
          {TOUCH_BUTTONS.map((b) => (
            <button
              key={b.label}
              type="button"
              className={`touch ${b.className}`}
              onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                setTouch(b.bit, true);
              }}
              onPointerUp={(e) => {
                e.preventDefault();
                setTouch(b.bit, false);
              }}
              onPointerCancel={() => setTouch(b.bit, false)}
              onPointerLeave={(e) => {
                if (e.buttons === 0) setTouch(b.bit, false);
              }}
            >
              {b.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
