"use strict";

const $ = id => document.getElementById(id);
const weeks = [...courseFilmEarly, ...courseFilmLate];
// Seeking to a later week restores the last worksheet reached on that path.
let lastWorksheet;
const worksheets = weeks.map(chapter => chapter.steps.map(beat => {
  if (beat.planRows) lastWorksheet = {week: chapter.week, rows: beat.planRows};
  return lastWorksheet;
}));
const {frames, lessons, acts} = CourseTimeline;
const subjects = ["Python 工程基础","数学基础","机器学习","自动微分","神经网络","Attention","Transformer","Tokenizer","Mini GPT","现代 LLM 架构","数据与预训练","微调","对齐","推理优化","推理框架","模型服务","结构化输出","RAG","检索评估","Agent Loop","Agent Runtime","MCP","Coding Agent","Sandbox 与 Linux","Harness","Orchestration","Evaluation","模型评估与红队","Production AI","综合项目"];
const weeklyOutcomes = [
  "把几轮对话记成一份家庭需求", "把开放规则排到景点简介前面",
  "用历史样本校准资料评分", "从预测误差算出一次权重更新", "判断两份材料是否恰缺一份",
  "在 GPU 上算出“午休”如何关联“孩子”", "把上下文并回“午休”的原有表示", "把家人的原话编码，再还原核对",
  "从旧片段预测下一个词", "看清模型内部一行数怎样传给下一层", "清理重复的开放时间样本",
  "练习让回答带上出处", "比较有依据和凭印象的行程答复", "压缩推理权重并核对误差", "复用已读对话的缓存",
  "从两轮模型请求和一次工具查询拿到闭馆回执", "把故宫和日期写成可校验的工具参数", "对照开放原文、家庭要求和草案",
  "定位检索漏掉的七日原表", "接住家人的插话，按新条件提出路线调整", "查验读取家庭行程的权限和额度",
  "把读到的日程配回同一次工具请求", "用失败测试定位错引的行号", "让 Linux 读出闭馆原文和行号",
  "修正引用，再用原输入复核", "汇合各项核查，缺哪份就补哪份", "逐项比对回归结果，找出退步的用例",
  "分别检查依据、例外和访问范围", "在 CPU 上验算能否赶上午休", "交付七日安排、步行估算和备选"
];
const systemNames = {gpu:"GPU",http:"HTTP",linux:"Linux",cpu:"CPU"};
const media = matchMedia("(prefers-reduced-motion: reduce)");
const last = frames.length - 1;
const itinerary = [
  {date:"10.17 周日", place:"抵京", walk:[5,10,5], note:"到东四附近入住，先吃饭、安顿。只在住处附近认路，抵京班次按午休倒排。"},
  {date:"10.18 周一", place:"北海", walk:[10,30,10], note:"上午沿北岸公共步道逛一小段，绕开周一闭门的院落。走 15 分钟坐一会儿，再走 15 分钟，按体力折返。"},
  {date:"10.19 周二", place:"故宫", walk:[10,35,10], note:"预约到上午场次，再核对午门入口、开放出口及接驳点。馆内 35 分钟含走到出口，按 20 和 15 分钟分段，省去御花园绕行。入馆前若发现短线全程或队列超限，改在东四休整。"},
  {date:"10.20 周三", place:"天坛", walk:[10,30,10], note:"从北门方向去看祈年殿，途中坐休，把园内步行分作两个 15 分钟。午饭和回程留在同一上午。"},
  {date:"10.21 周四", place:"休整", walk:[5,10,5], note:"睡到自然醒，家人有精神就到东四附近散一小段。雨天或前一天累了，全天留在住处。"},
  {date:"10.22 周五", place:"颐和园", walk:[10,35,10], note:"从东宫门一侧走平路，到湖边坐一会儿，原路返程。取消爬万寿山，园内 20 分钟与 15 分钟两段之间坐休。"},
  {date:"10.23 周六", place:"返程", walk:[5,10,5], note:"早餐后收拾行李，按班次预留午休与进站时间，接驳和站内步行都计入当天总量。"}
];
const walkingTotal = day => day.walk.reduce((sum, minutes) => sum + minutes, 0);

