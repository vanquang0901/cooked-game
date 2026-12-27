"use client";

import { createContext, useContext, type ButtonHTMLAttributes, type ReactNode } from "react";
import { INGS, PREPS, WARES } from "../data/ingredients";
import type { Game } from "../runtime/game";
import { keyLabels, mouseLabels } from "../runtime/input";
import { useHud, type Mode, type NetHud } from "../store";
import type { Portion, PrepKind, WareKind } from "../types";
import s from "./chaos.module.css";

export const GameContext = createContext<Game | null>(null);

export function useGame() {
  const game = useContext(GameContext);
  if (!game) throw new Error("Game chưa sẵn sàng");
  return game;
}

/** Icon chụp từ model 3D (món ăn, nguyên liệu, chân dung đầu bếp). */
export function Art({ name, size, className = "" }: { name: string; size: number | string; className?: string }) {
  const url = useHud((h) => h.icons[name]);
  const style = { width: size, height: size };
  if (!url) return <span className={`inline-block shrink-0 ${className}`} style={style} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- data URL sinh lúc chạy, next/image không tối ưu được
    <img src={url} alt="" draggable={false} className={`pointer-events-none shrink-0 select-none ${className}`} style={style} />
  );
}

export function Btn({
  tone = "plain",
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "plain" | "primary" | "green" }) {
  const toneClass = tone === "primary" ? s.primary : tone === "green" ? s.green : "";
  return (
    <button type="button" className={`${s.btn} ${toneClass} ${className}`} {...rest}>
      {children}
    </button>
  );
}

export function Coin({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="shrink-0">
      <circle cx="16" cy="17" r="13" fill="#b8791d" />
      <circle cx="16" cy="15" r="13" fill="#ffd447" stroke="#5a3a22" strokeWidth="2.5" />
      <circle cx="16" cy="15" r="8.5" fill="none" stroke="#f0a92c" strokeWidth="2.5" />
      <path d="M12 9.5h6.5M16 9v2.5m-1.5 3.5a2.6 2.6 0 1 0 5.2 0 2.6 2.6 0 0 0-5.2 0Zm5.2-3.5V19M13.5 21.5h6" fill="none" stroke="#8a5a14" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

export function Clock({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="shrink-0">
      <rect x="13" y="1.5" width="6" height="5" rx="1.5" fill="#5a3a22" />
      <circle cx="16" cy="18" r="12" fill="#fff" stroke="#5a3a22" strokeWidth="3" />
      <path d="M16 11v7.5l4.5 3" fill="none" stroke="#ee5a3a" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Star({ on, size = 28, className = "" }: { on: boolean; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className={`shrink-0 ${className}`}>
      <path
        d="M16 2.6l4 8.5 9.3 1.2-6.8 6.4 1.8 9.2L16 23.3l-8.3 4.6 1.8-9.2-6.8-6.4L12 11.1z"
        fill={on ? "#ffd447" : "#e9dcc4"}
        stroke={on ? "#5a3a22" : "#b9a88c"}
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      {on && <path d="M11.2 13.4l3-.5 1.3-2.8" fill="none" stroke="#fff6c8" strokeWidth="2" strokeLinecap="round" />}
    </svg>
  );
}

export function Stars({ count, size = 22 }: { count: number; size?: number }) {
  return (
    <span className="inline-flex" aria-label={`${count} trên 3 sao`}>
      {[0, 1, 2].map((i) => (
        <Star key={i} on={i < count} size={size} />
      ))}
    </span>
  );
}

export function PauseIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden>
      <rect x="3.5" y="3" width="4.5" height="14" rx="1.5" fill="currentColor" />
      <rect x="12" y="3" width="4.5" height="14" rx="1.5" fill="currentColor" />
    </svg>
  );
}

export function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
      {muted ? <path d="M16 9l5 6m0-6l-5 6" /> : <path d="M16 8.5a5 5 0 0 1 0 7m2.8-9.8a9 9 0 0 1 0 12.6" />}
    </svg>
  );
}

export function LockIcon({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <path d="M10 15v-4a6 6 0 0 1 12 0v4" fill="none" stroke="#5a3a22" strokeWidth="3.4" strokeLinecap="round" />
      <rect x="6.5" y="14" width="19" height="14" rx="4" fill="#ffd447" stroke="#5a3a22" strokeWidth="3" />
      <circle cx="16" cy="21" r="2.4" fill="#5a3a22" />
    </svg>
  );
}

