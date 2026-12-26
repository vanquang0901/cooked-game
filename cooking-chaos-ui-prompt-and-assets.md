# Cooking Chaos — UI Redesign Prompt & Asset References

Tài liệu này gồm prompt triển khai giao diện cho AI Coding Agent và danh sách asset/reference cho **Cooking Chaos**, game nấu ăn co-op online có phong cách vui nhộn, tối giản, lấy cảm hứng từ Overcooked.

## 1. Project context

- Platform: Web
- Rendering: Three.js, React Three Fiber, Drei
- Frontend: React + TypeScript + Vite
- Camera: Fixed isometric orthographic
- Art style: Stylized cartoon 2.5D
- Characters: 2D sprite có animation theo hướng; môi trường và thiết bị bếp có thể là 3D stylized
- Multiplayer: Online co-op, chính xác 2 người chơi mỗi room
- Gameplay loop: Nhận order → lấy nguyên liệu → sơ chế → nấu → đặt món lên đĩa sạch → phục vụ → nhận tiền/tip → thu gom đĩa bẩn → rửa đĩa để tái sử dụng.

## 2. Prompt for AI Coding Agent

Sao chép toàn bộ prompt sau và đưa vào AI Coding Agent đang làm việc trên repository.

```text
You are a senior game UI/UX designer and frontend game developer.

Redesign and simplify the existing Cooking Chaos game interface. The target visual direction is a cheerful, readable, playful cooking-game HUD inspired by Overcooked.

IMPORTANT: This is an existing game project. Do not create a new project, replace the architecture, or remove working gameplay features.

A. INSPECT THE PROJECT FIRST

1. Inspect the repository structure and frontend entry points.
2. Identify the current game scene, HUD, menus, lobby, level flow, state stores, networking layer, and shared types.
3. Find where score, timer, orders, plates, player status, interaction state, and level results come from.
4. Identify existing UI components and styling conventions.
5. Write a short implementation plan based on the actual codebase.
6. Preserve all existing working behavior and integrate with real game state.

Do not assume file names or state structures. Inspect the code first.

B. OVERALL UI/UX DIRECTION

- Simple and gameplay-first, inspired by Overcooked.
- Bright, friendly, playful cartoon presentation.
- Clear hierarchy and readable typography.
- Large, recognizable icons and short labels.
- Minimal panels and borders.
- Warm, soft colors.
- Keep the kitchen and player characters visible.
- Use small animations only when they communicate useful feedback.
- Avoid excessive gradients, glassmorphism, dark dashboard panels, complex cards, and decorative clutter.

Suggested palette:
- Warm cream / off-white for paper surfaces.
- Soft orange for highlights.
- Tomato red for urgent orders and warnings.
- Leaf green for completed/positive states.
- Sky blue for secondary information.
- Warm brown for wood, outlines, and text.

Use the existing design system if one exists. Do not introduce an unrelated visual language.

C. IN-GAME HUD

The gameplay HUD should contain only four primary information groups:
1. Orders
2. Timer
3. Score / money
4. Plates

C1. ORDER TICKETS
- Place order tickets at the top-left or across the upper edge.
- Each ticket should look like a small illustrated paper receipt.
- Show the dish icon prominently and a short dish name.
- Show remaining time using a simple visual indicator.
- Show reward/tip compactly if this information exists.
- Use a warning color or subtle pulse only when an order is close to expiring.
- Completed or expired tickets should transition cleanly and leave the active queue.
- Do not show long descriptions or unnecessary metadata.

Create or refine: OrderTicket, OrderQueue.
Connect these components to real order state. Do not hardcode sample orders.

C2. COUNTDOWN TIMER
- Place the timer at the top-center.
- Make remaining time immediately readable.
- Use a simple rounded or badge-like treatment.
- Change its visual state when time is running low.
- Do not add a large timer panel.

Create or refine: CountdownTimer.
Use the authoritative game/session timer already present. Do not create a separate timer that can drift from game state.

C3. SCORE / MONEY
- Place score or money at the top-right.
- Use a large number and a small coin/star icon if suitable assets exist.
- Animate score changes briefly and subtly.
- Show tips as small floating feedback near the score or serving area, not as a permanent panel.

Create or refine: ScoreDisplay.
Read real score/reward state. Do not calculate or award rewards in the UI.

C4. PLATE COUNTER
- Place a compact plate status display near the bottom-left or another low-obstruction screen edge.
- Show clean, dirty, and washing plates with small icons and counts.
- Make clean-plate count easiest to notice.
- Use tiny transition feedback when a plate becomes dirty, starts washing, or becomes clean.
- Do not create a large inventory-management panel.

Create or refine: PlateCounter.
Use real plate instances and lifecycle from game state. Do not use a disconnected counter.

D. CONTEXTUAL INTERACTION UI

Interaction prompts should appear only when a player is close enough to interact with an object.

Examples:
- [E] PICK UP
- [E] CHOP
- [E] COOK
- [E] WASH
- [E] SERVE
- [SPACE] THROW (only if throwing is an existing supported mechanic)

Requirements:
- Show the prompt near the relevant player/object or in a small unobtrusive HUD position.
- Display only the action that is currently valid.
- Hide the prompt when the player moves out of range.
- Reflect disabled/unavailable actions correctly.
- During chopping, cooking, washing, or another timed action, show a compact progress indicator.
- Do not show a permanent control legend covering the game.

Create or refine: InteractionPrompt, ProgressIndicator.
Consume the existing interaction state. Do not implement a second interaction system.

E. MAIN MENU

Keep the main menu simple and immediately understandable.
Primary actions:
- Play
- Online Co-op
- Settings

Requirements:
- Use a friendly illustrated cooking-world background if suitable assets already exist.
- Make the primary action visually clear.
- Avoid many secondary buttons.
- Connect every button to the existing navigation/game flow.

Create or refine: MainMenu.

F. MULTIPLAYER LOBBY

The game supports exactly two players per room.
Show:
- Two player slots.
- Player avatar/character preview.
- Player name.
- Connection status.
- Ready status.
- Room code and copy action, if room codes are part of the current flow.
- Create Room / Join Room actions if supported by existing networking.
- Ready / Start controls according to current host and player rules.

Requirements:
- Make it obvious whether the second player has joined.
- Show connecting/reconnecting/disconnected states clearly but compactly.
- Do not fake a connected player.
- Do not allow starting unless actual game rules permit it.
- Preserve the current Colyseus/WebSocket room lifecycle and server authority.

Create or refine: MultiplayerLobby.

G. WORLD AND LEVEL SELECTION

Present the campaign as an illustrated world map rather than a complex menu.
- Each world is represented by a simple illustrated area or themed node.
- Each world contains exactly five levels.
- Show level nodes, lock state, earned stars, and best score when available.
- Make the currently available level easy to identify.
- Read world/level progression from real campaign data.

Planned world themes:
- Green Valley
- Ocean Bay
- Asian Street
- Italian Town
- Magic Kingdom

Do not invent progression state or unlock levels in the client.
Create or refine: WorldMap, LevelSelect (if a separate component is needed).

H. LEVEL RESULTS

After a level ends, show a compact results screen.
Include:
- Final score.
- Earned stars.
- Completed orders.
- Tips/rewards, if available.
- Retry.
- Next Level, when unlocked.
- World Map / Back.

Requirements:
- Use the actual server/session result.
- Do not award stars or calculate authoritative results in the UI.
- Buttons must follow real progression rules.
- Keep the result screen celebratory but not cluttered.

Create or refine: LevelResults.

I. COMPONENT ORGANIZATION

Reuse existing components where practical. If the project structure supports it, organize UI components around:
- GameHUD
- OrderTicket
- OrderQueue
- CountdownTimer
- ScoreDisplay
- PlateCounter
- InteractionPrompt
- ProgressIndicator
- MainMenu
- MultiplayerLobby
- WorldMap
- LevelResults

Do not create duplicate state stores or duplicate domain logic merely to support the new UI.

J. TECHNICAL REQUIREMENTS

- Use the project's existing React + TypeScript + Vite + React Three Fiber setup.
- React should manage menus and HUD; do not trigger React re-renders on every animation frame.
- Keep high-frequency game rendering and simulation in the existing game runtime.
- Use existing Zustand stores or state layer.
- Preserve server-authoritative multiplayer behavior.
- The server remains authoritative for orders, cooking deadlines, score, plate lifecycle, level completion, and rewards.
- Keep UI types aligned with shared TypeScript types.
- Avoid `any` unless the existing codebase has a documented reason.
- Make components responsive for desktop, laptop, and tablet.
- Ensure HUD elements do not block important kitchen interactions.
- Respect accessibility basics: contrast, readable text, clear focus states, and keyboard interaction.

K. IMPLEMENTATION PROCESS

1. Inspect and report the current UI architecture.
2. Identify the smallest set of components that should change.
3. Implement the in-game HUD first.
4. Implement contextual interaction prompts.
5. Simplify the main menu and multiplayer lobby.
6. Simplify world/level selection and results screens.
7. Test all existing navigation and gameplay flows.
8. Run TypeScript checks, linting, and relevant tests.
9. Fix regressions before finishing.

Do not rewrite the entire UI in one pass if that risks breaking the game.

L. ACCEPTANCE CRITERIA

The task is complete only when:
- The kitchen remains the visual focus during gameplay.
- The HUD clearly presents orders, timer, score, and plate status.
- Interaction prompts appear only when relevant.
- Order, score, timer, and plate information are connected to real game state.
- The two-player lobby reflects actual network state.
- Menus and results screens are visually consistent with the new style.
- Existing gameplay and multiplayer behavior still work.
- No important button is inert.
- No mock data has replaced live game data.
- TypeScript checks and relevant tests pass.

At the end, provide:
1. A summary of changed files.
2. A summary of UI/UX changes.
3. Any assumptions made.
4. Tests and commands executed, with results.
5. Any remaining issues or assets that still need to be supplied.
```

