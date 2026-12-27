"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PREPS, WARES } from "../data/ingredients";
import { LANDS, landLevels, landOf, levelPos, type LandDef } from "../data/lands";
import { CHAOS_INFO, LEVELS, kitchenTwists, levelTools } from "../data/levels";
import { RECIPES } from "../data/recipes";
import { starsOf } from "../progress";
import { SKINS } from "../render/characters";
import { recordKey, useHud, type Mode } from "../store";
import { Art, Btn, Coin, Controls, LockIcon, MicButton, SoundButton, Star, Stars, grabHint, prepSteps, useGame, voiceNote, workHint } from "./bits";
import s from "./chaos.module.css";

const MODE_LABEL: Record<Mode, string> = { solo: "1 người", duo: "2 người chung máy", online: "2 người online" };
const PLAYER_COLOR = ["#ee5a3a", "#3d8bd6"];

function ModeToggle() {
  const game = useGame();
  const mode = useHud((h) => h.mode);
  return (
    <div className="inline-flex flex-wrap justify-center rounded-[26px] border-[3px] border-[#5a3a22] bg-[#fffaf0] p-1" role="group" aria-label="Số người chơi">
      {(["solo", "duo", "online"] as const).map((m) => (
        <button
          key={m}
          type="button"
          onClick={() => game.setMode(m)}
          aria-pressed={mode === m}
          className={`rounded-full px-4 py-1.5 text-[15px] font-extrabold leading-none transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-[#6ec1e4] ${
            mode === m ? "bg-[#ff9f43] text-white" : "text-[#5a3a22] hover:bg-[#fff3dc]"
          }`}
        >
          {MODE_LABEL[m]}
        </button>
      ))}
    </div>
  );
}

/** Thẻ một đầu bếp. Có `onCycle` thì hiện hai nút đổi đầu bếp, không thì chỉ để xem. */
function ChefCard({ skin, label, color, onCycle }: { skin: string; label: string; color: string; onCycle?: (dir: number) => void }) {
  const def = SKINS[skin] ?? SKINS.cat;
  const arrow = `${s.btn} ${s.round} !h-8 !w-8 text-[18px] !shadow-none`;
  return (
    <div className="flex items-center gap-1 rounded-2xl border-[3px] bg-[#fffaf0] px-1 py-1" style={{ borderColor: color }}>
      {onCycle && (
        <button type="button" className={arrow} onClick={() => onCycle(-1)} aria-label={`${label}: đổi đầu bếp lùi`}>
          ‹
        </button>
      )}
      {/* Ảnh to hơn khung thẻ: chân chạm đáy thẻ, đầu ló lên trên như miếng sticker, để nhìn rõ mặt mũi và trang phục. */}
      <Art name={`chef:${def.id}`} size={76} className="-mb-1 -mt-6 self-end" />
      <div className="w-[128px] pr-1 leading-tight">
        <div className="text-[11px] font-extrabold uppercase tracking-wide" style={{ color }}>
          {label}
        </div>
        <div className="text-[19px] font-extrabold">{def.name}</div>
        <div className="text-[11px] font-bold leading-[1.15] opacity-70">{def.title}</div>
      </div>
      {onCycle && (
        <button type="button" className={arrow} onClick={() => onCycle(1)} aria-label={`${label}: đổi đầu bếp tiến`}>
          ›
        </button>
      )}
    </div>
  );
}

function ChefPicker({ player, label }: { player: number; label?: string }) {
  const game = useGame();
  const skin = useHud((h) => h.skins[player]);
  return <ChefCard skin={skin} label={label ?? `Người chơi ${player + 1}`} color={PLAYER_COLOR[player]} onCycle={(dir) => game.cycleSkin(player, dir)} />;
}

function CopyCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Trình duyệt chặn clipboard: mã vẫn hiện ngay bên cạnh để đọc cho nhau.
    }
  };
  return (
    <button type="button" className={`${s.btn} !rounded-xl !px-3 !py-2 text-[13px] !shadow-none`} onClick={copy} aria-live="polite">
      {copied ? "Đã chép!" : "Chép mã"}
    </button>
  );
}

