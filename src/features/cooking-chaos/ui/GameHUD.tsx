"use client";

import { CHAOS_INFO } from "../data/levels";
import { RECIPES } from "../data/recipes";
import { useHud, type HudOrder } from "../store";
import { Art, Clock, Coin, PauseIcon, SoundButton, Star, fmtTime, useGame } from "./bits";
import s from "./chaos.module.css";

/** Một phiếu gọi món: hình món, tên, nguyên liệu cần có và thanh thời gian. */
export function OrderTicket({ order }: { order: HudOrder }) {
  const recipe = RECIPES[order.recipe];
  const urgent = order.frac < 0.25;
  const color = order.frac > 0.5 ? "#5bb85d" : order.frac > 0.25 ? "#ff9f43" : "#ee5a3a";
  return (
    <li className={`${s.ticketWrap} ${urgent ? s.urgent : ""}`} aria-label={`${recipe.name}, còn ${Math.round(order.frac * 100)}% thời gian`}>
      <div className={`${s.ticket} ${order.vip ? s.ticketVip : ""}`} style={{ width: "var(--tw)" }}>
        <div className="relative flex justify-center">
          <Art name={`dish:${order.recipe}`} size="calc(var(--tw) * 0.62)" />
          {order.vip && (
            <span className="absolute -right-1 -top-0.5 rotate-6 rounded-md bg-[#ee5a3a] px-1.5 py-0.5 text-[11px] font-extrabold leading-none text-white">
              VIP ×3
            </span>
          )}
        </div>
        <div className="flex h-[2.15em] items-center justify-center text-center text-[12.5px] font-extrabold leading-[1.05]">{recipe.name}</div>
        <div className="mt-0.5 flex items-center justify-center">
          {recipe.contents.map((p) => (
            <Art key={p.ing} name={`ing:${p.ing}:${p.state}`} size="calc(var(--tw) * 0.21)" />
          ))}
        </div>
        <div className={`${s.timebar} mt-1`}>
          <i style={{ width: `${order.frac * 100}%`, backgroundColor: color }} />
        </div>
      </div>
    </li>
  );
}

export function OrderQueue() {
  const orders = useHud((h) => h.orders);
  return (
    <ul
      className="absolute left-3 top-3 m-0 flex list-none gap-2 p-0"
      style={{ ["--tw" as string]: "clamp(84px, 8vw, 112px)" }}
      aria-label="Đơn đang chờ"
    >
      {orders.map((o) => (
        <OrderTicket key={o.id} order={o} />
      ))}
    </ul>
  );
}

export function CountdownTimer() {
  const time = useHud((h) => Math.ceil(h.time));
  const low = time <= 30;
  return (
    <div
      className={`${s.pill} absolute left-1/2 top-3 -translate-x-1/2 px-4 py-2 text-[30px] tabular-nums ${low ? s.pulse : ""}`}
      style={low ? { background: "#ee5a3a", color: "#fff" } : undefined}
      role="timer"
      aria-label={`Còn ${fmtTime(time)}`}
    >
      <Clock />
      <span className="min-w-[3.2ch] text-center">{fmtTime(time)}</span>
    </div>
  );
}

export function ScoreDisplay() {
  const score = useHud((h) => h.score);
  const combo = useHud((h) => h.combo);
  const g1 = useHud((h) => h.goals[0]);
  const g2 = useHud((h) => h.goals[1]);
  const g3 = useHud((h) => h.goals[2]);
  const max = Math.max(1, g3);
  const marks = [g1, g2, g3];
  return (
    <div className="absolute right-3 top-3 flex flex-col items-end gap-1.5">
      <div className={`${s.pill} px-4 py-2 text-[30px] tabular-nums`} aria-label={`Doanh thu ${score} nghìn đồng`}>
        <Coin />
        <span key={score} className={s.bump}>
          {score}k
        </span>
      </div>
      <div className="relative mr-2 h-3 w-[168px] rounded-full border-[3px] border-[#5a3a22] bg-[#fffaf0]" aria-hidden>
        <div className="h-full rounded-full bg-[#ffd447] transition-[width] duration-300" style={{ width: `${Math.min(100, (score / max) * 100)}%` }} />
        {marks.map((m, i) => (
          <span key={i} className="absolute top-1/2" style={{ left: `${(m / max) * 100}%`, transform: "translate(-50%, -50%)" }}>
            <Star on={score >= m} size={22} />
          </span>
        ))}
      </div>
      {combo >= 2 && (
        <div key={combo} className={`${s.bump} mr-1 mt-1 rounded-full bg-[#ee5a3a] px-3 py-1 text-[15px] font-extrabold leading-none text-white`}>
          Chuỗi ×{combo}
        </div>
      )}
    </div>
  );
}