## 3. Asset & visual reference guide

### 3.1 Art direction

| Khu vực | Hướng tham khảo | Tránh |
|---|---|---|
| HUD | Ticket giấy nhỏ, bộ đếm bo tròn, icon đơn giản | Dashboard, nhiều chữ |
| Buttons | Bo tròn, thân thiện, trạng thái hover/pressed rõ | Nút corporate mảnh |
| Colors | Cream, orange, tomato red, leaf green, sky blue, warm brown | Neon, gradient dày |
| Typography | Font tròn, vui nhộn, dễ đọc | Font quá mảnh hoặc khó đọc |
| Icons | Silhouette rõ, nhận diện nhanh | Icon quá chi tiết và nhỏ |
| Feedback | Pop, bounce, sparkle, tip nổi ngắn | Animation dài che gameplay |
| Menus | Minh họa thế giới nấu ăn | Sidebar quản trị, nhiều panel |

### 3.2 Asset inventory

| Nhóm | Assets cần có | Định dạng gợi ý |
|---|---|---|
| Food icons | Burger, salad, fries, các món ăn và nguyên liệu | SVG / PNG / WebP |
| Ingredient icons | Lettuce, tomato, meat, cheese, bread, potato... | SVG / PNG / WebP |
| HUD icons | Plate, coin, star, clock, check, warning | SVG |
| Order tickets | Nền giấy/ticket, mép giấy xé nếu cần | SVG / PNG |
| UI surfaces | Nền giấy cream, bảng gỗ, button states | SVG / PNG / CSS |
| Character UI | Portrait nhân vật, avatar thumbnail, ready indicator | PNG / WebP |
| World map | Green Valley, Ocean Bay, Asian Street, Italian Town, Magic Kingdom | PNG / WebP |
| Level markers | Locked, unlocked, current, completed, star states | SVG / PNG |
| Results | Star burst, coin/tip feedback, celebration particles | SVG / PNG / sprite |
| Audio (optional) | Button click, order notification, success, warning | OGG / MP3 / WAV |