/** Phòng chơi online: tạo phòng, nhập mã, xem ai đã vào. Nằm ngay dưới bản đồ. */
function OnlineLobby() {
  const game = useGame();
  const net = useHud((h) => h.net);
  const [code, setCode] = useState("");

  if (net.status === "off") {
    return (
      <div className="flex flex-col items-center gap-2">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <ChefPicker player={0} label="Đầu bếp của bạn" />
          <Btn tone="primary" className="text-[18px]" onClick={() => game.createRoom()}>
            Tạo phòng
          </Btn>
          <span className="text-[14px] font-extrabold opacity-70">hoặc</span>
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              game.joinRoom(code);
            }}
          >
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 8))}
              placeholder="MÃ PHÒNG"
              aria-label="Mã phòng của bạn mình"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className="h-[46px] w-[150px] rounded-2xl border-[3px] border-[#5a3a22] bg-white px-3 text-center text-[20px] font-extrabold uppercase tracking-[0.18em] outline-none placeholder:text-[13px] placeholder:tracking-wide placeholder:opacity-50 focus-visible:outline focus-visible:outline-4 focus-visible:outline-[#6ec1e4]"
            />
            <Btn type="submit" className="text-[18px]" disabled={code.trim().length === 0}>
              Vào phòng
            </Btn>
          </form>
        </div>
        {(net.error || net.notice) && (
          <p role="alert" className="m-0 rounded-xl bg-[#ffe1d9] px-3 py-1.5 text-center text-[14px] font-bold text-[#b5321c]">
            {net.error ?? net.notice}
          </p>
        )}
        {!net.error && !net.notice && (
          <p className="m-0 text-center text-[13px] font-bold opacity-70">Một người tạo phòng rồi gửi mã cho người kia. Không cần đăng nhập.</p>
        )}
      </div>
    );
  }

  if (net.status === "connecting") {
    return (
      <div className="flex flex-wrap items-center justify-center gap-3">
        <span className={`${s.pill} ${s.pulse} px-4 py-2.5 text-[16px]`} role="status">
          {net.role === "host" ? "Đang mở phòng..." : `Đang tìm phòng ${net.code}...`}
        </span>
        <Btn className="text-[15px]" onClick={() => game.leaveRoom()}>
          Hủy
        </Btn>
      </div>
    );
  }

  const me = net.role === "host" ? 0 : 1;
  const voice = voiceNote(net);
  const hint =
    net.role === "guest"
      ? "Bạn đã vào phòng. Chủ phòng sẽ chọn màn và bấm bắt đầu."
      : net.peer
        ? "Đủ 2 người rồi! Chọn một màn trên bản đồ để bắt đầu."
        : "Gửi mã này cho bạn mình, rồi chờ bạn ấy vào phòng.";
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="flex flex-wrap items-center justify-center gap-3">
        <div className="flex items-center gap-2 rounded-2xl border-[3px] border-[#5a3a22] bg-[#fff3dc] py-1.5 pl-3 pr-2">
          <div className="leading-none">
            <div className="text-[11px] font-extrabold uppercase tracking-wide opacity-70">Mã phòng</div>
            <div className="mt-1 text-[28px] font-extrabold tracking-[0.16em] text-[#ee5a3a]" aria-label={`Mã phòng ${net.code.split("").join(" ")}`}>
              {net.code}
            </div>
          </div>
          <CopyCode code={net.code} />
        </div>
        {[0, 1].map((seat) => {
          const mine = seat === me;
          const label = `${seat === 0 ? "Chủ phòng" : "Khách"}${mine ? " · Bạn" : ""}`;
          if (seat === 1 && !mine && !net.peer) {
            return (
              <div key={seat} className={`${s.pulse} flex h-[68px] w-[236px] items-center justify-center rounded-2xl border-[3px] border-dashed border-[#3d8bd6] bg-[#fffaf0] text-[15px] font-extrabold text-[#3d8bd6]`} role="status">
                Đang chờ bạn chơi...
              </div>
            );
          }
          return <ChefCard key={seat} skin={net.skins[seat]} label={label} color={PLAYER_COLOR[seat]} onCycle={mine ? (dir) => game.cycleSkin(0, dir) : undefined} />;
        })}
        <MicButton />
        <Btn className="text-[15px]" onClick={() => game.leaveRoom()}>
          Rời phòng
        </Btn>
      </div>
      <p className="m-0 text-center text-[14px] font-bold" role="status">
        {net.linkDown ? "Mạng của bạn đang chập chờn, đang nối lại..." : hint}
        {net.peer && net.rtt !== null && !net.linkDown && <span className="opacity-60"> · Độ trễ khoảng {net.rtt} ms</span>}
      </p>
      <p className={`m-0 text-center text-[13px] font-bold ${voice.warn ? "rounded-xl bg-[#ffe1d9] px-3 py-1.5 text-[#b5321c]" : "opacity-70"}`} role={voice.warn ? "alert" : "status"}>
        {voice.text}
      </p>
    </div>
  );
}