let position = 0;
let playing = !media.matches;
let rate = Number($("speed").value) || 1;
let remaining = 0;
let clockStart = 0;
let timer = null;
let decision = null;
let missingEvidence = false;

function captionFor(frame) {
  if (frame.type === "story") return frame.act.narration;
  if (frame.lessonStep) return frame.lessonStep.explanation;
  const chapter = weeks[frame.week - 1];
  return [chapter.copy, chapter.action, chapter.handoff][frame.step];
}

function duration(frame) {
  const caption = captionFor(frame);
  const value = frame.type === "story" ? frame.act.question + frame.act.sheet.flat().join("") :
    frame.type === "week" ? weeks[frame.week - 1].steps[frame.step].value : "";
  const detail = caption.includes(value) ? "" : value;
  const bridge = frame.bridgeIn || frames[position - 1]?.bridgeOut || "";
  let conversation = [];
  if (frame.type === "week" && frame.week === 1) {
    conversation = frame.step ? CourseTimeline.conversation.slice(frame.step * 2 - 1, frame.step * 2 + 1) : CourseTimeline.conversation.slice(0, 1);
  } else if (frame.type === "week" && frame.week === 20) {
    conversation = frame.step === 0 ? CourseTimeline.interruption.slice(0, 1) : frame.step === 1 ? CourseTimeline.interruption.slice(1) : [];
  }
  const speechLength = conversation.reduce((sum, turn) => sum + turn.content.length, 0);
  return Math.max(5, 2 + (caption.length + Math.max(detail.length, speechLength) + bridge.length) / 7) * 1000;
}

function firstInWeek(n) {
  return frames.findIndex(frame => frame.week === n && frame.type !== "story");
}

function frameHash(frame) {
  if (frame.type === "story") return "#story-" + frame.act.id;
  if (frame.system) return "#zoom-" + frame.system + "-" + (frame.index + 1);
  return "#week-" + frame.week + "-step-" + (frame.step + 1);
}

function showChat(container, messages, animateFrom = messages.length) {
  const turns = messages.map((message, index) => {
    const turn = document.createElement("p");
    const family = message.role === "user";
    turn.className = "chat-turn " + (family ? "traveler-turn" : "assistant-turn");
    turn.textContent = (family ? "家人　" : "助手　") + message.content;
    if (index >= animateFrom && playing && !media.matches && turn.animate) {
      const arrival = turn.animate([{opacity:0, transform:"translateY(7px)"}, {opacity:1, transform:"none"}],
        {duration:320, delay:(index - animateFrom) * 1500, fill:"backwards"});
      arrival.playbackRate = rate;
    }
    return turn;
  });
  container.replaceChildren(...turns);
}

function showItinerary(frame) {
  const hasDates = frame.week > 1 || frame.step === 2;
  $("family-calendar").hidden = !hasDates;
  if (!hasDates) return;
  const draft = frame.week >= 2;
  const swap = frame.week >= 17 || (frame.week === 16 && frame.type === "week" && frame.step === 2);
  const conflict = frame.week === 16 && (frame.type === "week" || frame.lessonStep?.id === "pixels");
  const revised = frame.week > 20 || (frame.week === 20 && frame.step === 2);
  const uncertain = position === last && missingEvidence;
  $("calendar-caption").textContent = uncertain ? "缺开放依据 · 周一和周二待核对" :
    revised ? (frame.week < 22 || (frame.week === 22 && frame.step < 2)
      ? "路线调整草案 · 含往返步行的暂估，等七日原表回执"
      : "体力要求纳入核对 · 含往返接驳的全天步行估算") :
    frame.week === 20 ? "家人中途补充要求 · 保留日程，重新核算走路和等待" :
    swap ? "换日草案 · 北海与故宫对调，午休照旧" :
    conflict ? "发现冲突 · 周一的故宫需要换日" :
    draft ? "第一份草案 · 周一的开放情况待查" : "家人已确认这七天 · 每天 13:00–15:00 回住处午休";
  const days = itinerary.map((day, i) => {
    const cell = document.createElement("li");
    const date = document.createElement("small");
    date.textContent = day.date;
    const activity = document.createElement("strong");
    const swappedDay = i === 1 || i === 2;
    const provisional = swappedDay && !swap ? itinerary[3 - i].place : day.place;
    activity.textContent = !draft ? "待安排" : uncertain && swappedDay ? "待核对" : provisional;
    cell.append(date, activity);
    const metric = document.createElement("span");
    if (revised) {
      metric.textContent = uncertain && swappedDay ? "待复核" : walkingTotal(day) + " 分钟";
      cell.append(metric);
    } else if (conflict && !swap && i === 1) {
      metric.textContent = "闭馆"; cell.append(metric);
    }
    if (draft && swappedDay) cell.dataset.changed = "true";
    return cell;
  });
  $("calendar-days").replaceChildren(...days);
}

