"use strict";

const byId = id => document.getElementById(id);
const source = window.LBB_LECTURES[24].theory.source;
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const lanes = [...document.querySelectorAll(".lanes li")];
const chapterButtons = new Map();
const defaultWeek = {input: 1, network: 16, model: 8, find: 24, test: 23, repair: 20, approve: 21, deliver: 30};
let frames, position, material, approval, timer, transit;
let continueAfterChoice = false;
let selectedWeek = 1;
let film = "task", savedTaskPosition = 0, savedTaskWeek = 1;
const systems = {http: httpJourneyLesson, linux: linuxJourneyLesson, cpu: cpuCourseLesson, gpu: gpuCourseLesson};
const systemNames = {http: "HTTP 请求与响应", linux: "Linux 命令执行", cpu: "CPU 内部", gpu: "GPU 内部"};
const filmIntros = {
  task: "沿着第 24 周的一次讲义查找，观察取证、测试、修复和写回。这是课程任务中的执行器实验。",
  http: "把查询发给服务，再把本地工具结果发回去。这里放慢一条新建的 HTTPS / HTTP/2 连接，逐段辨认请求、响应和两次模型调用。",
  linux: "打开第 24 周的只读查找实录，对照 Linux 如何准备进程、读取文件、收尾管道。实录采自 macOS，内核内部过程按 Linux 机制示意。",
  cpu: "周二 12:10 出故宫，回东四需要 40 分钟。沿着 730 + 40 走进一颗教学用乱序 x86-64 CPU，看指令、缓存和时钟怎样共同算出 12:50。",
  gpu: "家人先提到 3 岁孩子，后来确认午休。跟着这两个位置的注意力算例，看 NVIDIA GPU 怎样调度线程束、搬运数据、执行乘加并合成向量。"
};

function technicalFrame(kind, step, chapter) {
  return {id: kind + "-" + step.id, kind, detail: step, chapter, title: step.title, copy: step.explanation,
    label: step.object, payload: step.before + "\n↓\n" + step.after};
}

// Expand the two system boundaries in place. Only a complete tool call may reach Linux.
function addSystemSteps(story) {
  const extras = {
    wire: ["http", ["dns", "tcp", "tls", "headers", "frames", "ingress", "dispatch"]],
    open: ["linux", ["path", "cache", "scan", "emit", "drain", "reap"]]
  };
  const condition = byId("condition").value;
  extras[condition === "material" ? "resume" : "dispatch"] = ["linux", ["argv", "pipes", "spawn", "stdio"]];
  if (!["schema", "stream", "material"].includes(condition)) {
    extras.inference = ["http", ["sse", "complete"]];
    extras.source = ["http", ["turn-2"]];
  }
  return story.flatMap(frame => {
    const extra = extras[frame.id];
    if (!extra) return [frame];
    const [kind, ids] = extra;
    return [frame, ...ids.map(id => technicalFrame(kind, systems[kind].steps.find(step => step.id === id), frame.chapter))];
  });
}

function loadFrames() {
  if (film === "task") {
    frames = addSystemSteps(makeJourney(source, byId("input-mode").value, byId("condition").value, material, approval));
  } else {
    frames = systems[film].steps.map(step => technicalFrame(film, step, ({http:"network", linux:"find", cpu:"test", gpu:"model"})[film]));
  }
}

function changeFilm(kind, stepId, syncAddress = true) {
  if (film === "task" && kind !== "task") { savedTaskPosition = position; savedTaskWeek = selectedWeek; }
  film = kind;
  loadFrames();
  if (kind !== "task") {
    byId("detail-step").replaceChildren(...frames.map((frame, i) => new Option((i + 1) + " · " + frame.title, i)));
  }
  const target = kind === "task" ? savedTaskPosition : Math.max(0, frames.findIndex(f => f.detail.id === stepId));
  jump(target, kind === "task");
  if (kind === "task") showWeek(savedTaskWeek);
  if (syncAddress) {
    const hash = kind === "task" ? "#week-" + selectedWeek : "#" + kind + (stepId ? "-" + stepId : "");
    history.replaceState(null, "", hash);
  }
}

function pause() {
  clearTimeout(timer);
  timer = null;
  byId("play").setAttribute("aria-pressed", "false");
  byId("play").textContent = position === frames.length - 1 && !frames[position].gate ? "再播一遍" : "播放动画";
}