function Lobby() {
  const mode = useHud((h) => h.mode);
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-3">
        <ModeToggle />
        {mode !== "online" && <ChefPicker player={0} />}
        {mode === "duo" && <ChefPicker player={1} />}
      </div>
      {mode === "online" && <OnlineLobby />}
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

/** Vị trí các quán trên bản đồ vùng (% khung), theo số màn của vùng. */
const NODES: Record<number, [number, number][]> = {
  4: [
    [12, 66],
    [37, 34],
    [63, 66],
    [88, 34],
  ],
  5: [
    [10, 68],
    [29, 34],
    [50, 66],
    [71, 32],
    [90, 62],
  ],
};

const toolName = (tool: LandDef["tool"]) => (tool in WARES ? WARES[tool as keyof typeof WARES].name : PREPS[tool as keyof typeof PREPS].name);

/** Thẻ "cách nấu của vùng": hình dụng cụ đặc trưng và một câu dạy cách dùng. */
function ToolCard({ land }: { land: LandDef }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border-[3px] bg-white px-3 py-2" style={{ borderColor: land.color }}>
      <Art name={`station:${land.tool}`} size={76} className="-my-1" />
      <div className="min-w-0 flex-1 leading-snug">
        <div className="text-[12px] font-extrabold uppercase tracking-wide" style={{ color: land.color }}>
          Cách nấu của vùng · {toolName(land.tool)}
        </div>
        <div className="text-[18px] font-extrabold leading-tight">{land.method}</div>
        <div className="text-[14px] font-bold opacity-80">{land.how}</div>
      </div>
    </div>
  );
}