for (const day of itinerary) {
  const row = document.createElement("li");
  const title = document.createElement("strong");
  title.textContent = day.date + " · " + day.place;
  const note = document.createElement("span");
  note.textContent = day.note;
  const total = document.createElement("small");
  total.textContent = "全程步行约 " + walkingTotal(day) + " 分钟（" + day.walk.join(" + ") + "）";
  row.append(title, note, total);
  $("final-itinerary").append(row);
}

function readRoute(hash) {
  if (hash === "#story-brief") return 0;
  if (hash.startsWith("#story-")) return frames.findIndex(frame => frame.type === "story" && frameHash(frame) === hash);
  const chapter = /^#week-(\d+)(?:-step-([123]))?$/.exec(hash);
  if (chapter) {
    const n = Number(chapter[1]);
    if (!chapter[2]) return firstInWeek(n);
    return frames.findIndex(frame => frame.type === "week" && frame.week === n && frame.step === Number(chapter[2]) - 1);
  }
  const named = /^#zoom-http-([a-z][a-z0-9-]*)$/.exec(hash);
  if (named) return frames.findIndex(frame => frame.system === "http" && frame.lessonStep.id === named[1]);
  const zoom = /^#zoom-(http|linux|cpu|gpu)(?:-(\d+))?$/.exec(hash);
  if (zoom) return frames.findIndex(frame => frame.system === zoom[1] && frame.index === Number(zoom[2] || 1) - 1);
  return hash === "#film" ? 0 : -1;
}

const httpTurns = Array.from($("http-route").querySelectorAll("a"), link => ({
  link,
  position: readRoute(link.hash)
}));

const actLinks = acts.map(act => {
  const link = document.createElement("a");
  link.href = "#story-" + act.id;
  const range = document.createElement("small");
  range.textContent = "第 " + act.first + "–" + act.last + " 周";
  const name = document.createElement("span");
  name.textContent = act.label;
  link.append(range, name);
  $("story-route").append(link);
  return link;
});

function showStory(frame, act) {
  for (const [i, link] of actLinks.entries()) {
    if (acts[i] === act) link.setAttribute("aria-current", "step");
    else link.removeAttribute("aria-current");
  }
  let context = act.context;
  if (act.id === "model" && frame.type !== "story") {
    if (frame.week <= 5 || (frame.week >= 11 && frame.week <= 13)) context = "接单以前 · 用旧样本回看模型如何训练。家人还在等第一份行程。";
    else context = "模型内部 · “午休”怎样联系上前文的“3 岁孩子”？镜头跟着这段对话进入模型。";
  }
  if (frame.week === 16 && (frame.type === "week" || frame.lessonStep?.visual?.meters?.[0] === 1)) {
    context = "已收到故宫开放规则。接着看这条回执怎样成为家人看得懂的换日建议。";
  } else if (frame.week === 17) {
    context = "周一故宫遇上闭馆。把周一北海、周二故宫写进行程草案。";
  } else if (frame.week === 20) {
    context = "换日草案已经在桌上。这时家人发来一条新消息，助手先听完，再调整路线。";
  } else if (frame.week === 21 || frame.week === 22) {
    context = "继续核对家人刚补充的体力要求，同时保留已经查到的闭馆规则和原定午休。";
  }
  $("story-context").textContent = context;
  const cut = frame.type === "story";
  $("story-stage").hidden = !cut;
  if (!cut) return;
  $("story-question").textContent = act.question;
  $("story-sheet-title").textContent = act.sheetTitle;
  const sheet = $("story-sheet");
  sheet.replaceChildren();
  for (const [label, value] of act.sheet) {
    const term = document.createElement("dt");
    const detail = document.createElement("dd");
    term.textContent = label;
    detail.textContent = value;
    sheet.append(term, detail);
  }
}