### 3.3 Nguồn tham khảo assets

Kiểm tra license và yêu cầu attribution của từng asset trước khi đưa vào game thương mại.

1. **Kenney — Game Assets:** https://kenney.nl/assets — UI packs, icons, buttons, props và game assets tổng quát.
2. **Game-icons.net:** https://game-icons.net/ — icon thức ăn, nấu nướng, timer, plate và trạng thái. Kiểm tra license/attribution từng icon.
3. **OpenGameArt:** https://opengameart.org/ — 2D UI art, sprites, background và sound effects. License tùy từng asset.
4. **Google Fonts:** https://fonts.google.com/ — tìm font tròn, thân thiện, dễ đọc; kiểm tra hỗ trợ ký tự tiếng Việt nếu cần.
5. **Fontsource:** https://fontsource.org/ — self-host font trong ứng dụng web.

### 3.4 Từ khóa tìm kiếm

- `cartoon cooking game UI`
- `overcooked inspired game HUD`
- `cartoon food icons`
- `hand drawn food icons`
- `paper order ticket UI`
- `cartoon rounded game buttons`
- `cute cooking game icons`
- `cartoon kitchen game assets`
- `isometric cartoon kitchen props`
- `playful world map game UI`
- `cartoon star reward icon`
- `cartoon coin icon`