/** Bản đồ hành trình: mười vùng đất từ Nam ra Bắc, mỗi vùng một thẻ. */
export function LandMap() {
  const game = useGame();
  const progress = useHud((h) => h.progress);
  const mode = useHud((h) => h.mode);
  const current = useHud((h) => h.levelIndex);
  const records = progress[recordKey(mode)];
  const here = LEVELS[current].land;
  const total = LEVELS.reduce((n, l) => n + (records[l.id]?.stars ?? 0), 0);
  return (
    <div className={s.scrim}>
      <div className={`${s.paper} ${s.card} flex max-h-full w-full max-w-[1180px] flex-col gap-4 overflow-y-auto p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Btn className="text-[16px]" onClick={() => game.backToMenu()}>
              ‹ Về menu
            </Btn>
            <div>
              <h2 className="m-0 text-[clamp(26px,3.2vw,38px)] font-extrabold leading-none">Hành trình ẩm thực</h2>
              <div className="mt-1 text-[14px] font-bold opacity-75">Mười vùng đất từ Nam ra Bắc, mỗi nơi một cách nấu riêng</div>
            </div>
          </div>
          <div className={`${s.pill} px-3 py-1.5 text-[18px]`}>
            <Star on size={22} />
            {total} / {LEVELS.length * 3}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {LANDS.map((land, i) => {
            const list = landLevels(land.id);
            const stars = list.reduce((n, k) => n + (records[LEVELS[k].id]?.stars ?? 0), 0);
            const done = list.filter((k) => starsOf(progress, LEVELS[k].id) > 0).length;
            const isHere = land.id === here;
            return (
              <button
                key={land.id}
                type="button"
                onClick={() => game.selectLand(land.id)}
                className={`${s.land} flex flex-col overflow-hidden rounded-3xl border-[3px] border-[#5a3a22] bg-[#fffaf0] text-left`}
                style={{ boxShadow: isHere ? `0 0 0 4px #ffd447, 0 6px 0 rgba(90,58,34,0.45)` : "0 6px 0 rgba(90,58,34,0.45)" }}
                aria-label={`Vùng ${i + 1}: ${land.name}, ${land.place}. ${land.method}. ${stars} trên ${list.length * 3} sao`}
              >
                <span className="relative flex items-end justify-center px-2 pt-2" style={{ background: `linear-gradient(${land.scene[0]} 0%, ${land.scene[1]} 78%, ${land.scene[2]} 79%)` }}>
                  <span className="absolute left-2 top-2 flex h-7 w-7 items-center justify-center rounded-full border-[3px] border-[#5a3a22] text-[14px] font-extrabold leading-none text-white" style={{ background: land.color }}>
                    {i + 1}
                  </span>
                  <span className="absolute right-2 top-2 rounded-full bg-[rgba(255,250,240,0.9)] px-2 py-1 text-[11px] font-extrabold leading-none">{land.place}</span>
                  <Art name={`station:${land.tool}`} size={86} className="-mb-1" />
                  <Art name={`dish:${land.dish}`} size={66} className="-mb-1 -ml-5" />
                </span>
                <span className="flex flex-1 flex-col gap-1.5 border-t-[3px] border-[#5a3a22] px-2.5 pb-2.5 pt-2">
                  <span className="text-[clamp(15px,1.4vw,18px)] font-extrabold leading-tight">{land.name}</span>
                  <span className="self-start rounded-full px-2 py-1 text-[11px] font-extrabold leading-none text-white" style={{ background: land.color }}>
                    {land.method}
                  </span>
                  <span className="mt-auto flex items-center justify-between gap-1 pt-1 text-[13px] font-extrabold leading-none">
                    <span className="flex items-center gap-1">
                      <Star on={stars > 0} size={16} />
                      {stars}/{list.length * 3}
                    </span>
                    <span className="opacity-70">
                      {done}/{list.length} màn
                    </span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Bản đồ một vùng đất: các quán nối nhau bằng một con đường, mở khóa dần theo sao. */
export function WorldMap() {
  const game = useGame();
  const progress = useHud((h) => h.progress);
  const mode = useHud((h) => h.mode);
  const current = useHud((h) => h.levelIndex);
  const inRoom = useHud((h) => h.net.status === "open");
  const role = useHud((h) => h.net.role);
  const records = progress[recordKey(mode)];
  // Online: chỉ chủ phòng chọn màn. Khách xem màn chủ phòng đang trỏ tới.
  const guest = mode === "online" && inRoom && role === "guest";
  const canPick = mode !== "online" || (inRoom && role === "host");
  const land = landOf(LEVELS[current].land);
  const list = landLevels(land.id);
  const nodes = NODES[list.length] ?? NODES[4];
  const total = list.reduce((n, i) => n + (records[LEVELS[i].id]?.stars ?? 0), 0);
  const path = nodes.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x * 10} ${y * 4.2}`).join(" ");
  return (
    <div className={s.scrim}>
      <div className={`${s.paper} ${s.card} flex max-h-full w-full max-w-[1040px] flex-col gap-4 overflow-y-auto p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {canPick ? (
              <Btn className="text-[16px]" onClick={() => game.travel()}>
                ‹ Vùng đất
              </Btn>
            ) : (
              <Btn className="text-[16px]" onClick={() => game.backToMenu()}>
                ‹ Về menu
              </Btn>
            )}
            <div>
              <h2 className="m-0 text-[clamp(26px,3.2vw,38px)] font-extrabold leading-none">{land.name}</h2>
              <div className="mt-1 text-[14px] font-bold opacity-75">
                {land.place} · {land.tagline}
              </div>
            </div>
          </div>
          <div className={`${s.pill} px-3 py-1.5 text-[18px]`}>
            <Star on size={22} />
            {total} / {list.length * 3}
          </div>
        </div>

        <div
          className="relative aspect-[1000/420] min-h-[280px] w-full overflow-hidden rounded-3xl border-[3px] border-[#5a3a22]"
          style={{ background: `linear-gradient(${land.scene[0]} 0%, #ffffff66 45%, ${land.scene[2]} 46%, ${land.scene[2]} 100%)` }}
        >
          <svg viewBox="0 0 1000 420" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
            <ellipse cx="170" cy="70" rx="80" ry="26" fill="#fff" opacity="0.8" />
            <ellipse cx="640" cy="52" rx="100" ry="24" fill="#fff" opacity="0.7" />
            <ellipse cx="880" cy="100" rx="60" ry="18" fill="#fff" opacity="0.7" />
            <path d="M0 196 Q 180 150 340 196 T 700 190 T 1000 186 V 420 H 0 Z" fill={land.scene[1]} opacity="0.6" />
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
          {list.map((i, k) => {
            const level = LEVELS[i];
            // Khách có thể chưa mở khóa màn mà chủ phòng chọn: vẫn cho thấy màn đó.
            const open = k === 0 || starsOf(progress, LEVELS[list[k - 1]].id) > 0 || (guest && i === current);
            const rec = records[level.id];
            const [x, y] = nodes[k];
            const isCurrent = open && i === current;
            return (
              <button
                key={level.id}
                type="button"
                disabled={!open || !canPick}
                onClick={() => game.selectLevel(i)}
                className={`${s.node} absolute flex w-[clamp(104px,15%,150px)] -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-3xl`}
                style={{ left: `${x}%`, top: `${y}%` }}
                aria-label={open ? `Màn ${k + 1}: ${level.name}, ${rec?.stars ?? 0} sao` : `Màn ${k + 1}: chưa mở khóa`}
              >
                <span
                  className={`relative flex aspect-square w-[72%] items-center justify-center rounded-full border-4 border-[#5a3a22] ${isCurrent ? s.pulse : ""}`}
                  style={{ background: open ? (isCurrent ? "#ffd447" : "#fffaf0") : "#d9cdb8", boxShadow: "0 6px 0 rgba(90,58,34,0.45)" }}
                >
                  {open ? <Art name={`dish:${level.recipes[level.recipes.length - 1]}`} size="82%" /> : <LockIcon size={38} />}
                  <span className="absolute -left-1 -top-1 flex h-7 w-7 items-center justify-center rounded-full border-[3px] border-[#5a3a22] text-[14px] font-extrabold leading-none text-white" style={{ background: land.color }}>
                    {k + 1}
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

        <ToolCard land={land} />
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
  const net = useHud((h) => h.net);
  const level = LEVELS[index];
  const land = landOf(level.land);
  const pos = levelPos(index);
  const tools = levelTools(level);
  const k = mode === "solo" ? 1 : 1.4;
  const online = mode === "online";
  const guest = online && net.role === "guest";
  // Nút "Vào bếp!" nhận focus ngay khi mở thẻ; trên màn hình thấp, trình duyệt sẽ cuộn thẻ xuống tận
  // nút đó và giấu mất tên màn. Kéo về đầu để người chơi đọc từ trên xuống.
  const paper = useRef<HTMLDivElement>(null);
  useEffect(() => {
    paper.current?.scrollTo(0, 0);
  }, [index]);
  return (
    <div className={s.scrim} role="dialog" aria-modal aria-label={`${land.name}, màn ${pos + 1}: ${level.name}`}>
      <div ref={paper} className={`${s.paper} ${s.card} flex max-h-full w-full max-w-[860px] flex-col gap-4 overflow-y-auto p-6`}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="text-[14px] font-extrabold uppercase tracking-wider" style={{ color: land.color }}>
              {land.name} · Màn {pos + 1} · {Math.round(level.time / 60 * 10) / 10} phút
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

        {/* Màn đầu của mỗi vùng dạy dụng cụ mới: cho người chơi thấy nó trước khi vào bếp. */}
        {pos === 0 && <ToolCard land={land} />}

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
                      const steps = prepSteps(p, tools.wares);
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

        {/* Màn cuối của mỗi vùng có căn bếp tự biến đổi: nói trước để người chơi không bị bất ngờ. */}
        {kitchenTwists(level).map((t) => (
          <div key={t.name} className="flex items-center gap-3 rounded-2xl border-[3px] border-[#5a3a22] bg-[#ffe9c2] px-3 py-2">
            {t.icon ? <Art name={t.icon} size={62} className="-my-1 shrink-0" /> : <span className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full bg-[#ee5a3a] text-[26px] font-extrabold leading-none text-white">!</span>}
            <div className="min-w-0">
              <div className="text-[12px] font-extrabold uppercase tracking-wider text-[#ee5a3a]">Bếp biến đổi</div>
              <div className="text-[18px] font-extrabold leading-tight">{t.name}</div>
              <div className="text-[14px] font-bold leading-snug opacity-80">{t.desc}</div>
            </div>
          </div>
        ))}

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

        <Controls mode={mode} work={workHint(tools)} grab={grabHint(tools)} />

        {guest ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Btn className="text-[17px]" onClick={() => game.leaveRoom()}>
              Rời phòng
            </Btn>
            <span className={`${s.pill} ${s.pulse} px-5 py-3 text-[18px]`} role="status">
              Chờ chủ phòng bấm bắt đầu...
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Btn className="text-[17px]" onClick={() => game.closeIntro()}>
              ‹ Bản đồ
            </Btn>
            {online && !net.peer ? (
              <Btn tone="primary" className="px-7 text-[20px]" disabled>
                Chờ bạn chơi vào phòng {net.code}...
              </Btn>
            ) : (
              <Btn tone="primary" className="px-9 text-[26px]" onClick={() => game.startLevel()} autoFocus>
                Vào bếp!
              </Btn>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function PauseMenu() {
  const game = useGame();
  const mode = useHud((h) => h.mode);
  const net = useHud((h) => h.net);
  const tools = levelTools(LEVELS[useHud((h) => h.levelIndex)]);
  const work = workHint(tools);
  const grab = grabHint(tools);
  const online = mode === "online" && net.status === "open";
  const card = `${s.paper} ${s.card} flex max-h-full w-full max-w-[560px] flex-col gap-4 overflow-y-auto p-6`;
  const note = "m-0 rounded-2xl bg-[#fff3dc] px-4 py-3 text-center text-[16px] font-bold leading-snug";

  // Chủ phòng: khách rớt mạng giữa trận. Trận đứng yên cho tới khi chủ phòng quyết định.
  if (online && net.role === "host" && net.peerLost) {
    return (
      <div className={s.scrim} role="alertdialog" aria-modal aria-label="Bạn chơi mất kết nối">
        <div className={card}>
          <h2 className="m-0 text-center text-[34px] font-extrabold leading-none">{net.peer ? "Bạn chơi đã vào lại!" : "Bạn chơi rớt mạng rồi!"}</h2>
          <p className={note}>
            {net.peer
              ? "Kết nối đã trở lại. Bấm chơi tiếp khi cả hai sẵn sàng."
              : `Trận đấu đang tạm dừng. Nếu bạn ấy vào lại phòng ${net.code} thì hai người nấu tiếp được ngay. Còn không, bạn có thể tự nấu nốt màn này: đầu bếp kia sẽ đứng nghỉ.`}
          </p>
          <div className="flex flex-col gap-3">
            {net.peer ? (
              <Btn tone="primary" className="text-[24px]" onClick={() => game.resume()} autoFocus>
                Chơi tiếp
              </Btn>
            ) : (
              <Btn tone="primary" className="text-[22px]" onClick={() => game.continueSolo()} autoFocus>
                Chơi tiếp một mình
              </Btn>
            )}
            <Btn className="text-[17px]" onClick={() => game.quit()}>
              Về bản đồ
            </Btn>
          </div>
        </div>
      </div>
    );
  }

  // Khách: trận do chủ phòng giữ nhịp, mình chỉ gỡ được lần tạm dừng do chính mình xin.
  if (online && net.role === "guest") {
    const mine = net.pausedBy === 1;
    return (
      <div className={s.scrim} role="dialog" aria-modal aria-label="Tạm dừng">
        <div className={card}>
          <h2 className="m-0 text-center text-[40px] font-extrabold leading-none">Tạm dừng</h2>
          {!mine && (
            <p className={note} role="status">
              {net.waiting ? "Đang chờ tín hiệu từ chủ phòng..." : net.pausedBy === 0 ? "Chủ phòng đang tạm dừng. Chờ chủ phòng bấm chơi tiếp nhé." : "Chờ chủ phòng cho chơi tiếp..."}
            </p>
          )}
          <Controls mode={mode} work={work} grab={grab} />
          <div className="flex flex-col gap-3">
            {mine && (
              <Btn tone="primary" className="text-[24px]" onClick={() => game.resume()} autoFocus>
                Tiếp tục
              </Btn>
            )}
            <Btn className="text-[17px]" onClick={() => game.leaveRoom()}>
              Rời phòng
            </Btn>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={s.scrim} role="dialog" aria-modal aria-label="Tạm dừng">
      <div className={card}>
        <h2 className="m-0 text-center text-[40px] font-extrabold leading-none">Tạm dừng</h2>
        {online && net.pausedBy === 1 && (
          <p className={note} role="status">
            Bạn chơi vừa xin tạm dừng.
          </p>
        )}
        <Controls mode={mode} work={work} grab={grab} />
        <div className="flex flex-col gap-3">
          <Btn tone="primary" className="text-[24px]" onClick={() => game.resume()} autoFocus>
            Tiếp tục
          </Btn>
          <div className="grid grid-cols-2 gap-3">
            <Btn className="text-[17px]" onClick={() => game.retry()} disabled={online && !net.peer}>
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
  const mode = useHud((h) => h.mode);
  const net = useHud((h) => h.net);
  if (!r) return null;
  const online = mode === "online" && net.status === "open";
  const guest = online && net.role === "guest";
  // Online cần đủ hai người mới chơi tiếp được.
  const alone = online && !net.peer;
  const level = LEVELS[index];
  const land = landOf(level.land);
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
        {r.landDone && (
          <div className="rounded-2xl px-4 py-2 text-[15px] font-extrabold text-white" style={{ background: land.color }}>
            Bạn đã nấu hết các quán ở {land.name}! Lên đường tới vùng đất khác thôi.
          </div>
        )}
        {guest ? (
          <div className="mt-1 flex w-full flex-wrap items-center justify-center gap-3">
            <Btn className="text-[17px]" onClick={() => game.leaveRoom()}>
              Rời phòng
            </Btn>
            <span className={`${s.pill} ${s.pulse} px-4 py-2.5 text-[15px]`} role="status">
              Chờ chủ phòng chọn chơi lại hay sang màn khác...
            </span>
          </div>
        ) : (
          <>
            {alone && <div className="text-[14px] font-bold text-[#ee5a3a]">Bạn chơi đã rời phòng. Về bản đồ để chờ người khác vào nhé.</div>}
            <div className="mt-1 flex w-full flex-wrap justify-center gap-3">
              <Btn className="text-[17px]" onClick={() => game.quit()} autoFocus={alone}>
                Bản đồ
              </Btn>
              <Btn className="text-[17px]" onClick={() => game.retry()} autoFocus={!r.hasNext && !r.landDone && !alone} disabled={alone}>
                Chơi lại
              </Btn>
              {r.hasNext && (
                <Btn tone="green" className="px-7 text-[20px]" onClick={() => game.next()} autoFocus={!alone} disabled={alone}>
                  Màn tiếp ›
                </Btn>
              )}
              {r.landDone && (
                <Btn tone="green" className="px-6 text-[19px]" onClick={() => game.travel()} autoFocus={!alone}>
                  Vùng đất khác ›
                </Btn>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
