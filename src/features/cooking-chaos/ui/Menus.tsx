"use client";

import Link from "next/link";
import { useState } from "react";
import { CHAOS_INFO, LEVELS } from "../data/levels";
import { RECIPES } from "../data/recipes";
import { starsOf } from "../progress";
import { SKINS } from "../render/characters";
import { useHud } from "../store";
import { Art, Btn, Coin, Controls, LockIcon, SoundButton, Star, Stars, prepSteps, useGame } from "./bits";
import s from "./chaos.module.css";

function ModeToggle() {
  const game = useGame();
  const mode = useHud((h) => h.mode);
  return (
    <div className="inline-flex rounded-full border-[3px] border-[#5a3a22] bg-[#fffaf0] p-1" role="group" aria-label="Số người chơi">
      {(["solo", "duo"] as const).map((m) => (
        <button
          key={m}
          type="button"
          onClick={() => game.setMode(m)}
          aria-pressed={mode === m}
          className={`rounded-full px-4 py-1.5 text-[15px] font-extrabold leading-none transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-[#6ec1e4] ${
            mode === m ? "bg-[#ff9f43] text-white" : "text-[#5a3a22] hover:bg-[#fff3dc]"
          }`}
        >
          {m === "solo" ? "1 người" : "2 người chung máy"}
        </button>
      ))}
    </div>
  );
}

function ChefPicker({ player }: { player: number }) {
  const game = useGame();
  const skin = useHud((h) => h.skins[player]);
  const def = SKINS[skin];
  const color = player === 0 ? "#ee5a3a" : "#3d8bd6";
  return (
    <div className="flex items-center gap-1 rounded-2xl border-[3px] bg-[#fffaf0] py-1 pl-1 pr-2" style={{ borderColor: color }}>
      <button type="button" className={`${s.btn} ${s.round} !h-8 !w-8 text-[18px] !shadow-none`} onClick={() => game.cycleSkin(player, -1)} aria-label={`Đổi đầu bếp ${player + 1} lùi`}>
        ‹
      </button>
      <Art name={`chef:${skin}`} size={54} />
      <div className="w-[128px] leading-tight">
        <div className="text-[11px] font-extrabold uppercase tracking-wide" style={{ color }}>
          Người chơi {player + 1}
        </div>
        <div className="text-[19px] font-extrabold">{def.name}</div>
        <div className="text-[11px] font-bold leading-[1.15] opacity-70">{def.title}</div>
      </div>
      <button type="button" className={`${s.btn} ${s.round} !h-8 !w-8 text-[18px] !shadow-none`} onClick={() => game.cycleSkin(player, 1)} aria-label={`Đổi đầu bếp ${player + 1} tiến`}>
        ›
      </button>
    </div>
  );
}

function Lobby() {
  const mode = useHud((h) => h.mode);
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <ModeToggle />
      <ChefPicker player={0} />
      {mode === "duo" && <ChefPicker player={1} />}
    </div>
  );
}

