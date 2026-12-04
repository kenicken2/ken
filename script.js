/* =========================================================
   목차
   1. 설정값  ← 속도·바퀴 수는 여기서만 바꾸면 됨
   2. 준비 (요소 찾기, 아이콘 넣기, 프로필 로고)
   3. 로딩 선 그리기
   4. 시작 화면으로 전환
   5. 타일 누르기 (윈도우 8 기울기)
   6. 타일 열기 (뒤집히며 확대 → 링크 이동)
   7. 시계 타일
   8. 실행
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

  pressTilt: 12,   // 타일을 누를 때 기울어지는 최대 각도 (도)
  launch: 750,     // 타일이 뒤집히며 화면 전체로 커지는 시간 (ms)
  launchHold: 500, // 주소가 "#" 인 타일: 다 열린 뒤 이만큼 있다가 다시 닫힘 (ms)
};


/* ========== 2. 준비 ========== */
const $ = sel => document.querySelector(sel);
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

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
  startScreen.querySelectorAll(".tile").forEach(tile => {
    if (tile.classList.contains("logo-tile") || reduceMotion) tile.classList.add("in");
  });
  slot.appendChild(svg);
  stage.remove();
  caption.remove();
  document.body.classList.add("landed");
  render(outlineA, main.len, T_DRAW, true); // 선까지 다 그려진 상태로 고정
  outlineB.style.visibility = "hidden";
}


/* ========== 5. 타일 누르기 (윈도우 8 기울기) ========== */
// 누른 지점 쪽이 안으로 눌리듯 기울어짐. 가운데를 누르면 그냥 살짝 작아짐.
startScreen.querySelectorAll(".tile").forEach(tile => {
  // 등장 애니메이션이 끝나야 기울기를 줄 수 있음
  tile.addEventListener("animationend", () => tile.classList.add("in"));

  const release = () => {
    tile.classList.remove("pressed");
    tile.style.removeProperty("--rx");
    tile.style.removeProperty("--ry");
  };

  tile.addEventListener("pointerdown", e => {
    if (!tile.classList.contains("in")) return;
    const r = tile.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;  // -0.5(왼쪽) ~ 0.5(오른쪽)
    const y = (e.clientY - r.top) / r.height - 0.5;  // -0.5(위)   ~ 0.5(아래)
    // 큰 타일일수록 덜 기울어짐
    const k = SETTINGS.pressTilt * 2 * Math.min(1, 160 / Math.max(r.width, r.height));
    tile.style.setProperty("--ry", `${x * k}deg`);
    tile.style.setProperty("--rx", `${-y * k}deg`);
    tile.classList.add("pressed");
  });
  tile.addEventListener("pointerup", release);
  tile.addEventListener("pointerleave", release);
  tile.addEventListener("pointercancel", release);
});


/* ========== 6. 타일 열기 (뒤집히며 확대 → 링크 이동) ========== */
let launching = false;