function showHttpRoute(frame) {
  $("http-route").hidden = frame.week !== 16 || frame.type === "story";
  if ($("http-route").hidden) return;
  const reached = httpTurns.filter(turn => turn.position >= 0 && turn.position <= position);
  const active = reached[reached.length - 1];
  for (const turn of httpTurns) {
    if (turn === active) turn.link.setAttribute("aria-current", "step");
    else turn.link.removeAttribute("aria-current");
  }
}

function refreshControls() {
  const ended = position === last;
  $("play").textContent = playing ? "Ⅱ 暂停连播" : ended ? "↻ 再看一遍" : "▶ 播放";
  $("play").setAttribute("aria-pressed", String(playing));
  $("previous").disabled = position === 0;
  $("next").disabled = ended;
}

function updateReceipt() {
  const end = position === last;
  $("plan-sources").hidden = !end;
  $("choices").hidden = !end || decision !== null;
  if (!end) return;
  $("approve").disabled = missingEvidence;
  $("toggle-source").disabled = decision !== null;
  $("toggle-source").textContent = missingEvidence ? "补回开放规则" : "试着移走开放规则";
  $("toggle-source").setAttribute("aria-pressed", String(missingEvidence));
  $("hours-source").hidden = missingEvidence;
  $("missing-source").hidden = !missingEvidence;
  $("verified-answer").hidden = missingEvidence;
  $("family-receipts").hidden = missingEvidence;
  $("pending-answer").hidden = !missingEvidence;
  const messages = {
    allow: "家人已确认，本页模拟保存 1 次。下方可以逐日核对路线和步行估算。",
    deny: "家人选择只看行程，保存 0 次。下方仍可查看七天安排。",
    preview: weeks.at(-1).handoff + " 当前保存 0 次。",
    missing: "只取得 2/3 份材料。缺少故宫开放规则，周一和周二暂列待核对，保存 0 次。",
    missingDenied: "家人选择只看待核对的行程，保存 0 次。"
  };
  const state = missingEvidence ? (decision === "deny" ? "missingDenied" : "missing") : decision || "preview";
  $("story-context").textContent = missingEvidence ? "周一和周二的安排还缺故宫开放规则作依据。" :
    decision === "allow" ? "家人已保存这份七日行程。" : decision === "deny" ? "家人选择只看行程。" :
    "把七天交回家人，逐日核对开放日、午休和全程步行量。";
  $("caption").textContent = messages[state];
}