function showWeek(number) {
  selectedWeek = number;
  const [, , , lens, question] = journeyWeeks[number - 1];
  byId("weeks").value = String(number);
  byId("week-lens").textContent = lens;
  byId("week-hook").textContent = question;
  byId("weekly-film").href = "index.html#week-" + number;
  for (const section of ["theory", "demo", "practice"]) {
    byId(section).href = "workbench.html#week-" + number + "-" + section;
  }
}

function drawTransfer(frame) {
  const start = (frame.from + .5) * 100 / lanes.length;
  const end = (frame.to + .5) * 100 / lanes.length;
  const wire = byId("wire");
  wire.querySelector(".trail").style.left = Math.min(start, end) + "%";
  wire.querySelector(".trail").style.width = Math.abs(start - end) + "%";
  const packet = wire.querySelector(".packet");
  transit?.cancel();
  packet.style.left = end + "%";
  if (!motion.matches) {
    transit = packet.animate([{left: start + "%"}, {left: end + "%"}], {duration: 1150, easing: "ease-in-out"});
  }
  for (const [i, lane] of lanes.entries()) {
    lane.classList.toggle("sending", i === frame.from);
    lane.classList.toggle("receiving", i === frame.to);
  }
  byId("direction").textContent = frame.from === frame.to ? lanes[frame.from].textContent + "内部" :
    lanes[frame.from].textContent + " → " + lanes[frame.to].textContent;
}

function showFrame(keepWeek = false) {
  const frame = frames[position];
  const ledger = {evidence: "等待读取", tests: "尚未运行", write: "原版"};
  for (const past of frames.slice(0, position + 1)) {
    for (const field of Object.keys(ledger)) {
      if (past[field]) ledger[field] = past[field];
    }
  }
  byId("evidence-state").textContent = ledger.evidence;
  byId("test-state").textContent = ledger.tests;
  byId("write-state").textContent = ledger.write;
  byId("payload-label").textContent = frame.label;
  byId("payload").textContent = frame.payload;
  const inStory = film === "task";
  byId("system-heading").textContent = inStory ? "一次查找怎样穿过系统" : systems[film].title;
  byId("system-intro").textContent = filmIntros[film];
  byId("scene-count").textContent = inStory ? "第 " + (position + 1) + " 步 · " + journeyChapters[frame.chapter] :
    systemNames[film] + " · " + (position + 1) + " / " + frames.length;
  byId("scene-title").textContent = frame.title;
  byId("scene-copy").textContent = frame.copy;
  byId("prev").disabled = position === 0;
  byId("next").disabled = Boolean(frame.gate) || position === frames.length - 1;
  byId("play").disabled = Boolean(frame.gate);
  byId("decision").hidden = !frame.gate;
  byId("ledger").hidden = !inStory;
  byId("chapters").hidden = !inStory;
  byId("detail-nav").hidden = inStory;
  byId("route-map").hidden = Boolean(frame.detail);
  byId("detail-reading").hidden = !frame.detail;
  byId("detail-inspect").textContent = frame.detail?.inspect || "";
  byId("detail-step").value = position;
  byId("test-state").dataset.state = ledger.tests === "2/3" ? "bad" : ledger.tests === "3/3" ? "ready" : "";
  for (const b of document.querySelectorAll("[data-film]")) b.setAttribute("aria-pressed", String(b.dataset.film === film));
  const systemKind = frame.kind || ({network: "http", model: "http", find: "linux", test: "linux"})[frame.chapter];
  byId("enter-detail").hidden = !inStory || !systemKind;
  if (systemKind) {
    byId("enter-detail").textContent = "展开 " + (systemKind === "http" ? "HTTP" : "Linux") + " 全过程 ›";
    byId("enter-detail").onclick = () => changeFilm(systemKind, frame.detail?.id);
  }
  if (frame.gate) {
    const permission = frame.gate === "approval";
    byId("decision-label").textContent = permission ? "模拟审批" : "补充资料";
    byId("accept").textContent = permission ? "同意本次写回" : "提供原文关键词";
    byId("decline").textContent = permission ? "拒绝写回" : "先停在这里";
  }
  for (const [id, button] of chapterButtons) {
    button.disabled = !frames.some(f => f.chapter === id);
    if (id === frame.chapter) button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
  }
  const zoom = film === "cpu" || film === "gpu" ? {title: frame.detail.object,
    steps: [frame.detail.before, frame.detail.after], links: []} : journeyZoom[frame.chapter];
  byId("zoom-title").textContent = zoom.title;
  byId("zoom-steps").replaceChildren(...zoom.steps.map(text => {
    const li = document.createElement("li");
    li.textContent = text;
    return li;
  }));
  const references = inStory ? zoom.links : systems[film].sources;
  const links = [...references];
  if (film === "http") links.unshift(["运行本机 HTTP/2 实验", "#http-proof"]);
  if (film === "cpu") links.unshift(["动手推进时钟沿", "#clock-lab"]);
  byId("references").replaceChildren(...links.map(([label, href]) => {
    const link = document.createElement("a");
    link.textContent = label;
    link.href = href;
    return link;
  }));
  if (!inStory) showWeek(({http:16, linux:24, cpu:29, gpu:6})[film]);
  else if (!keepWeek && journeyWeeks[selectedWeek - 1][1] !== frame.chapter) showWeek(defaultWeek[frame.chapter]);
  showCloseup(frame);
  if (frame.detail) {
    transit?.cancel();
    byId("direction").textContent = frame.detail.actor + " → " + frame.detail.next;
    drawTechnicalScene(byId("scene-art"), frame.kind, frame.detail, motion.matches);
  } else {
    drawTransfer(frame);
    drawJourneyScene(byId("scene-art"), frame, {source, condition: byId("condition").value,
      input: byId("input-mode").value, reduced: motion.matches});
  }
  if (!timer) pause();
}