Dùng Overcooked làm nguồn cảm hứng ở mức phong cách và nguyên tắc UX. Không sao chép artwork, logo, nhân vật hoặc UI asset độc quyền của game.

### 3.5 Quy tắc tích hợp assets

- Ưu tiên SVG cho icon UI đơn giản để hiển thị sắc nét ở nhiều kích thước.
- Dùng PNG/WebP cho minh họa, texture và artwork.
- Chỉ dùng sprite sheet khi asset thực sự cần animation theo frame.
- Giữ icon đồng nhất về độ dày nét, góc bo và mức độ chi tiết.
- Định nghĩa thang kích thước icon chung (small, medium, large).
- Tôn trọng cấu trúc thư mục hiện tại của repository. Cấu trúc tham khảo:

```text
apps/
  web/
    public/
      assets/
        ui/
          icons/
          buttons/
          panels/
          tickets/
        food/
          ingredients/
          dishes/
        characters/
          portraits/
        worlds/
          green-valley/
          ocean-bay/
          asian-street/
          italian-town/
          magic-kingdom/
        effects/
        audio/
```

Tên file nên rõ ràng và ổn định, ví dụ:

- `icon-plate-clean.svg`
- `icon-plate-dirty.svg`
- `icon-timer.svg`
- `icon-coin.svg`
- `icon-star.svg`
- `ticket-paper.svg`
- `dish-burger.webp`
- `dish-salad.webp`
- `dish-fries.webp`

Không đổi tên hoặc di chuyển assets hiện có trước khi kiểm tra import path. Không đưa asset không rõ license vào bản build thương mại.

## 4. Bố cục HUD tham khảo

```text
┌──────────────────────────────────────────────────────────────────┐
│ [ORDER: BURGER] [ORDER: SALAD]       [ 02:35 ]       [★ 1250]    │
│                                                                  │
│                         KITCHEN                                  │
│                    (main gameplay area)                          │
│                                                                  │
│ [Clean plates: 2] [Dirty: 1] [Washing: 1]        [Player status] │
└──────────────────────────────────────────────────────────────────┘
```

Đây là sơ đồ phân cấp thông tin, không phải layout pixel cố định. Điều chỉnh theo camera, viewport và vùng tương tác thực tế.

### Thứ tự ưu tiên thị giác

1. Kitchen và players — ưu tiên cao nhất.
2. Active orders và timer — cần đọc nhanh.
3. Score và plate status — luôn thấy nhưng gọn.
4. Connection/player details — thông tin phụ.
5. Interaction prompt — chỉ hiện theo ngữ cảnh.

## 5. Final design checklist

- [ ] HUD chỉ nhấn mạnh Orders, Timer, Score và Plates.
- [ ] Order tickets nhỏ gọn, dễ quét mắt.
- [ ] Timer dễ đọc nhưng không chiếm spotlight.
- [ ] Score feedback ngắn, không chặn gameplay.
- [ ] Plate states được biểu diễn rõ ràng.
- [ ] Interaction prompts chỉ hiện khi cần.
- [ ] Progress indicators chỉ hiện trong timed actions.
- [ ] Main menu có ít lựa chọn, dễ hiểu.
- [ ] Lobby thể hiện chính xác hai player slots.
- [ ] World map và level selection dùng progression data thật.
- [ ] Results screen dùng kết quả authoritative từ session/server.
- [ ] Tất cả buttons đều hoạt động.
- [ ] Không thêm mock state hoặc duplicate game logic.
- [ ] Đã kiểm tra license và attribution của assets.
- [ ] TypeScript checks và tests liên quan đều pass.
