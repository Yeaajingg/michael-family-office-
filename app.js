/* 미카엘가족 · 가족 비서실
   정적 페이지(GitHub Pages). 입력한 내용은 이 브라우저의 localStorage에만 저장됩니다.
   민감정보(전화번호·주소·계좌)는 코드와 화면 어디에도 넣지 않습니다. */
(function () {
  "use strict";

  /* ── 설정 ─────────────────────────────────────────── */
  var PIN_HASH = "e9fcc34d4cd9e9029fc45fc7a28c578bfc4cce91a57c73531e9f3f943b702df7"; // SHA-256
  var PIN_HASH_FALLBACK = "2d7ed9af"; // crypto.subtle 미지원 환경용
  var NS = "michaelFamily.v1.";
  var UNLOCK_DAYS = 30;
  var SESSION_KEY = "session";

  /* ── 저장소 ───────────────────────────────────────── */
  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(NS + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem(NS + key, JSON.stringify(value)); } catch (e) {}
  }
  function drop(key) {
    try { localStorage.removeItem(NS + key); } catch (e) {}
  }

  /* ── 유틸 ─────────────────────────────────────────── */
  function $(id) { return document.getElementById(id); }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === "text") node.textContent = attrs[k];
        else if (k === "html") node.innerHTML = attrs[k];
        else if (k === "class") node.className = attrs[k];
        else if (k.slice(0, 2) === "on") node.addEventListener(k.slice(2), attrs[k]);
        else node.setAttribute(k, attrs[k]);
      });
    }
    (children || []).forEach(function (c) { if (c) node.appendChild(c); });
    return node;
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  var WEEK = ["일", "월", "화", "수", "목", "금", "토"];

  function parseDate(str) {
    var p = String(str || "").split("-");
    if (p.length !== 3) return null;
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    return isNaN(d.getTime()) ? null : d;
  }

  function todayISO() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }

  function shortDate(str) {
    var d = parseDate(str);
    if (!d) return { md: str, wd: "" };
    return {
      md: (d.getMonth() + 1) + "/" + d.getDate(),
      wd: WEEK[d.getDay()]
    };
  }

  function stamp() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" +
      String(d.getDate()).padStart(2, "0") + " " +
      String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  var toastTimer = null;
  function toast(msg) {
    var t = $("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("show"); }, 2200);
  }

  /* ── 잠금 ─────────────────────────────────────────── */
  function sha256Hex(text) {
    if (window.crypto && window.crypto.subtle && window.crypto.subtle.digest) {
      var bytes = new TextEncoder().encode(text);
      return window.crypto.subtle.digest("SHA-256", bytes).then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf), function (b) {
          return ("0" + b.toString(16)).slice(-2);
        }).join("");
      });
    }
    var h = 0x811c9dc5;
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = (h * 0x01000193) >>> 0;
    }
    return Promise.resolve(("0000000" + h.toString(16)).slice(-8));
  }

  function isUnlocked() {
    try {
      if (sessionStorage.getItem(NS + SESSION_KEY) === "1") return true;
    } catch (e) {}
    var rec = read("unlock", null);
    return !!(rec && rec.until && rec.until > Date.now());
  }

  function lockNow(silent) {
    drop("unlock");
    try { sessionStorage.removeItem(NS + SESSION_KEY); } catch (e) {}
    $("app").hidden = true;
    $("lockScreen").hidden = false;
    clearPin();
    if (!silent) toast("잠겼습니다");
  }

  function openApp() {
    $("lockScreen").hidden = true;
    $("app").hidden = false;
    renderAll();
    window.scrollTo(0, 0);
  }

  var pin = "";
  function paintDots() {
    var dots = $("pinDots").children;
    for (var i = 0; i < dots.length; i++) {
      dots[i].classList.toggle("on", i < pin.length);
    }
  }
  function clearPin() { pin = ""; paintDots(); }

  function setHint(msg, isError) {
    var h = $("pinHint");
    h.textContent = msg;
    h.classList.toggle("err", !!isError);
  }

  function submitPin() {
    if (pin.length !== 4) return;
    sha256Hex(pin).then(function (hex) {
      if (hex === PIN_HASH || hex === PIN_HASH_FALLBACK) {
        if ($("rememberMe").checked) {
          write("unlock", { until: Date.now() + UNLOCK_DAYS * 864e5 });
        } else {
          try { sessionStorage.setItem(NS + SESSION_KEY, "1"); } catch (e) {}
        }
        clearPin();
        setHint("가족끼리 정한 4자리를 눌러 주세요", false);
        openApp();
      } else {
        var wrap = $("lockScreen");
        wrap.classList.remove("shake");
        void wrap.offsetWidth;
        wrap.classList.add("shake");
        setHint("비밀번호가 맞지 않습니다. 다시 확인해 주세요", true);
        clearPin();
      }
    });
  }

  function pressKey(key) {
    if (key === "back") {
      pin = pin.slice(0, -1);
      paintDots();
      return;
    }
    if (key === "clear") {
      clearPin();
      return;
    }
    if (pin.length >= 4) return;
    pin += key;
    paintDots();
    if (pin.length === 4) setTimeout(submitPin, 130);
  }

  function initLock() {
    $("keypad").addEventListener("click", function (ev) {
      var btn = ev.target.closest("[data-key]");
      if (!btn) return;
      pressKey(btn.getAttribute("data-key"));
    });

    document.addEventListener("keydown", function (ev) {
      if (!$("app").hidden) return;
      if (ev.key >= "0" && ev.key <= "9") { pressKey(ev.key); ev.preventDefault(); }
      else if (ev.key === "Backspace") { pressKey("back"); ev.preventDefault(); }
      else if (ev.key === "Escape") { pressKey("clear"); }
    });
  }

  /* ── 구성원 ───────────────────────────────────────── */
  var MEMBERS = [
    { id: "dad", name: "김광호", role: "아빠", color: "#8a6a4f", badge: "비서 대기",
      duty: "경제·주식 브리핑, 큰 결정 정리" },
    { id: "mom", name: "조미진", role: "엄마", color: "#a2647a", badge: "비서 대기",
      duty: "생활 정보·장보기·건강 챙기기" },
    { id: "me", name: "김예진", role: "나", color: "#b9704a", badge: "비서 가동 중",
      duty: "가족 잡무 대행, 일정·혜택 정리" },
    { id: "bro", name: "김성재", role: "동생", color: "#5f7a5b", badge: "비서 대기",
      duty: "학교·생활 체크, 심부름 기록" }
  ];

  function renderMembers() {
    var box = $("members");
    box.innerHTML = "";
    MEMBERS.forEach(function (m) {
      var card = el("div", { class: "member", style: "--m-color:" + m.color });
      card.appendChild(el("div", { class: "member__top" }, [
        el("div", { class: "member__avatar", text: m.name.charAt(0), "aria-hidden": "true" }),
        el("div", null, [
          el("div", { class: "member__name", text: m.name }),
          el("div", { class: "member__role", text: m.role })
        ])
      ]));
      card.appendChild(el("span", { class: "badge", text: m.badge }));
      card.appendChild(el("p", { class: "member__duty", text: m.duty }));
      card.appendChild(el("a", {
        class: "member__go",
        href: "#memo-" + m.id,
        text: "비서에게 한마디 →",
        onclick: function (ev) {
          ev.preventDefault();
          var ta = document.getElementById("memo-" + m.id);
          if (ta) { ta.scrollIntoView({ behavior: "smooth", block: "center" }); ta.focus({ preventScroll: true }); }
        }
      }));
      box.appendChild(card);
    });
  }

  /* ── 일정 ─────────────────────────────────────────── */
  var DEFAULT_SCHEDULE = [
    { id: "seed1", date: "2026-11-28", time: "18:00", title: "예진 집들이", tag: "집들이", done: false },
    { id: "seed2", date: "2026-11-29", time: "12:00", title: "예진 점심 약속 (마곡)", tag: "약속", done: false },
    { id: "seed3", date: "2026-12-01", time: "", title: "12월 가족 일정 한 번에 맞추기", tag: "공지", done: false }
  ];

  function getSchedule() {
    var list = read("schedule", null);
    if (!Array.isArray(list)) { list = DEFAULT_SCHEDULE.slice(); write("schedule", list); }
    return list;
  }

  function saveSchedule(list) { write("schedule", list); }

  function renderSchedule() {
    var list = getSchedule().slice();
    list.sort(function (a, b) {
      if (a.done !== b.done) return a.done ? 1 : -1;
      var ka = a.date + " " + (a.time || "99:99");
      var kb = b.date + " " + (b.time || "99:99");
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });

    var box = $("scheduleList");
    box.innerHTML = "";

    if (!list.length) {
      box.appendChild(el("li", { class: "empty", text: "아직 등록된 일정이 없습니다. 위에서 추가해 보세요." }));
      return;
    }

    var today = todayISO();
    list.forEach(function (item) {
      var d = shortDate(item.date);
      var li = el("li", { class: "item" + (item.done ? " is-done" : "") });

      var check = el("button", {
        type: "button", class: "check", role: "checkbox",
        "aria-checked": item.done ? "true" : "false",
        "aria-label": (item.done ? "완료 취소: " : "완료 표시: ") + item.title,
        text: "✓",
        onclick: function () {
          var all = getSchedule();
          all.forEach(function (x) { if (x.id === item.id) x.done = !x.done; });
          saveSchedule(all);
          renderSchedule();
          renderStats();
        }
      });

      var meta = [];
      if (item.time) meta.push(item.time);
      if (item.tag) meta.push(item.tag);
      if (item.date === today) meta.push("오늘");

      var body = el("div", { class: "item__body" }, [
        el("div", { class: "item__title", text: item.title }),
        meta.length ? el("div", { class: "item__meta", text: meta.join(" · ") }) : null
      ]);

      var del = el("button", {
        type: "button", class: "item__del", text: "✕",
        "aria-label": "삭제: " + item.title,
        onclick: function () {
          saveSchedule(getSchedule().filter(function (x) { return x.id !== item.id; }));
          renderSchedule();
          renderStats();
          toast("일정을 지웠습니다");
        }
      });

      li.appendChild(check);
      li.appendChild(el("div", { class: "item__date" }, [
        el("strong", { text: d.md }),
        el("span", { text: d.wd ? d.wd + "요일" : "" })
      ]));
      li.appendChild(body);
      li.appendChild(del);
      box.appendChild(li);
    });
  }

  function initSchedule() {
    var dateInput = $("scheduleDate");
    if (!dateInput.value) dateInput.value = todayISO();

    $("scheduleForm").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var date = $("scheduleDate").value;
      var title = $("scheduleInput").value.trim();
      if (!date || !title) return;
      var all = getSchedule();
      all.push({ id: uid(), date: date, time: $("scheduleTime").value || "", title: title, tag: "가족", done: false });
      saveSchedule(all);
      $("scheduleInput").value = "";
      $("scheduleTime").value = "";
      renderSchedule();
      renderStats();
      toast("일정을 추가했습니다");
    });
  }

  /* ── 공지 ─────────────────────────────────────────── */
  var NOTICES = [
    "<strong>집들이</strong> — 오늘 저녁, 오시는 길·시간은 가족 단톡방 공지 참고",
    "<strong>연말 혜택</strong> — 스케일링·건강검진은 12월에 몰립니다. 아래 3번에서 하나씩 체크",
    "<strong>개인정보</strong> — 이 페이지에는 전화번호·주소·계좌 정보를 쓰지 않습니다"
  ];

  function renderNotices() {
    var box = $("noticeBoard");
    box.innerHTML = "";
    NOTICES.forEach(function (html) {
      box.appendChild(el("li", { html: html }));
    });
  }

  /* ── 혜택 ─────────────────────────────────────────── */
  var DEFAULT_BENEFITS = [
    { id: "gohyang", tag: "연말정산", title: "고향사랑기부제 — 연 10만 원까지 전액 세액공제",
      desc: "지자체에 10만 원을 기부하면 낸 금액 전액이 세액공제되고 답례품도 옵니다. 12월에 하면 다음 연말정산에 반영됩니다.",
      link: "https://www.ilovegohyang.go.kr", linkLabel: "고향사랑e음" },
    { id: "scaling", tag: "건강", title: "건강보험 스케일링 — 연 1회 (12/31까지)",
      desc: "치과 스케일링은 건강보험이 적용되어 연 1회 받을 수 있습니다. 연말엔 예약이 몰리니 지금 잡으세요." },
    { id: "checkup", tag: "건강", title: "국가건강검진 — 2년마다, 연말 마감",
      desc: "올해 대상자인지 공단 앱에서 조회하고 12월 전에 예약하세요. 미리 안 하면 내년에 몰립니다.",
      link: "https://www.nhis.or.kr", linkLabel: "국민건강보험공단" },
    { id: "hidden", tag: "금융", title: "숨은 보험금·휴면예금 찾기",
      desc: "가족 명의로 잠들어 있는 보험금과 잔고를 한 번에 조회합니다. 보험금은 '파인', 예금은 '어카운트인포'에서 각각 확인하세요.",
      link: "https://fine.fss.or.kr", linkLabel: "파인(fine)" },
    { id: "yearend", tag: "연말정산", title: "연말정산 미리보기 (11~12월)",
      desc: "손택스에서 올해 예상 환급액을 미리 계산해 볼 수 있습니다. 남은 두 달 카드·연금저축 조정에 쓰세요.",
      link: "https://www.hometax.go.kr", linkLabel: "국세청 손택스" },
    { id: "survey", tag: "생활", title: "공공기관 설문·퀴즈 이벤트",
      desc: "엠브레인 설문, 기관 OX퀴즈 같은 소액 리워드. 가족이 링크를 하나씩 돌려 가며 참여하면 금방 쌓입니다." }
  ];

  function getBenefits() {
    var list = read("benefits", null);
    if (!Array.isArray(list)) {
      list = DEFAULT_BENEFITS.map(function (b) { return Object.assign({}, b, { done: false }); });
      write("benefits", list);
    }
    return list;
  }

  function saveBenefits(list) { write("benefits", list); }

  function renderBenefits() {
    var list = getBenefits();
    var box = $("benefitList");
    box.innerHTML = "";

    list.sort(function (a, b) {
      if (a.done !== b.done) return a.done ? 1 : -1;
      return 0;
    });

    if (!list.length) {
      box.appendChild(el("li", { class: "empty", text: "챙길 항목이 없습니다." }));
      return;
    }

    list.forEach(function (b) {
      var li = el("li", { class: "benefit" + (b.done ? " is-done" : "") });

      var check = el("button", {
        type: "button", class: "check", role: "checkbox",
        "aria-checked": b.done ? "true" : "false",
        "aria-label": (b.done ? "완료 취소: " : "완료 표시: ") + b.title,
        text: "✓",
        onclick: function () {
          var all = getBenefits();
          all.forEach(function (x) { if (x.id === b.id) x.done = !x.done; });
          saveBenefits(all);
          renderBenefits();
          renderStats();
        }
      });

      var body = el("div", { class: "benefit__body" });
      if (b.tag) body.appendChild(el("span", { class: "benefit__tag", text: b.tag }));
      body.appendChild(el("div", { class: "benefit__title", text: b.title }));
      if (b.desc) body.appendChild(el("p", { class: "benefit__desc", text: b.desc }));
      if (b.link) {
        body.appendChild(el("a", {
          class: "benefit__link", href: b.link, target: "_blank", rel: "noopener noreferrer",
          text: b.linkLabel || b.link
        }));
      }

      var del = el("button", {
        type: "button", class: "item__del", text: "✕", "aria-label": "삭제: " + b.title,
        onclick: function () {
          saveBenefits(getBenefits().filter(function (x) { return x.id !== b.id; }));
          renderBenefits();
          renderStats();
        }
      });

      li.appendChild(check);
      li.appendChild(body);
      li.appendChild(del);
      box.appendChild(li);
    });
  }

  function initBenefits() {
    $("benefitForm").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var t = $("benefitInput").value.trim();
      if (!t) return;
      var all = getBenefits();
      all.push({ id: uid(), tag: "직접 추가", title: t, desc: "", done: false });
      saveBenefits(all);
      $("benefitInput").value = "";
      renderBenefits();
      renderStats();
      toast("항목을 추가했습니다");
    });
  }

  /* ── 비서에게 한마디 ──────────────────────────────── */
  function getMemos() { return read("memos", {}); }
  function saveMemos(m) { write("memos", m); }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); resolve(); }
      catch (e) { reject(e); }
      finally { document.body.removeChild(ta); }
    });
  }

  function renderMemos() {
    var box = $("memoList");
    box.innerHTML = "";
    var memos = getMemos();

    MEMBERS.forEach(function (m) {
      var saved = memos[m.id] || { text: "", at: "" };
      var card = el("div", { class: "memo", style: "--m-color:" + m.color });

      card.appendChild(el("div", { class: "memo__head" }, [
        el("div", { class: "memo__avatar", text: m.name.charAt(0), "aria-hidden": "true" }),
        el("div", null, [
          el("div", { class: "memo__name", text: m.name }),
          el("div", { class: "memo__who", text: m.role + " · 피클 비서에게" })
        ])
      ]));

      var ta = el("textarea", {
        id: "memo-" + m.id,
        maxlength: "500",
        placeholder: m.role + " 비서에게 부탁할 일을 적어 주세요\n예) 이번 주 병원 예약 잡아 줘"
      });
      ta.value = saved.text || "";

      var savedLabel = el("span", { class: "memo__saved", text: saved.at ? saved.at + " 저장" : "자동 저장" });

      var timer = null;
      ta.addEventListener("input", function () {
        savedLabel.textContent = "저장 중…";
        clearTimeout(timer);
        timer = setTimeout(function () {
          var all = getMemos();
          all[m.id] = { text: ta.value, at: stamp() };
          saveMemos(all);
          savedLabel.textContent = stamp() + " 저장";
          renderStats();
        }, 400);
      });

      var copyBtn = el("button", {
        type: "button", class: "btn btn--soft btn--sm", text: "복사",
        onclick: function () {
          var body = ta.value.trim();
          if (!body) { toast("먼저 내용을 적어 주세요"); ta.focus(); return; }
          var payload = "미카엘가족 비서실 · " + m.name + "(" + m.role + ") → 피클 비서 요청\n" +
            "· " + stamp() + "\n\n" + body;
          copyText(payload).then(function () {
            toast(m.name + " 비서용 요청을 복사했습니다");
          }).catch(function () {
            ta.select();
            toast("복사가 막혔습니다. 직접 선택해 복사해 주세요");
          });
        }
      });

      card.appendChild(ta);
      card.appendChild(el("div", { class: "memo__foot" }, [savedLabel, copyBtn]));
      box.appendChild(card);
    });
  }

  /* ── 통계·인사 ────────────────────────────────────── */
  function renderStats() {
    var s = getSchedule();
    var b = getBenefits();
    var memos = getMemos();
    var openSched = s.filter(function (x) { return !x.done; }).length;
    var openBenefit = b.filter(function (x) { return !x.done; }).length;
    var filled = MEMBERS.filter(function (m) {
      return memos[m.id] && memos[m.id].text && memos[m.id].text.trim();
    }).length;

    $("statSchedule").textContent = openSched;
    $("statBenefit").textContent = openBenefit;
    $("statMemo").textContent = filled;
  }

  function renderGreeting() {
    var now = new Date();
    var h = now.getHours();
    var g = h < 5 ? "늦은 밤이네요" : h < 11 ? "좋은 아침이에요" : h < 17 ? "좋은 오후예요" : h < 22 ? "좋은 저녁이에요" : "늦은 밤이네요";
    $("greeting").textContent = g + " · " + WEEK[now.getDay()] + "요일";

    var d = shortDate(todayISO());
    $("todayLabel").textContent = d.md.replace("/", "월 ") + "일 (" + d.wd + ")";
  }

  /* ── 시작 ─────────────────────────────────────────── */
  function renderAll() {
    renderGreeting();
    renderMembers();
    renderNotices();
    renderSchedule();
    renderBenefits();
    renderMemos();
    renderStats();
  }

  function boot() {
    initLock();
    initSchedule();
    initBenefits();
    renderNotices();
    renderStats();

    $("lockBtn").addEventListener("click", function () { lockNow(); });

    if (isUnlocked()) openApp();
    else {
      $("app").hidden = true;
      $("lockScreen").hidden = false;
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