function launchTile(tile) {
  const href = tile.getAttribute("href");
  const hasLink = href && href !== "#";
  launching = true;

  // 타일 색과 글자색 (로고 타일은 배경이 .tile-bg 에 있음)
  const bg = getComputedStyle(tile.querySelector(".tile-bg") || tile).backgroundColor;
  const fg = getComputedStyle(tile).color;

  // 앞면: 타일 모습 그대로 복사
  const front = document.createElement("div");
  const keep = [...tile.classList].filter(c => !["tile", "in", "pressed"].includes(c));
  front.className = ["face", "front", ...keep].join(" ");
  tile.childNodes.forEach(n => front.appendChild(n.cloneNode(true)));
  front.querySelector(".tile-bg")?.remove();

  // 뒷면: 타일 색 + 가운데 큰 아이콘 (아이콘이 없으면 타일 글자)
  const back = document.createElement("div");
  back.className = "face back";
  const icon = tile.querySelector(".ico, .slot svg");
  if (icon) {
    const big = icon.cloneNode(true);
    big.classList.add("splash-ico");
    back.appendChild(big);
  } else {
    const text = document.createElement("span");
    text.className = "splash-text";
    text.textContent = (tile.querySelector(".big, .label") || tile).textContent.trim();
    back.appendChild(text);
  }

  [front, back].forEach(face => {
    face.style.background = bg;
    face.style.color = fg;
    face.querySelectorAll("[id]").forEach(el => el.removeAttribute("id"));
  });

  const box = document.createElement("div");
  box.className = "launch";
  box.append(front, back);
  document.body.appendChild(box);

  tile.style.visibility = "hidden";
  document.body.classList.add("launching");

  const r = tile.getBoundingClientRect();
  const anim = box.animate([
    { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`,
      transform: "perspective(2000px) rotateY(0deg)" },
    { left: "0px", top: "0px", width: `${innerWidth}px`, height: `${innerHeight}px`,
      transform: "perspective(2000px) rotateY(180deg)" },
  ], { duration: SETTINGS.launch, easing: "cubic-bezier(0.5, 0, 0.2, 1)", fill: "forwards" });

  anim.onfinish = () => {
    if (isWebLink(tile)) {
      // 클릭할 때 미리 만들어 둔 기록 칸을 링크 페이지로 바꿔치기 (아래 click 참고)
      location.replace(tile.href);
      return;
    }
    // 메일(mailto:) 등은 메일 앱만 열리고 페이지는 그대로이므로 실행 후 다시 닫음
    if (hasLink) location.href = tile.href;
    // 주소가 아직 "#" 이면 잠깐 보여 주고 거꾸로 닫힘
    setTimeout(() => {
      document.body.classList.remove("launching");
      anim.onfinish = resetLaunch;
      anim.reverse();
    }, SETTINGS.launchHold);
  };
}

// http(s) 주소로 가는 타일인지 ("#", 비어 있음, mailto: 등은 제외)
function isWebLink(tile) {
  const href = tile.getAttribute("href");
  return !!href && href !== "#" && /^https?:/.test(tile.href);
}

// 열기 효과 정리 (닫힌 뒤, 또는 링크 페이지에서 뒤로 가기로 돌아왔을 때)
function resetLaunch() {
  document.querySelectorAll(".launch").forEach(el => el.remove());
  document.body.classList.remove("launching");
  startScreen.querySelectorAll(".tile").forEach(t => (t.style.visibility = ""));
  launching = false;
}
addEventListener("pageshow", e => { if (e.persisted) resetLaunch(); });

startScreen.querySelectorAll(".tile").forEach(tile => {
  tile.addEventListener("click", e => {
    // 새 탭 열기(Ctrl/⌘ 클릭, target="_blank")는 브라우저 기본 동작 그대로
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (tile.target === "_blank") return;
    e.preventDefault();
    if (launching || !tile.classList.contains("in")) return;
    const href = tile.getAttribute("href");
    if (reduceMotion) {
      if (href && href !== "#") location.href = tile.href;
      return;
    }
    // 뒤로 가기 문제 방지:
    // 애니메이션이 끝난 뒤에 이동하면 브라우저가 "사용자가 누른 이동"으로 보지 않아
    // 뒤로 가기를 눌렀을 때 이 사이트를 건너뛰는 경우가 있음.
    // 그래서 클릭한 순간에 기록 칸을 하나 만들어 두고, 애니메이션이 끝나면 그 칸을 링크로 바꿔치기함.
    if (isWebLink(tile)) history.pushState(null, "", location.href);
    launchTile(tile);
  });
});


/* ========== 7. 시계 타일 ========== */
const clockTime = $("#clockTime");
const clockDate = $("#clockDate");

function updateClock() {
  const now = new Date();
  // 예: 16:28 / 12월 4일 금요일
  clockTime.textContent = now.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false });
  clockDate.textContent = now.toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "long" });
  // 다음 분이 바뀌는 순간에 맞춰 다시 갱신
  setTimeout(updateClock, 60000 - (now.getSeconds() * 1000 + now.getMilliseconds()));
}
if (clockTime) updateClock();


/* ========== 8. 실행 ========== */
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

if (reduceMotion) {
  // 움직임 줄이기 설정이면 바로 시작 화면 (작은 로고는 다 그려진 채로 멈춤)
  startScreen.removeAttribute("aria-hidden");
  document.body.classList.add("go");
  land();
  render(mini.lines[0], mini.len, T_DRAW, true);
} else {
  requestAnimationFrame(frame);
  requestAnimationFrame(miniFrame);
}