export function PlateCounter() {
  const clean = useHud((h) => h.plates.clean);
  const dirty = useHud((h) => h.plates.dirty);
  const washing = useHud((h) => h.plates.washing);
  return (
    <div className={`${s.pill} absolute bottom-3 left-3 gap-3 py-1.5 pl-2 pr-4`} aria-label={`Đĩa sạch ${clean}, đĩa bẩn ${dirty}, đang rửa ${washing}`}>
      <span className="flex items-center gap-1">
        <Art name="plate:clean" size={44} />
        <span key={clean} className={`${s.bump} text-[30px] tabular-nums ${clean === 0 ? "text-[#ee5a3a]" : ""}`}>
          {clean}
        </span>
      </span>
      <span className="flex items-center gap-0.5 text-[18px] opacity-90">
        <Art name="plate:dirty" size={30} />
        <span key={dirty} className={`${s.bump} tabular-nums`}>
          {dirty}
        </span>
      </span>
      {washing > 0 && <span className={`${s.pulse} rounded-full bg-[#6ec1e4] px-2 py-1 text-[13px] text-white`}>đang rửa</span>}
    </div>
  );
}

const VIGNETTE: Partial<Record<string, string>> = {
  rush: "inset 0 0 140px 30px rgba(255,159,67,0.45)",
  slippery: "inset 0 0 140px 30px rgba(110,193,228,0.5)",
  bigfire: "inset 0 0 150px 34px rgba(238,90,58,0.5)",
  thief: "inset 0 0 120px 20px rgba(142,124,195,0.35)",
  dizzy: "inset 0 0 170px 44px rgba(176,124,216,0.55)",
  pipe: "inset 0 0 130px 24px rgba(61,155,224,0.4)",
};

/** Căn bếp biến đổi: mâm còn mấy giây nữa thì xoay, sàn đang ngập hay đóng băng. */
export function TwistChip() {
  const label = useHud((h) => h.twist?.label ?? null);
  const warn = useHud((h) => h.twist?.warn ?? false);
  const color = useHud((h) => h.twist?.color ?? "#ee5a3a");
  if (!label) return null;
  return (
    <div
      className={`${s.pill} ${warn ? s.pulse : ""} absolute bottom-[78px] left-3 gap-2 px-3 py-1.5 text-[14px] ${warn ? "text-white" : ""}`}
      style={warn ? { background: color } : undefined}
      role="status"
    >
      <i className="block h-2.5 w-2.5 rounded-full" style={{ background: warn ? "#fffaf0" : color }} />
      <span className="whitespace-nowrap tabular-nums">{label}</span>
    </div>
  );
}