function HowTo({ onClose }: { onClose: () => void }) {
  const mode = useHud((h) => h.mode);
  const steps: [string, string, string][] = [
    ["ing:tomato:raw", "Lấy", "Đứng trước thùng, bấm phím Lấy để nhặt nguyên liệu."],
    ["ing:tomato:chopped", "Sơ chế", "Đặt lên thớt rồi bấm phím Thái. Thịt, trứng, cơm, phở thì cho vào chảo hoặc nồi."],
    ["dish:goi", "Xếp đĩa", "Cầm đĩa sạch tới nhặt từng món đã sơ chế. Đủ nguyên liệu là đĩa tự thành món."],
    ["plate:dirty", "Giao và rửa", "Mang ra quầy sọc đỏ để giao. Đĩa bẩn quay về khay xanh, đem ra bồn rửa lại."],
  ];
  return (
    <div className={s.scrim} role="dialog" aria-modal aria-label="Cách chơi">
      <div className={`${s.paper} ${s.card} max-h-full w-full max-w-[720px] overflow-y-auto p-6`}>
        <h2 className="m-0 text-[32px] font-extrabold leading-none">Cách chơi</h2>
        <ol className="m-0 mt-4 grid list-none gap-3 p-0 sm:grid-cols-2">
          {steps.map(([icon, title, text], i) => (
            <li key={title} className="flex items-center gap-3 rounded-2xl bg-[#fff3dc] p-3">
              <Art name={icon} size={62} />
              <div>
                <div className="text-[18px] font-extrabold leading-tight">
                  {i + 1}. {title}
                </div>
                <div className="text-[14px] font-medium leading-snug">{text}</div>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-4">
          <Controls mode={mode} />
        </div>
        <div className="mt-5 flex justify-end">
          <Btn tone="primary" className="text-[20px]" onClick={onClose} autoFocus>
            Hiểu rồi!
          </Btn>
        </div>
      </div>
    </div>
  );
}

export function MainMenu() {
  const game = useGame();
  const [help, setHelp] = useState(false);
  return (
    <div className={s.layer}>
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_22%_45%,rgba(255,243,220,0.96)_0%,rgba(255,243,220,0.82)_30%,rgba(255,243,220,0)_62%)]" style={{ pointerEvents: "none" }} />
      <div className="absolute inset-y-0 left-0 flex w-full max-w-[640px] flex-col justify-center gap-6 px-[clamp(20px,5vw,72px)]">
        <div>
          <div className={`${s.pill} mb-4 px-3 py-1.5 text-[14px] uppercase tracking-wider`}>Quán vỉa hè · Nấu chung · Loạn hết cỡ</div>
          <h1 className={`${s.logo} m-0 text-[clamp(60px,10.5vw,132px)]`}>
            <span style={{ color: "#ff9f43", transform: "rotate(-3deg)" }}>Cooking</span>
            <br />
            <span style={{ color: "#ee5a3a", transform: "rotate(2deg) translateX(0.12em)" }}>Chaos</span>
          </h1>
          <p className="m-0 mt-5 max-w-[440px] text-[clamp(16px,1.7vw,20px)] font-bold leading-snug">
            Thái, nấu, giao món trước khi khách nổi cáu. Và coi chừng con gấu mèo chuyên chôm đồ!
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Btn tone="primary" className="px-8 text-[clamp(24px,3vw,34px)]" onClick={() => game.openMap()} autoFocus>
            Chơi ngay
          </Btn>
          <Btn className="text-[18px]" onClick={() => { game.click(); setHelp(true); }}>
            Cách chơi
          </Btn>
          <SoundButton />
        </div>
        <div>
          <ModeToggle />
        </div>
      </div>
      <div className={`${s.floaty} absolute bottom-4 right-5 hidden items-end md:flex`} aria-hidden style={{ pointerEvents: "none" }}>
        <Art name="full:raccoon" size={150} />
      </div>
      <Link
        href="/login"
        className="absolute bottom-3 left-[clamp(20px,5vw,72px)] rounded-md text-[13px] font-bold underline decoration-2 underline-offset-2 opacity-70 hover:opacity-100 focus-visible:outline focus-visible:outline-4 focus-visible:outline-[#6ec1e4]"
      >
        Đăng nhập
      </Link>
      {help && <HowTo onClose={() => { game.click(); setHelp(false); }} />}
    </div>
  );
}

const NODES: [number, number][] = [
  [10, 68],
  [29, 34],
  [50, 66],
  [71, 32],
  [90, 62],
];

/** Bản đồ "Phố Ẩm Thực": năm quán nối nhau bằng một con đường, mở khóa dần theo sao. */
export function WorldMap() {
  const game = useGame();
  const progress = useHud((h) => h.progress);
  const mode = useHud((h) => h.mode);
  const current = useHud((h) => h.levelIndex);
  const total = LEVELS.reduce((n, l) => n + (progress[mode][l.id]?.stars ?? 0), 0);
  const path = NODES.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x * 10} ${y * 4.2}`).join(" ");
  return (
    <div className={s.scrim}>
      <div className={`${s.paper} ${s.card} flex max-h-full w-full max-w-[1040px] flex-col gap-4 overflow-y-auto p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Btn className="text-[16px]" onClick={() => game.backToMenu()}>
              ‹ Về menu
            </Btn>
            <h2 className="m-0 text-[clamp(26px,3.2vw,38px)] font-extrabold leading-none">Phố Ẩm Thực</h2>
          </div>
          <div className={`${s.pill} px-3 py-1.5 text-[18px]`}>
            <Star on size={22} />
            {total} / {LEVELS.length * 3}
          </div>
        </div>

        <div className="relative aspect-[1000/420] min-h-[280px] w-full overflow-hidden rounded-3xl border-[3px] border-[#5a3a22] bg-[linear-gradient(#bfe6f5_0%,#d9f0e0_45%,#bfe0a0_46%,#a9d389_100%)]">
          <svg viewBox="0 0 1000 420" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
            <ellipse cx="170" cy="70" rx="80" ry="26" fill="#fff" opacity="0.8" />
            <ellipse cx="640" cy="52" rx="100" ry="24" fill="#fff" opacity="0.7" />
            <ellipse cx="880" cy="100" rx="60" ry="18" fill="#fff" opacity="0.7" />
            <path d="M0 196 Q 180 150 340 196 T 700 190 T 1000 186 V 420 H 0 Z" fill="#9fd07f" opacity="0.6" />
            <path d={path} fill="none" stroke="#8a5a33" strokeWidth="30" strokeLinecap="round" strokeLinejoin="round" />
            <path d={path} fill="none" stroke="#f3d9a4" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round" />
            <path d={path} fill="none" stroke="#fff6e5" strokeWidth="4" strokeDasharray="2 18" strokeLinecap="round" strokeLinejoin="round" />
            {[60, 240, 420, 590, 760, 940].map((x, i) => (
              <g key={x} transform={`translate(${x} ${i % 2 ? 372 : 350})`}>
                <rect x="-4" y="0" width="8" height="26" fill="#8a5a33" />
                <circle cx="0" cy="-6" r="22" fill="#4fa34a" />
                <circle cx="13" cy="4" r="14" fill="#6cc25a" />
              </g>
            ))}
          </svg>
          {LEVELS.map((level, i) => {
            const open = i === 0 || starsOf(progress, LEVELS[i - 1].id) > 0;
            const rec = progress[mode][level.id];
            const [x, y] = NODES[i];
            const isCurrent = open && i === current;
            return (
              <button
                key={level.id}
                type="button"
                disabled={!open}
                onClick={() => game.selectLevel(i)}
                className={`${s.node} absolute flex w-[clamp(104px,15%,150px)] -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-3xl`}
                style={{ left: `${x}%`, top: `${y}%` }}
                aria-label={open ? `Màn ${i + 1}: ${level.name}, ${rec?.stars ?? 0} sao` : `Màn ${i + 1}: chưa mở khóa`}
              >
                <span
                  className={`relative flex aspect-square w-[72%] items-center justify-center rounded-full border-4 border-[#5a3a22] ${isCurrent ? s.pulse : ""}`}
                  style={{ background: open ? (isCurrent ? "#ffd447" : "#fffaf0") : "#d9cdb8", boxShadow: "0 6px 0 rgba(90,58,34,0.45)" }}
                >
                  {open ? <Art name={`dish:${level.recipes[level.recipes.length - 1]}`} size="82%" /> : <LockIcon size={38} />}
                  <span className="absolute -left-1 -top-1 flex h-7 w-7 items-center justify-center rounded-full border-[3px] border-[#5a3a22] bg-[#ee5a3a] text-[14px] font-extrabold leading-none text-white">
                    {i + 1}
                  </span>
                </span>
                <span className={`${s.pill} mt-1.5 flex-col !gap-0.5 px-2.5 py-1 text-center`} style={{ opacity: open ? 1 : 0.7 }}>
                  <span className="whitespace-nowrap text-[clamp(11px,1.25vw,15px)]">{level.name}</span>
                  {open ? (
                    <span className="flex items-center gap-1">
                      <Stars count={rec?.stars ?? 0} size={16} />
                      {rec && rec.best > 0 && <span className="text-[11px] opacity-75">{rec.best}k</span>}
                    </span>
                  ) : (
                    <span className="text-[11px] font-bold opacity-75">Cần 1 sao màn trước</span>
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <Lobby />
      </div>
    </div>
  );
}

/** Thẻ giới thiệu trước khi vào màn: thực đơn, mẹo, những rắc rối sẽ gặp và phím điều khiển. */
export function LevelIntro() {
  const game = useGame();
  const index = useHud((h) => h.levelIndex);
  const mode = useHud((h) => h.mode);
  const level = LEVELS[index];
  const k = mode === "duo" ? 1.4 : 1;
  return (
    <div className={s.scrim} role="dialog" aria-modal aria-label={`Màn ${index + 1}: ${level.name}`}>
      <div className={`${s.paper} ${s.card} flex max-h-full w-full max-w-[860px] flex-col gap-4 overflow-y-auto p-6`}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="text-[14px] font-extrabold uppercase tracking-wider text-[#ee5a3a]">
              Màn {index + 1} · {Math.round(level.time / 60 * 10) / 10} phút
            </div>
            <h2 className="m-0 text-[clamp(30px,4vw,44px)] font-extrabold leading-none">{level.name}</h2>
            <div className="mt-1 text-[17px] font-bold opacity-75">{level.tagline}</div>
          </div>
          <div className="flex items-center gap-2.5 rounded-2xl bg-[#fff3dc] px-3 py-2">
            {level.stars.map((g, i) => (
              <span key={i} className="flex items-center gap-1 text-[15px] font-extrabold leading-none">
                <span className="flex">
                  {Array.from({ length: i + 1 }, (_, j) => (
                    <Star key={j} on size={18} className={j ? "-ml-1.5" : ""} />
                  ))}
                </span>
                {Math.round(g * k)}k
              </span>
            ))}
          </div>
        </div>

        <p className="m-0 rounded-2xl border-[3px] border-dashed border-[#ff9f43] bg-[#fff3dc] px-4 py-3 text-[16px] font-bold leading-snug">{level.tip}</p>

        <div className="grid gap-2.5 sm:grid-cols-2">
          {level.recipes.map((id) => {
            const r = RECIPES[id];
            return (
              <div key={id} className="flex items-center gap-2 rounded-2xl border-[3px] border-[#5a3a22] bg-white px-2 py-1.5">
                <Art name={`dish:${id}`} size={70} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[17px] font-extrabold leading-tight">{r.name}</span>
                    <span className="flex items-center gap-1 text-[16px] font-extrabold">
                      <Coin size={18} />
                      {r.price}k
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-2 gap-y-1">
                    {r.contents.map((p) => {
                      const steps = prepSteps(p);
                      return (
                        <span key={p.ing} className="flex items-center gap-0.5 text-[12px] font-bold leading-none">
                          <Art name={`ing:${p.ing}:raw`} size={28} />
                          {steps.length > 0 && <span className="rounded-md bg-[#fff3dc] px-1.5 py-1">{steps.join(" → ")}</span>}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {level.chaos && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[14px] font-extrabold uppercase tracking-wide">Coi chừng:</span>
            {level.chaos.pool.map((id) => (
              <span key={id} className="rounded-full px-3 py-1.5 text-[13px] font-extrabold leading-none text-white" style={{ background: CHAOS_INFO[id].color }} title={CHAOS_INFO[id].desc}>
                {CHAOS_INFO[id].name}
              </span>
            ))}
          </div>
        )}

        <Controls mode={mode} />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Btn className="text-[17px]" onClick={() => game.closeIntro()}>
            ‹ Bản đồ
          </Btn>
          <Btn tone="primary" className="px-9 text-[26px]" onClick={() => game.startLevel()} autoFocus>
            Vào bếp!
          </Btn>
        </div>
      </div>
    </div>
  );
}

export function PauseMenu() {
  const game = useGame();
  const mode = useHud((h) => h.mode);
  return (
    <div className={s.scrim} role="dialog" aria-modal aria-label="Tạm dừng">
      <div className={`${s.paper} ${s.card} flex max-h-full w-full max-w-[560px] flex-col gap-4 overflow-y-auto p-6`}>
        <h2 className="m-0 text-center text-[40px] font-extrabold leading-none">Tạm dừng</h2>
        <Controls mode={mode} />
        <div className="flex flex-col gap-3">
          <Btn tone="primary" className="text-[24px]" onClick={() => game.resume()} autoFocus>
            Tiếp tục
          </Btn>
          <div className="grid grid-cols-2 gap-3">
            <Btn className="text-[17px]" onClick={() => game.retry()}>
              Chơi lại
            </Btn>
            <Btn className="text-[17px]" onClick={() => game.quit()}>
              Về bản đồ
            </Btn>
          </div>
        </div>
      </div>
    </div>
  );
}

const VERDICT = ["Bếp hơi loạn quá...", "Tạm ổn rồi đó!", "Khách khen nức nở!", "Bếp trưởng huyền thoại!"];

export function LevelResults() {
  const game = useGame();
  const r = useHud((h) => h.result);
  const index = useHud((h) => h.levelIndex);
  if (!r) return null;
  const level = LEVELS[index];
  const stats: [string, string][] = [
    ["Đơn đã giao", String(r.served)],
    ["Đơn bị lỡ", String(r.failed)],
    ["Tiền tip", `${r.tips}k`],
    ["Chuỗi dài nhất", `×${r.bestCombo}`],
  ];
  if (r.thiefScared > 0) stats.push(["Đuổi trộm", `${r.thiefScared} lần`]);
  const nextGoal = r.goals.find((g) => r.score < g);
  return (
    <div className={s.scrim} role="dialog" aria-modal aria-label="Kết quả">
      <div className={`${s.paper} ${s.card} flex max-h-full w-full max-w-[540px] flex-col items-center gap-3 overflow-y-auto p-6 text-center`}>
        <div className="text-[14px] font-extrabold uppercase tracking-wider text-[#ee5a3a]">
          Hết giờ · {level.name}
        </div>
        <div className="flex items-end justify-center gap-1">
          {[0, 1, 2].map((i) => (
            <span key={i} className={i < r.stars ? s.star : ""} style={{ animationDelay: `${0.9 + i * 0.42}s`, transform: i === 1 ? "translateY(-12px)" : undefined }}>
              <Star on={i < r.stars} size={i === 1 ? 92 : 74} />
            </span>
          ))}
        </div>
        <h2 className="m-0 text-[30px] font-extrabold leading-none">{VERDICT[r.stars]}</h2>
        <div className="flex items-center gap-2 text-[58px] font-extrabold leading-none tabular-nums">
          <Coin size={50} />
          {r.score}k
        </div>
        <div className="text-[15px] font-bold opacity-80">
          {r.newBest ? "Kỷ lục mới!" : `Kỷ lục: ${r.best}k`}
          {nextGoal !== undefined && ` · Còn ${nextGoal - r.score}k nữa là thêm sao`}
        </div>
        <dl className="m-0 grid w-full grid-cols-2 gap-2 text-left">
          {stats.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between rounded-xl bg-[#fff3dc] px-3 py-2">
              <dt className="text-[14px] font-bold">{label}</dt>
              <dd className="m-0 text-[18px] font-extrabold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {r.stars === 0 && <div className="text-[14px] font-bold text-[#ee5a3a]">Cần ít nhất 1 sao để mở màn kế tiếp.</div>}
        <div className="mt-1 flex w-full flex-wrap justify-center gap-3">
          <Btn className="text-[17px]" onClick={() => game.quit()}>
            Bản đồ
          </Btn>
          <Btn className="text-[17px]" onClick={() => game.retry()} autoFocus={!r.hasNext}>
            Chơi lại
          </Btn>
          {r.hasNext && (
            <Btn tone="green" className="px-7 text-[20px]" onClick={() => game.next()} autoFocus>
              Màn tiếp ›
            </Btn>
          )}
        </div>
      </div>
    </div>
  );
}
