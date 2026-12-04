/* =========================================================
   목차
   1. 설정값  ← 속도·바퀴 수는 여기서만 바꾸면 됨
   2. 준비 (요소 찾기, 아이콘 넣기, 프로필 로고)
   3. 로딩 선 그리기
   4. 시작 화면으로 전환
   5. 실행
   ========================================================= */


/* ========== 1. 설정값 ========== */
const SETTINGS = {
  speed: 1,      // 전체 템포 배율 (1보다 크면 느려지고, 작으면 빨라짐)
  draw: 1400,    // 선을 그리는 시간 (ms)
  hold: 700,     // 다 그린 상태로 멈춰 있는 시간 (ms)
  erase: 1400,   // 선을 푸는 시간 (ms)
  overlap: 500,  // 선이 풀리는 중 다음 선이 미리 출발하는 시간 (ms, erase보다 작게)
  laps: 1,       // 시작 화면 전에 온전히 도는 바퀴 수
                 // 그 다음 반바퀴(그리기)를 하는 동안 로고가 타일로 날아감

  tileStart: 0.35, // 날아가기 시작하고 이 비율만큼 지나면 타일들이 들어오기 시작
  tileStagger: 0.45, // 타일이 왼쪽 → 오른쪽으로 퍼지는 간격 (ms / px, 클수록 천천히 퍼짐)
  logoBgAt: 0.55,  // 날아가는 시간 중 이 비율쯤 로고 타일 배경이 나타남
};


/* ========== 2. 준비 ========== */
const $ = sel => document.querySelector(sel);

const stage = $(".stage");
const svg = stage.querySelector("svg");
const shape = $("#shape");
const slot = $("#slot");
const startScreen = $("#start");
const caption = $(".caption");

// 시간 계산 (ms)
const T_DRAW = SETTINGS.draw * SETTINGS.speed;
const T_HOLD = SETTINGS.hold * SETTINGS.speed;
const T_ERASE = SETTINGS.erase * SETTINGS.speed;
const RUN = T_DRAW + T_HOLD + T_ERASE;                                 // 선 하나가 나타나서 사라질 때까지
const PERIOD = RUN - Math.min(SETTINGS.overlap * SETTINGS.speed, T_ERASE); // 다음 선이 출발하는 간격
const FINAL = SETTINGS.laps;      // 반바퀴만 도는 마지막 선의 번호
const FLY_AT = FINAL * PERIOD;    // 마지막 선이 출발하는 순간 = 로고가 날아가기 시작
const FLY = T_DRAW;               // 마지막 선을 다 그리는 순간 = 로고가 타일에 안착

// 흰 선은 로고 모양(#shape)을 그대로 복사해서 사용
// 선이 겹치는 순간에는 두 개가 동시에 필요하므로 하나 더 복제해서 번갈아 사용
const outlineA = $("#outline");
outlineA.setAttribute("d", shape.getAttribute("d"));

// 프로필 자리에 들어갈 작은 로고: 큰 로고를 복제 (그림자 필터는 원본 것을 같이 씀)
const miniSvg = svg.cloneNode(true);
miniSvg.querySelector("defs").remove();
miniSvg.querySelectorAll("[id]").forEach(el => el.removeAttribute("id"));
miniSvg.setAttribute("aria-hidden", "true");
$("#accountPic").appendChild(miniSvg);

// 선 두 개(겹칠 때 번갈아 사용)를 준비
function makeLines(first) {
  const second = first.cloneNode(true);
  second.removeAttribute("id");
  first.after(second);
  return { lines: [first, second], len: first.getTotalLength() };
}
const main = makeLines(outlineA);
const mini = makeLines(miniSvg.querySelector(".outline"));
const [outlineB] = main.lines.slice(1);

// 타일 아이콘·이름 넣기: <div class="tile" data-icon="user">About</div>
document.querySelectorAll(".tile").forEach(tile => {
  const name = tile.dataset.icon;
  const text = !tile.children.length && tile.textContent.trim();
  if (text) {
    tile.textContent = "";
    tile.insertAdjacentHTML("beforeend", `<span class="label"></span>`);
    tile.lastChild.textContent = text;
  }
  if (name && ICONS[name]) {
    tile.insertAdjacentHTML("afterbegin",
      `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`);
  }
});


/* ========== 3. 로딩 선 그리기 ========== */

// 머티리얼 디자인 표준 곡선 cubic-bezier(0.4, 0, 0.2, 1)
function cubicBezier(x1, y1, x2, y2) {
  const bx = t => 3 * x1 * t * (1 - t) ** 2 + 3 * x2 * t * t * (1 - t) + t ** 3;
  const by = t => 3 * y1 * t * (1 - t) ** 2 + 3 * y2 * t * t * (1 - t) + t ** 3;
  const dx = t => 3 * x1 * (1 - t) ** 2 + 6 * (x2 - x1) * t * (1 - t) + 3 * (1 - x2) * t * t;
  return x => {
    let t = x;
    for (let i = 0; i < 8; i++) {
      const d = dx(t);
      if (Math.abs(d) < 1e-6) break;
      t -= (bx(t) - x) / d;
      t = Math.min(1, Math.max(0, t));
    }
    return by(t);
  };
}
const EASE_CSS = "cubic-bezier(0.4, 0, 0.2, 1)";
const ease = cubicBezier(0.4, 0, 0.2, 1);
const clamp01 = v => Math.min(1, Math.max(0, v));