function render(previous) {
  const frame = frames[position];
  const chapter = weeks[frame.week - 1];
  const zoom = frame.type === "system";
  const cut = frame.type === "story";
  const act = acts.find(item => frame.week <= item.last);
  const opening = frame.type === "week" && frame.week === 1;
  const reduced = media.matches || !playing;
  const film = $("film");
  Object.assign(film.dataset, {frame: String(position), week: String(frame.week), step: String(frame.step), system: frame.system || "", act: act.id, kind: frame.type});
  $("short-stage").hidden = !opening;
  if (opening) {
    const turns = CourseTimeline.conversation;
    $("family-request").textContent = turns[0].content;
    const advancing = previous?.week === 1 && frame.step === previous.step + 1;
    const end = frame.step * 2;
    showChat($("opening-chat"), turns.slice(1, 1 + end), advancing ? end - 2 : end);
    $("party-size").textContent = frame.step ? "一家五口" : "同行者待确认";
    $("trip-base").textContent = frame.step === 2 ? "东四附近" : "待询问";
    $("trip-date").textContent = frame.step === 2 ? "2027 年 10 月 17–23 日" : "待询问";
    $("paper-stamp").textContent = frame.step === 2 ? "上午一个主活动 · 13:00–15:00 午休" : "等家人说说平时的作息。";
  }
  const interrupt = frame.week === 20 && frame.type === "week";
  $("family-update").hidden = !interrupt;
  if (interrupt) {
    const turns = CourseTimeline.interruption.slice(0, frame.step === 0 ? 1 : 3);
    const sequential = frame.step === 0 && previous?.week === 19 || frame.step === 1 && previous?.week === 20 && previous.step === 0;
    showChat($("update-chat"), turns, sequential ? frame.step : turns.length);
    $("walk-revision").hidden = frame.step !== 2;
  }
  showItinerary(frame);
  $("greeting").hidden = position !== 0;
  if (position !== 0) $("greeting").open = false;
  $("weekly-stage").hidden = zoom || opening || cut;
  $("zoom-stage").hidden = !zoom;
  $("week-picker").value = String(frame.week);
  showStory(frame, act);
  showHttpRoute(frame);
  $("cut-counter").textContent = "全片 " + (position + 1) + " / " + frames.length + " 幕";
  $("seek").value = String(position + 1);
  const medium = cut ? act.label : zoom ? systemNames[frame.system] + " 内部" : chapter.stage;
  $("seek").setAttribute("aria-valuetext", "第 " + (position + 1) + " 幕，第 " + frame.week + " 周，" + medium);
  const bridgeOut = !zoom && frames[position - 1]?.bridgeOut;
  const bridge = frame.bridgeIn || bridgeOut;
  $("bridge-note").hidden = !bridge;
  if (bridge) $("bridge-note").textContent = (zoom ? "镜头放大　" : "回到家人的行程　") + bridge;

  if (cut) {
    $("scene-index").textContent = "故事转场 · 第 " + act.first + "–" + act.last + " 周";
    $("headline").textContent = act.label;
  } else if (zoom) {
    drawCourseZoom($("zoom-stage"), frame.system, frame.index, reduced);
    $("scene-index").textContent = "第 " + frame.week + " 周 · " + medium + " · " + (frame.index + 1) + " / " + lessons[frame.system].steps.length;
    $("headline").textContent = frame.lessonStep.title;
  } else {
    if (!opening) drawCourseFrame($("weekly-stage"), chapter, frame.step, reduced,
      worksheets[frame.week - 1][frame.step], position === last && missingEvidence);
    if (previous?.system && !opening) animateCourseZoomReturn($("weekly-stage"), reduced);
    $("scene-index").textContent = "第 " + frame.week + " 周 · " + medium + " · " + (frame.step + 1) + " / 3";
    $("headline").textContent = chapter.title;
  }
  $("caption").textContent = captionFor(frame);
  $("week-name").textContent = "第 " + frame.week + " 周 · " + subjects[frame.week - 1];
  $("week-outcome").textContent = weeklyOutcomes[frame.week - 1];
  $("observe").textContent = chapter.inspect;
  for (const part of ["theory","practice","demo"]) $("lesson-" + part).href = "workbench.html#week-" + frame.week + "-" + part;
  for (const button of $("week-groups").querySelectorAll("button")) {
    if (Number(button.dataset.week) === frame.week) button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
  }
  updateReceipt();
  refreshControls();
}

// Track the remaining reading time at 1× so pausing or changing speed preserves the current place.
function stopClock() {
  if (timer === null) return;
  clearTimeout(timer);
  timer = null;
  remaining = Math.max(0, remaining - (performance.now() - clockStart) * rate);
}

function schedule() {
  if (!playing || document.hidden || position === last || timer !== null) return;
  clockStart = performance.now();
  timer = setTimeout(() => {
    timer = null;
    moveTo(position + 1);
  }, remaining / rate);
}

function moveTo(target, sync = true) {
  if (target < 0 || target > last) return;
  stopClock();
  const previous = frames[position];
  if (target === 0 && position !== 0) {
    decision = null;
    missingEvidence = false;
  }
  position = target;
  if (position === last) playing = false;
  remaining = duration(frames[position]);
  render(previous);
  if (sync && location.hash !== frameHash(frames[position])) history.replaceState(null, "", frameHash(frames[position]));
  schedule();
}