export function ChaosBanner() {
  const id = useHud((h) => h.chaos?.id ?? null);
  const frac = useHud((h) => h.chaos?.frac ?? 0);
  const seq = useHud((h) => h.chaosSeq);
  if (!id) return null;
  const info = CHAOS_INFO[id];
  return (
    <>
      {VIGNETTE[id] && <div className={s.vignette} style={{ boxShadow: VIGNETTE[id] }} />}
      <div
        className={`${s.pill} absolute left-1/2 top-[76px] -translate-x-1/2 flex-col !items-stretch gap-1 px-4 py-1.5 text-[15px] text-white`}
        style={{ background: info.color }}
        role="status"
      >
        <span className="whitespace-nowrap">{info.name}</span>
        <span className="h-1.5 overflow-hidden rounded-full bg-white/35">
          <i className="block h-full rounded-full bg-white" style={{ width: `${frac * 100}%`, transition: "width 0.12s linear" }} />
        </span>
      </div>
      <div key={seq} className={`${s.splash} pointer-events-none absolute inset-x-0 top-[26%] flex flex-col items-center px-4 text-center`}>
        <div className={`${s.outlined} text-[clamp(40px,7vw,84px)] font-extrabold leading-none`} style={{ color: info.color, WebkitTextStroke: "10px #fffaf0" }}>
          {info.name}
        </div>
        <div className={`${s.pill} mt-3 px-4 py-2 text-[clamp(14px,1.8vw,20px)]`}>{info.desc}</div>
      </div>
    </>
  );
}

/** Chơi online: độ trễ hiện tại, và lời báo khi tín hiệu của một trong hai máy có vấn đề. */
function NetStatus() {
  const online = useHud((h) => h.mode === "online" && h.net.status === "open");
  const rtt = useHud((h) => h.net.rtt);
  const linkDown = useHud((h) => h.net.linkDown);
  const waiting = useHud((h) => h.net.waiting);
  const alone = useHud((h) => h.net.role === "host" && !h.net.peer);
  const paused = useHud((h) => h.screen === "paused");
  if (!online) return null;
  const trouble = linkDown ? "Mạng của bạn đang chập chờn, đang nối lại..." : waiting && !paused ? "Đang chờ tín hiệu từ chủ phòng..." : null;
  const color = rtt === null ? "#b9a88c" : rtt < 150 ? "#5bb85d" : rtt < 300 ? "#ff9f43" : "#ee5a3a";
  return (
    <>
      {trouble && (
        <div className={`${s.pill} ${s.pulse} absolute left-1/2 top-[132px] -translate-x-1/2 px-4 py-2 text-[15px]`} role="status">
          {trouble}
        </div>
      )}
      <div
        className={`${s.pill} absolute bottom-[68px] right-3 gap-1.5 px-2.5 py-1 text-[12px] tabular-nums`}
        aria-label={alone ? "Đang chơi một mình" : rtt === null ? "Đang đo độ trễ" : `Độ trễ ${rtt} mili giây`}
      >
        <i className="block h-2.5 w-2.5 rounded-full" style={{ background: alone ? "#b9a88c" : color }} />
        {alone ? "một mình" : rtt === null ? "online" : `${rtt} ms`}
      </div>
    </>
  );
}

function HudButtons() {
  const game = useGame();
  return (
    <div className="absolute bottom-3 right-3 flex gap-2">
      <SoundButton />
      <button type="button" className={`${s.btn} ${s.round}`} onClick={() => game.togglePause()} aria-label="Tạm dừng" title="Tạm dừng (Esc)">
        <PauseIcon />
      </button>
    </div>
  );
}

export function Countdown() {
  const n = useHud((h) => h.countdown);
  if (n < 0) return null;
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
      <div key={n} className={`${s.count} ${s.outlined} text-[clamp(90px,18vw,220px)] font-extrabold leading-none`} style={{ color: n === 0 ? "#5bb85d" : "#ff9f43", WebkitTextStroke: "14px #fffaf0" }}>
        {n === 0 ? "Nấu thôi!" : n}
      </div>
    </div>
  );
}

/** HUD trong trận: chỉ bốn nhóm thông tin chính, phần còn lại nhường chỗ cho căn bếp. */
export function GameHUD() {
  return (
    <div className={s.layer}>
      <OrderQueue />
      <CountdownTimer />
      <ScoreDisplay />
      <PlateCounter />
      <ChaosBanner />
      <TwistChip />
      <NetStatus />
      <HudButtons />
    </div>
  );
}