export function SoundButton() {
  const game = useGame();
  const muted = useHud((h) => h.muted);
  return (
    <button
      type="button"
      className={`${s.btn} ${s.round}`}
      onClick={() => game.toggleMute()}
      aria-label={muted ? "Bật âm thanh" : "Tắt âm thanh"}
      aria-pressed={muted}
      title="Âm thanh (M)"
    >
      <SoundIcon muted={muted} />
    </button>
  );
}

export function MicIcon({ on }: { on: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="2.5" width="6" height="11.5" rx="3" fill="currentColor" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.5" />
      {!on && (
        <>
          <path d="M4 3.5l16 17" stroke="var(--paper)" strokeWidth="6.5" />
          <path d="M4 3.5l16 17" />
        </>
      )}
    </svg>
  );
}

/** Một dòng cho người chơi biết voice đang thế nào. `warn`: có trục trặc cần họ làm gì đó. */
export function voiceNote(net: NetHud): { text: string; warn: boolean } {
  if (net.micError) return { text: net.micError, warn: true };
  if (net.mic === "asking") return { text: "Đang chờ trình duyệt cho phép dùng mic...", warn: false };
  const on = net.mic === "on";
  if (net.voice === "failed") {
    return { text: `Hai máy chưa nối được tiếng nói, có thể do mạng chặn. ${on ? "Tắt rồi bật lại mic" : "Bật mic"} để thử lại.`, warn: true };
  }
  const invite = "Bấm nút mic (phím V) để nói chuyện với bạn chơi.";
  if (!net.peer) return { text: on ? "Mic đã bật. Bạn chơi vào phòng là nói chuyện được ngay." : invite, warn: false };
  if (net.voice === "connecting") return { text: "Đang nối tiếng nói giữa hai máy...", warn: false };
  if (net.voice === "connected") {
    if (on && net.peerMic) return { text: "Hai bạn đang nói chuyện với nhau.", warn: false };
    if (on) return { text: "Bạn chơi nghe được bạn rồi. Bạn ấy chưa bật mic.", warn: false };
    return { text: "Bạn chơi đang bật mic. Bật mic của bạn (phím V) để trả lời.", warn: false };
  }
  return { text: on ? "Mic đã bật." : invite, warn: false };
}

/** Nút mic của chế độ online. Chấm xanh ở góc: đang nghe được người chơi kia. */
export function MicButton() {
  const game = useGame();
  const mic = useHud((h) => h.net.mic);
  const voice = useHud((h) => h.net.voice);
  const hearing = useHud((h) => h.net.peer && h.net.peerMic && h.net.voice === "connected");
  const on = mic === "on";
  const busy = mic === "asking" || voice === "connecting";
  return (
    <button
      type="button"
      className={`${s.btn} ${s.round} ${on ? s.active : ""} ${busy ? s.pulse : ""} relative`}
      onClick={() => game.toggleMic()}
      aria-label={`${on ? "Tắt mic" : "Bật mic"}${hearing ? ". Bạn chơi đang bật mic" : ""}`}
      aria-pressed={on}
      title="Mic (V)"
    >
      <MicIcon on={on} />
      {hearing && <i className="absolute -right-1 -top-1 block h-3.5 w-3.5 rounded-full border-2 border-[#5a3a22] bg-[#5bb85d]" />}
    </button>
  );
}

export const fmtTime = (t: number) => {
  const sec = Math.max(0, Math.ceil(t));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
};

/** Các bước sơ chế của một nguyên liệu, để người chơi biết phải mang nó đi đâu. */
export function prepSteps(p: Portion, wares?: WareKind[]): string[] {
  const def = INGS[p.ing];
  const steps: string[] = [];
  if (p.state === "raw") return steps;
  if (def.prep && (p.state === "chopped" || def.cookFrom === "chopped")) steps.push(PREPS[def.prep.at].verb.toLowerCase());
  if (p.state === "cooked") {
    // Chỉ kể những dụng cụ có trong màn này: thịt nướng được ở sáu chỗ, nhưng mỗi bếp chỉ có một hai.
    const here = wares ? def.cookIn.filter((w) => wares.includes(w)) : def.cookIn;
    const list = (here.length ? here : def.cookIn).slice(0, 2).map((w) => WARES[w].name);
    if (list.length) steps.push(list.join(" / "));
  }
  return steps;
}

