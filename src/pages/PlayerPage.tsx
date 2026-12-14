import { useEffect, useRef, useState } from "react";
import { Pause, Play, Repeat, Repeat1, SkipBack, SkipForward } from "lucide-react";
import { music } from "../content";
import { PageHead } from "../lib/seo";
import { PlayerWaveform } from "../components/PlayerWaveform";

type RepeatMode = "none" | "all" | "one";

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60);
  return `${minutes}:${rest.toString().padStart(2, "0")}`;
}

export function PlayerPage() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>("none");
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const graphRef = useRef<{ ctx: AudioContext; analyser: AnalyserNode } | null>(null);

  const track = music[index];

  const indexRef = useRef(index);
  const playingRef = useRef(playing);
  indexRef.current = index;
  playingRef.current = playing;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === " ") {
        event.preventDefault();
        if (!playingRef.current) ensureAudioGraph();
        setPlaying((value) => !value);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        ensureAudioGraph();
        setIndex((i) => (i - 1 + music.length) % music.length);
        setPlaying(true);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        ensureAudioGraph();
        setIndex((i) => (i + 1) % music.length);
        setPlaying(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const ensureAudioGraph = () => {
    const current = graphRef.current;
    if (current) {
      void current.ctx.resume();
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;

    let ctx: AudioContext | undefined;
    try {
      ctx = new AudioContext();
      const source = ctx.createMediaElementSource(audio);
      const node = ctx.createAnalyser();
      node.fftSize = 2048;
      node.smoothingTimeConstant = 0;
      source.connect(node);
      node.connect(ctx.destination);
      graphRef.current = { ctx, analyser: node };
      setAnalyser(node);
      void ctx.resume();
    } catch {
      void ctx?.close();
    }
  };

  useEffect(() => {
    return () => {
      const graph = graphRef.current;
      graphRef.current = null;
      void graph?.ctx.close();
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      void audio.play().catch(() => setPlaying(false));
    } else {
      audio.pause();
    }
  }, [playing, index]);

  if (!track) {
    return (
      <>
        <PageHead title="Player" description="음악 플레이어" pathname="/player/" />
        <div className="empty">
          <h1 className="empty__title">재생할 음악이 없습니다</h1>
          <p className="empty__text">assets/music 에 오디오 파일을 추가해 주세요.</p>
        </div>
      </>
    );
  }

  const select = (nextIndex: number) => {
    ensureAudioGraph();
    setIndex(nextIndex);
    setPlaying(true);
  };

  const step = (delta: number) => {
    select((index + delta + music.length) % music.length);
  };

  const cycleRepeat = () => {
    setRepeat((mode) => (mode === "none" ? "all" : mode === "all" ? "one" : "none"));
  };

  const onEnded = () => {
    const audio = audioRef.current;
    if (repeat === "one" && audio) {
      audio.currentTime = 0;
      void audio.play();
      return;
    }
    if (index < music.length - 1) {
      select(index + 1);
      return;
    }
    if (repeat === "all") {
      select(0);
      return;
    }
    setPlaying(false);
  };

  const repeatLabel =
    repeat === "none" ? "반복 없음" : repeat === "all" ? "전체 반복" : "한 곡 반복";

  return (
    <>
      <PageHead title="Player" description="블로그에 모아 둔 음악 플레이어" pathname="/player/" />
      <header className="page-head">
        <h1 className="page-head__title">Player</h1>
        <p className="page-head__desc">{music.length}곡을 브라우저에서 재생합니다.</p>
      </header>

      <div className="player">
        <ol className="track-list" aria-label="재생 목록">
          {music.map((item, itemIndex) => (
            <li key={item.src}>
              <button
                type="button"
                className="track"
                onClick={() => select(itemIndex)}
                aria-current={itemIndex === index}
              >
                <span className="track__index">
                  {itemIndex === index && playing ? "▶" : String(itemIndex + 1).padStart(2, "0")}
                </span>
                <span className="track__name">{item.name}</span>
              </button>
            </li>
          ))}
        </ol>

        <aside className="player__bar" aria-label="재생">
          <input
            className="player__range"
            type="range"
            min={0}
            max={duration || 0}
            step={1}
            value={Math.min(time, duration || 0)}
            onChange={(event) => {
              const nextTime = Number(event.target.value);
              setTime(nextTime);
              if (audioRef.current) audioRef.current.currentTime = nextTime;
            }}
            aria-label="재생 위치"
          />

          <div className="player__info">
            <p className="player__now">Now playing</p>
            <h2 className="player__title">{track.name}</h2>
          </div>

          <div className="player__row">
            <span className="player__time">
              {formatTime(time)} / {formatTime(duration)}
            </span>

            <div className="player__controls">
              <button type="button" className="icon-btn" onClick={() => step(-1)} aria-label="이전 곡">
                <SkipBack className="icon" size={18} strokeWidth={1.75} aria-hidden="true" />
              </button>
              <span className="player__play-wrap">
                <button
                  type="button"
                  className="icon-btn player__play"
                  onClick={() => {
                    if (!playing) ensureAudioGraph();
                    setPlaying((value) => !value);
                  }}
                  aria-label={playing ? "일시정지" : "재생"}
                >
                  {playing ? (
                    <Pause className="icon" size={20} strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <Play className="icon" size={20} strokeWidth={1.75} aria-hidden="true" />
                  )}
                </button>
                <PlayerWaveform analyser={analyser} playing={playing} />
              </span>
              <button type="button" className="icon-btn" onClick={() => step(1)} aria-label="다음 곡">
                <SkipForward className="icon" size={18} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              className="icon-btn player__repeat"
              onClick={cycleRepeat}
              aria-label={`반복: ${repeatLabel}`}
              title={`반복: ${repeatLabel}`}
              style={repeat === "none" ? undefined : { color: "var(--accent)" }}
            >
              {repeat === "one" ? (
                <Repeat1 className="icon" size={18} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Repeat className="icon" size={18} strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          </div>

          <audio
            ref={audioRef}
            src={track.src}
            preload="metadata"
            onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
            onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
            onEnded={onEnded}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
          />
        </aside>
      </div>
    </>
  );
}
