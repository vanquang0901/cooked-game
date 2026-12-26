"use client";

import { useEffect, useRef, useState } from "react";
import { gameFont } from "./font";
import { Game } from "./runtime/game";
import { hud, useHud } from "./store";
import { GameContext } from "./ui/bits";
import s from "./ui/chaos.module.css";
import { Countdown, GameHUD } from "./ui/GameHUD";
import { LandMap, LevelIntro, LevelResults, MainMenu, PauseMenu, WorldMap } from "./ui/Menus";

/**
 * Gốc của game. Canvas 3D do `Game` tự tạo và tự vẽ; React chỉ dựng menu và HUD
 * đè lên trên, dựa vào kho `hud` mà vòng lặp game cập nhật.
 */
export default function CookingChaos() {
  const hostRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [error, setError] = useState<string | null>(null);
  const screen = useHud((h) => h.screen);

  useEffect(() => {
    const host = hostRef.current;
    const overlay = overlayRef.current;
    if (!host || !overlay) return;
    let instance: Game | null = null;
    let cancelled = false;

    const boot = async () => {
      // Chờ font tải xong để biển hiệu vẽ trên canvas dùng đúng kiểu chữ (tối đa 1,5 giây).
      try {
        const family = getComputedStyle(host).fontFamily;
        await Promise.race([document.fonts.load(`800 40px ${family}`, "Phở"), new Promise((r) => setTimeout(r, 1500))]);
      } catch {
        // Không tải được font thì vẫn chơi bình thường với font dự phòng.
      }
      if (cancelled) return;
      try {
        instance = new Game(host, overlay);
        // Chỉ khi phát triển: mở một tay nắm để soi trạng thái game từ console.
        if (process.env.NODE_ENV !== "production") (window as unknown as { __chaos?: Game }).__chaos = instance;
        setGame(instance);
      } catch (e) {
        console.error(e);
        setError("Trình duyệt này chưa bật WebGL nên chưa dựng được căn bếp 3D.");
      }
    };
    void boot();

    return () => {
      cancelled = true;
      instance?.dispose();
      hud.reset();
    };
  }, []);

  const inGame = screen === "countdown" || screen === "playing" || screen === "paused";

  return (
    <div ref={hostRef} className={`${s.root} ${gameFont.className}`}>
      <div ref={overlayRef} className={s.layer} aria-hidden />
      {error ? (
        <div className={s.scrim}>
          <div className={`${s.paper} max-w-md p-6 text-center text-[18px] font-bold`}>{error}</div>
        </div>
      ) : !game || screen === "boot" ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#fff3dc]">
          <div className={`${s.pulse} text-[44px] font-extrabold leading-none text-[#ee5a3a]`}>Cooking Chaos</div>
          <div className="text-[18px] font-bold text-[#5a3a22]">Đang nhóm bếp...</div>
        </div>
      ) : (
        <GameContext.Provider value={game}>
          {inGame && <GameHUD />}
          {screen === "countdown" && <Countdown />}
          {screen === "menu" && <MainMenu />}
          {screen === "lands" && <LandMap />}
          {screen === "map" && <WorldMap />}
          {screen === "intro" && <LevelIntro />}
          {screen === "paused" && <PauseMenu />}
          {screen === "results" && <LevelResults />}
        </GameContext.Provider>
      )}
    </div>
  );
}