function Keys({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center gap-1">{children}</span>;
}

/** Nút chuột trong bảng phím: hình con chuột tô màu đúng nút cần bấm, kèm chữ cho chắc. */
function MouseKey({ side, label }: { side: "left" | "right"; label: string }) {
  const half = side === "left" ? "M8 1.5H7A5.5 5.5 0 0 0 1.5 7v2H8z" : "M8 1.5h1A5.5 5.5 0 0 1 14.5 7v2H8z";
  return (
    <span className={`${s.key} gap-1.5 whitespace-nowrap`}>
      <svg viewBox="0 0 16 22" width="11" height="15" aria-hidden>
        <rect x="1.5" y="1.5" width="13" height="19" rx="5.5" fill="#fff" stroke="currentColor" strokeWidth="2" />
        <path d={half} fill="#ee5a3a" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      </svg>
      {label}
    </span>
  );
}

/**
 * Những việc phím Làm việc làm được, theo dụng cụ có trong màn: mỗi vùng đất thêm một động tác riêng
 * (lật vỉ, bật máy xay, quạt than, giã cối...). Không truyền gì thì là bếp cơ bản chỉ có thớt.
 */
export function workHint(tools?: { preps: PrepKind[]; wares: WareKind[] }) {
  const verbs: string[] = [];
  for (const p of tools?.preps ?? (["board"] as PrepKind[])) verbs.push(PREPS[p].label);
  for (const w of tools?.wares ?? []) {
    const def = WARES[w];
    if (def.flip) verbs.push("Lật");
    else if (def.drive === "press") verbs.push("Bật máy");
    else if (def.drive === "work") verbs.push("Quạt");
  }
  return [...new Set(verbs), "Rửa", "Ném đồ đang cầm"].join(" · ");
}

/** Việc của phím Lấy/Đặt. Màn nào có nồi chảo nhấc được khỏi bếp thì nhắc thêm "Nhấc nồi". */
export function grabHint(tools?: { wares: WareKind[] }) {
  const lift = (tools?.wares ?? []).some((w) => WARES[w].portable);
  return ["Lấy", "Đặt", ...(lift ? ["Nhấc nồi"] : []), "Giao món"].join(" · ");
}

/** Bảng phím điều khiển theo chế độ chơi. Chỉ hiện trong thẻ giới thiệu màn và menu tạm dừng. */
export function Controls({ mode, work = workHint(), grab = grabHint() }: { mode: Mode; work?: string; grab?: string }) {
  const players = mode === "duo" ? [0, 1] : [0];
  return (
    <div className={`grid gap-3 ${mode === "duo" ? "sm:grid-cols-2" : ""}`}>
      {players.map((p) => {
        const k = keyLabels(mode, p);
        const mouse = mouseLabels(p);
        const move = mode !== "duo" || p === 0 ? ["W", "A", "S", "D"] : ["↑", "←", "↓", "→"];
        return (
          <div key={p} className="rounded-2xl bg-[#fff3dc] px-3 py-2.5 text-[14px] font-bold leading-none">
            {mode === "duo" && (
              <div className="mb-2 text-[13px] font-extrabold uppercase tracking-wide" style={{ color: p === 0 ? "#ee5a3a" : "#3d8bd6" }}>
                Người chơi {p + 1}
              </div>
            )}
            <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2">
              <Keys>
                {move.map((m) => (
                  <span key={m} className={s.key}>
                    {m}
                  </span>
                ))}
              </Keys>
              <span>Di chuyển</span>
              <Keys>
                <span className={s.key}>{k.grab}</span>
                {mouse && <MouseKey side="left" label={mouse.grab} />}
              </Keys>
              <span>{grab}</span>
              <Keys>
                <span className={s.key}>{k.work}</span>
                {mouse && <MouseKey side="right" label={mouse.work} />}
              </Keys>
              <span>{work}</span>
              <Keys>
                <span className={s.key}>{k.dash}</span>
              </Keys>
              <span>Lướt nhanh</span>
              {mode === "online" && (
                <>
                  <Keys>
                    <span className={s.key}>V</span>
                  </Keys>
                  <span>Bật / tắt mic</span>
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