function playAnimations(run) {
  for (const animation of $("film").getAnimations({subtree:true})) {
    if (!run && animation.playState === "running") animation.pause();
    if (run && animation.playState === "paused") animation.play();
  }
}

function pause() {
  stopClock();
  playing = false;
  playAnimations(false);
  refreshControls();
}

function replay() {
  decision = null;
  missingEvidence = false;
  playing = true;
  moveTo(0);
  playAnimations(true);
}

function selectWeek(n, scroll) {
  const target = firstInWeek(n);
  if (target < 0) return;
  if (position === last) {
    decision = null;
    missingEvidence = false;
  }
  moveTo(target);
  if (scroll) $("film").scrollIntoView({block:"start"});
}

function decide(choice) {
  if (position !== last || decision !== null || (choice === "allow" && missingEvidence)) return;
  decision = choice;
  updateReceipt();
}

for (const {first, last: lastWeek, label: name} of acts) {
  const group = document.createElement("section");
  group.className = "week-group";
  const heading = document.createElement("h3");
  heading.textContent = name;
  group.append(heading);
  for (let n = first; n <= lastWeek; n++) {
    const button = document.createElement("button");
    const number = document.createElement("span");
    number.textContent = String(n).padStart(2, "0");
    button.dataset.week = String(n);
    const outcome = document.createElement("small");
    outcome.textContent = weeklyOutcomes[n - 1];
    button.append(number, subjects[n - 1], outcome);
    button.onclick = () => selectWeek(n, true);
    group.append(button);
    const option = document.createElement("option");
    option.value = String(n);
    option.textContent = "第 " + n + " 周 · " + subjects[n - 1];
    $("week-picker").append(option);
  }
  $("week-groups").append(group);
}
$("greeting").ontoggle = () => {
  if (position === 0 && $("greeting").open) pause();
};
$("seek").max = String(frames.length);
$("seek").oninput = () => moveTo(Number($("seek").value) - 1);
$("week-picker").onchange = () => selectWeek(Number($("week-picker").value), false);
$("speed").onchange = () => {
  stopClock();
  rate = Number($("speed").value);
  for (const animation of $("film").getAnimations({subtree:true})) animation.updatePlaybackRate(rate);
  schedule();
};
$("play").onclick = () => {
  if (playing) return pause();
  if (position === last) return replay();
  playing = true;
  playAnimations(true);
  refreshControls();
  schedule();
};
$("previous").onclick = () => { pause(); moveTo(position - 1); };
$("next").onclick = () => { pause(); moveTo(position + 1); };
$("replay").onclick = replay;
$("approve").onclick = () => decide("allow");
$("deny").onclick = () => decide("deny");
$("toggle-source").onclick = () => {
  if (position !== last || decision !== null) return;
  missingEvidence = !missingEvidence;
  render();
};
for (const link of [...$("systems").querySelectorAll("a"), ...$("family-receipts").querySelectorAll("a")]) {
  link.onclick = event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    moveTo(readRoute(link.hash));
    $("film").scrollIntoView({block:"start"});
  };
}

function legacyPage() {
  if (!/^#week-\d+-(theory|practice|demo|record)$/.test(location.hash)) return false;
  location.replace("workbench.html" + location.search + location.hash);
  return true;
}
window.addEventListener("hashchange", () => {
  if (legacyPage()) return;
  if (location.hash === "#syllabus") return pause();
  const storyLink = location.hash.startsWith("#story-");
  if (location.hash === "#story-brief" && position === last) playing = !media.matches;
  const target = readRoute(location.hash);
  if (target >= 0) {
    moveTo(target);
    if (storyLink) $("film").scrollIntoView({block:"start"});
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { stopClock(); playAnimations(false); }
  else if (playing) { playAnimations(true); schedule(); }
});
window.addEventListener("pagehide", stopClock);
window.addEventListener("pageshow", schedule);
media.addEventListener("change", () => {
  if (media.matches) pause();
  render();
});

if (!legacyPage()) {
  if (location.hash === "#syllabus") playing = false;
  const initial = readRoute(location.hash);
  moveTo(Math.max(0, initial), false);
}