function jump(index, keepWeek = false) {
  pause();
  continueAfterChoice = false;
  position = index;
  if (frames[position].gate) {
    if (frames[position].gate === "material") material = null;
    approval = null;
    loadFrames();
  }
  showFrame(keepWeek);
}

function reset() {
  approval = null;
  material = null;
  byteBatch = 0;
  querySign = 1;
  paintLayer = 0;
  drawBytes();
  drawWeights();
  drawPixels();
  loadFrames();
  position = 0;
  jump(0);
}

function schedule() {
  byId("play").textContent = "暂停";
  byId("play").setAttribute("aria-pressed", "true");
  timer = setTimeout(() => {
    position += 1;
    const frame = frames[position];
    if (frame.gate || position === frames.length - 1) {
      continueAfterChoice = Boolean(frame.gate);
      pause();
    } else {
      schedule();
    }
    showFrame();
  }, (frames[position].detail ? 9000 : 6500) / Number(byId("pace").value));
}

function decide(accept) {
  const gate = frames[position].gate;
  if (!gate) return;
  if (gate === "material") material = accept ? "supplied" : "stop";
  else approval = accept ? "allow" : "deny";
  loadFrames();
  position += 1;
  showFrame();
  if (continueAfterChoice && position < frames.length - 1) schedule();
  continueAfterChoice = false;
  (byId("next").disabled ? byId("prev") : byId("next")).focus({preventScroll: true});
}

function visitWeek(number) {
  const week = journeyWeeks[number - 1];
  if (!week) return;
  if (film !== "task") changeFilm("task", undefined, false);
  let start = frames.findIndex(frame => frame.chapter === week[1]);
  // If an early-ending scenario has no such chapter, use the normal route.
  if (start < 0 && byId("condition").value !== "normal") {
    byId("condition").value = "normal";
    reset();
    start = frames.findIndex(frame => frame.chapter === week[1]);
  }
  const target = start < 0 ? frames.findIndex(frame => frame.gate === "approval") : start;
  jump(target, true);
  showWeek(number);
  if (start < 0) {
    byId("week-hook").append(" 要看这次交付，先在上方做写回决定。");
  }
}

function followLocation() {
  const hash = location.hash;
  const system = /^#(http|linux|cpu|gpu)(?:-([\w-]+))?$/.exec(hash);
  if (system) { changeFilm(system[1], system[2], false); return; }
  const week = /^#week-(\d+)$/.exec(hash);
  if (week) visitWeek(Number(week[1]));
  if (["#source-lab", "#clock-lab", "#http-proof"].includes(hash)) {
    const lab = byId(hash.slice(1));
    lab.open = true;
    lab.scrollIntoView({block: "start"});
  }
}

const groups = [[1, "编程与机器学习基础"], [6, "深度学习与大模型原理"], [12, "训练与推理基础设施"],
  [18, "RAG 与 Agent 工程"], [23, "AI 软件工程"], [30, "生产级 AI 系统"]];