// 선 하나가 출발한 지 u(ms) 지났을 때의 모습을 그림 (len: 경로 길이)
// final 이면 다 그린 상태에서 멈추고 풀리지 않음 (마지막 반바퀴)
function render(el, len, u, final = false) {
  if (final) u = Math.min(u, T_DRAW);
  if (u < 0 || u > RUN) {
    el.style.visibility = "hidden";
    return;
  }
  const head = ease(clamp01(u / T_DRAW)) * len;
  const tail = ease(clamp01((u - T_DRAW - T_HOLD) / T_ERASE)) * len;
  const visible = head - tail;

  if (visible < 1) {
    // 길이가 0에 가까우면 둥근 끝(round cap)만 점처럼 남으므로 숨김
    el.style.visibility = "hidden";
  } else {
    el.style.visibility = "visible";
    el.style.strokeDasharray = `${visible} ${len * 2}`;
    el.style.strokeDashoffset = -tail;
  }
}


/* ========== 4. 시작 화면으로 전환 ========== */

// 타일들이 왼쪽 열부터 차례로 날아 들어오도록 지연 시간 지정
function staggerTiles() {
  const base = FLY * SETTINGS.tileStart;
  const x0 = $(".groups").getBoundingClientRect().left;
  startScreen.querySelectorAll(".tile:not(.logo-tile)").forEach(tile => {
    const r = tile.getBoundingClientRect();
    const delay = base + (r.left - x0) * SETTINGS.tileStagger + r.top * 0.08;
    tile.style.setProperty("--d", `${delay}ms`);
  });
  startScreen.style.setProperty("--head-delay", `${base}ms`);
  startScreen.style.setProperty("--bg-delay", `${FLY * SETTINGS.logoBgAt}ms`);
}

// 로고를 로고 타일 자리로 날려 보냄 (선은 같은 SVG 안에 있어 함께 줄어듦)
function startFly() {
  startScreen.removeAttribute("aria-hidden");
  staggerTiles();
  document.body.classList.add("go");

  const from = stage.getBoundingClientRect();
  const to = slot.getBoundingClientRect();
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const scale = to.width / from.width;

  stage.animate(
    [{ transform: "none" }, { transform: `translate(${dx}px, ${dy}px) scale(${scale})` }],
    { duration: FLY, easing: EASE_CSS, fill: "forwards" }
  ).onfinish = land;
}

// 도착: 로고를 타일 안으로 옮겨 넣고 로딩 화면 정리
function land() {
  slot.appendChild(svg);
  stage.remove();
  caption.remove();
  document.body.classList.add("landed");
  render(outlineA, main.len, T_DRAW, true); // 선까지 다 그려진 상태로 고정
  outlineB.style.visibility = "hidden";
}


/* ========== 5. 실행 ========== */
let t0 = null;
let flying = false;

function frame(now) {
  if (t0 === null) t0 = now;
  const t = now - t0;
  const k = Math.min(Math.floor(t / PERIOD), FINAL); // 지금 몇 번째 선인지

  // 현재 선(k)과 아직 풀리고 있을 수 있는 직전 선(k-1)을 각각 그림
  render(main.lines[k % 2], main.len, t - k * PERIOD, k === FINAL);
  render(main.lines[(k + 1) % 2], main.len, t - (k - 1) * PERIOD);

  if (!flying && t >= FLY_AT) {
    flying = true;
    startFly();
  }
  // 마지막 선을 다 그렸고 직전 선도 다 풀렸으면 멈춤
  if (t >= FLY_AT + T_DRAW && t >= (FINAL - 1) * PERIOD + RUN) return;
  requestAnimationFrame(frame);
}

// 프로필 자리의 작은 로고: 끝없이 반복
function miniFrame(now) {
  const k = Math.floor(now / PERIOD);
  render(mini.lines[k % 2], mini.len, now - k * PERIOD);
  render(mini.lines[(k + 1) % 2], mini.len, now - (k - 1) * PERIOD);
  requestAnimationFrame(miniFrame);
}

if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
  // 움직임 줄이기 설정이면 바로 시작 화면 (작은 로고는 다 그려진 채로 멈춤)
  startScreen.removeAttribute("aria-hidden");
  document.body.classList.add("go");
  land();
  render(mini.lines[0], mini.len, T_DRAW, true);
} else {
  requestAnimationFrame(frame);
  requestAnimationFrame(miniFrame);
}