let group;
for (const [number, , topic] of journeyWeeks) {
  const heading = groups.find(([first]) => first === number);
  if (heading) {
    group = document.createElement("optgroup");
    group.label = heading[1];
    byId("weeks").append(group);
  }
  group.append(new Option("第 " + number + " 周 · " + topic, number));
}
for (const [id, title] of Object.entries(journeyChapters)) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = title;
  button.onclick = () => jump(frames.findIndex(frame => frame.chapter === id));
  chapterButtons.set(id, button);
  byId("chapters").append(button);
}
byId("weeks").onchange = event => {
  location.href = "index.html#week-" + Number(event.target.value);
};
byId("input-mode").onchange = byId("condition").onchange = () => {
  film = "task";
  reset();
  history.replaceState(null, "", "#week-1");
};
for (const b of document.querySelectorAll("[data-film]")) b.onclick = () => {
  if (b.dataset.film !== film) changeFilm(b.dataset.film);
};
byId("back-to-task").onclick = () => changeFilm("task");
byId("detail-step").onchange = event => jump(Number(event.target.value));
byId("pace").onchange = () => { if (timer) { clearTimeout(timer); schedule(); } };
byId("prev").onclick = () => jump(position - 1);
byId("next").onclick = () => jump(position + 1);
byId("restart").onclick = () => film === "task" ? reset() : jump(0);
byId("accept").onclick = () => decide(true);
byId("decline").onclick = () => decide(false);
byId("play").onclick = () => {
  if (timer) {
    pause();
    transit?.pause();
    for (const anim of byId("scene-art").getAnimations({subtree:true})) anim.pause();
  } else {
    if (position === frames.length - 1) byId("restart").click();
    if (transit?.playState === "paused") transit.play();
    for (const anim of byId("scene-art").getAnimations({subtree:true})) if (anim.playState === "paused") anim.play();
    schedule();
  }
};
function stopPlayback() {
  pause();
  continueAfterChoice = false;
  transit?.finish();
  for (const anim of byId("scene-art").getAnimations({subtree:true})) anim.finish();
}
document.addEventListener("visibilitychange", () => { if (document.hidden) stopPlayback(); });
window.addEventListener("pagehide", stopPlayback);
motion.addEventListener("change", stopPlayback);
window.addEventListener("hashchange", followLocation);
for (const area of document.querySelectorAll(".under, .lab")) {
  area.addEventListener("click", stopPlayback);
}

function runLookup() {
  const result = lookupSection(source, byId("query").value);
  byId("lookup").textContent = result.status === "hit" ? result.path + ":" + result.line + "\n" + result.heading :
    result.status === "missing" ? "没有匹配的二级标题，暂无可引用行。" : "请输入标题里的一段文字。";
}
byId("query").addEventListener("input", runLookup);

const charBytes = new TextEncoder().encode("查");
let byteBatch = 0, querySign = 1, showCorrectLine = true, paintLayer = 0;
const realHit = lookupSection(source, "从你敲的命令");
const binaryLine = realHit.line.toString(2);
const bitPosition = binaryLine.length - binaryLine.lastIndexOf("1");
byId("clock-source").textContent = "第 " + realHit.line + " 行写成二进制是 " + binaryLine +
  "。取从右数第 " + bitPosition + " 位，它的值是 1。";
function drawBytes() {
  const count = [0, 2, 3][byteBatch];
  const decoder = new TextDecoder();
  let decoded = "";
  if (count >= 2) decoded = decoder.decode(charBytes.slice(0, 2), {stream: true});
  if (count === 3) decoded += decoder.decode(charBytes.slice(2));
  byId("byte-strip").replaceChildren(...Array.from(charBytes, (value, i) => {
    const cell = document.createElement("span");
    cell.textContent = value.toString(16).toUpperCase();
    cell.classList.toggle("received", i < count);
    return cell;
  }));
  byId("byte-note").textContent = "解码器已收 " + count + "/3 字节。" + (decoded ? "输出「" + decoded + "」。" :
    count ? "字符还缺最后一个字节，暂时没有文字输出。" : "试把解密后的正文分两批送入 UTF-8 解码器。");
  byId("send-bytes").textContent = ["交付前两字节", "交付最后一字节", "从头解码"][byteBatch];
}
byId("send-bytes").onclick = () => { byteBatch = (byteBatch + 1) % 3; drawBytes(); };
function drawWeights() {
  const a = 1 + querySign, b = 1 - querySign;
  const weight = 1 / (1 + Math.exp((b - a) / Math.sqrt(2)));
  byId("vector-values").textContent = "查询 [1, " + querySign + "] 分别与键 [1, 1]、[1, −1] 点乘，得到 " + a + " 和 " + b + "。两项除以 √2 再做 softmax。";
  byId("weight-a").value = weight;
  byId("weight-b").value = 1 - weight;
  byId("percent-a").textContent = (100 * weight).toFixed(1) + "%";
  byId("percent-b").textContent = (100 * (1 - weight)).toFixed(1) + "%";
}
byId("flip-vector").onclick = () => { querySign *= -1; drawWeights(); };
function drawSourceWindow() {
  const target = showCorrectLine ? realHit.line : realHit.line - 1;
  const rows = [];
  for (let number = Math.max(1, realHit.line - 1); number <= realHit.line + 1; number += 1) {
    const row = document.createElement("div");
    const gutter = document.createElement("span");
    const contents = document.createElement("span");
    gutter.textContent = number;
    contents.textContent = source.lines[number - 1] || "（空行）";
    row.append(gutter, contents);
    row.setAttribute("aria-current", String(number === target));
    row.classList.toggle("miss", !showCorrectLine);
    rows.push(row);
  }
  byId("source-window").replaceChildren(...rows);
  byId("line-note").textContent = (showCorrectLine ? "index + 1 命中标题" : "直接用 index 指向上一行") + " · " + source.path + ":" + target;
}
byId("switch-line").onclick = () => { showCorrectLine = !showCorrectLine; drawSourceWindow(); };
function drawPixels() {
  const line = String(realHit.line);
  byId("paint-note").textContent = [JSON.stringify({line: realHit.line}), '<span>' + line + '</span> 生成一个文本节点',
    "把同一数字绘入 36 × 16 像素的画布，再放大看。"][paintLayer];
  const canvas = byId("digits");
  canvas.hidden = paintLayer !== 2;
  if (paintLayer === 2) {
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#101b1b";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#80cfb4";
    ctx.font = "bold 13px monospace";
    ctx.textAlign = "center";
    ctx.fillText(line, canvas.width / 2, 13);
  }
}
byId("paint-step").onclick = () => { paintLayer = (paintLayer + 1) % 3; drawPixels(); };
function showCloseup(frame) {
  const chapter = frame.chapter;
  byId("byte-lab").hidden = chapter !== "input" && chapter !== "network";
  byId("weight-lab").hidden = chapter !== "model";
  byId("line-lab").hidden = Boolean(frame.detail) || !["find", "test", "repair"].includes(chapter) ||
    ["dispatch", "missing", "resume", "no-evidence", "open"].includes(frame.id);
  byId("paint-lab").hidden = frame.id !== "paint";
  if (!byId("line-lab").hidden) {
    showCorrectLine = ["source", "patch", "retest"].includes(frame.id) && !(chapter === "repair" && byId("condition").value === "budget");
    drawSourceWindow();
  }
}

let samples = [];
function sample(clock, d, q, explanation) {
  samples.push([clock, d, q]);
  if (samples.length > 12) samples.shift();
  const rows = ["CLK", "D", "Q"].map((label, row) => {
    const lane = document.createElement("div");
    lane.className = "wave-row";
    const name = document.createElement("b");
    name.textContent = label;
    lane.append(name);
    samples.forEach((entry, i) => {
      const bit = document.createElement("i");
      bit.dataset.bit = entry[row];
      if (i && entry[row] !== samples[i - 1][row]) bit.className = "edge";
      lane.append(bit);
    });
    return lane;
  });
  byId("wave").replaceChildren(...rows);
  byId("clock-note").textContent = "CLK=" + clock + "  D=" + d + "  Q=" + q + "　" + explanation;
}
byId("flip").onclick = () => {
  const [clock, d, q] = samples.at(-1);
  sample(clock, 1 - d, q, "只改输入，Q 保持原值。");
};
byId("tick").onclick = () => {
  const [clock, d, q] = samples.at(-1);
  sample(1 - clock, d, clock ? q : d, clock ? "下降沿，Q 保持原值。" : "上升沿，Q 采到此刻的 D。");
};
function resetClock() {
  samples = [];
  sample(0, 0, 0, "每列记录一次操作，先翻转 D 试试。");
}
byId("clock-reset").onclick = resetClock;
resetClock();
runLookup();
showWeek(1);
reset();
followLocation();
