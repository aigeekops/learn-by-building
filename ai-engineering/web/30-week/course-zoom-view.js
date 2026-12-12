/* Inline close-ups share the main film's clock. No independent playback or navigation. */
function getCourseZoomLesson(filmId) {
  if (typeof CourseTimeline !== "undefined" && CourseTimeline.lessons?.[filmId]) {
    return CourseTimeline.lessons[filmId];
  }
  switch (filmId) {
    case "http": return httpJourneyLesson;
    case "linux": return linuxJourneyLesson;
    case "cpu": return cpuCourseLesson;
    case "gpu": return gpuCourseLesson;
    default: return null;
  }
}

const courseZoomTransition = new WeakMap();
function animateCourseZoomChange(element, mode, reduced) {
  courseZoomTransition.get(element)?.cancel();
  if (reduced || !element.animate || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches)) return null;
  const initial = mode === "enter" ? "scale(.95)" : mode === "return" ? "scale(1.045)" :
    mode === "previous" ? "translateX(-9px)" : "translateX(9px)";
  const animation = element.animate([
    {transform: initial, opacity: .71},
    {transform: "none", opacity: 1}
  ], {duration: mode === "enter" || mode === "return" ? 420 : 245, easing: "cubic-bezier(.2,.72,.22,1)"});
  courseZoomTransition.set(element, animation);
  return animation;
}

/* Call on the restored main illustration after leaving its close-up. */
function animateCourseZoomReturn(element, reduced) {
  return animateCourseZoomChange(element, "return", reduced);
}

function courseZoomElement(tag, className, text) {
  const item = document.createElement(tag);
  item.className = className;
  if (text !== undefined) item.textContent = text;
  return item;
}

function drawCourseToolProtocol(body, step) {
  const visual = step.visual;
  const make = courseZoomElement;
  const label = text => make("span","cz-wire-label",text);
  const code = text => make("code","cz-wire-code",text);
  const sheet = (title, style = "") => {
    const node = make("section","cz-wire-sheet " + style);
    node.append(make("h4","cz-wire-title",title));
    return node;
  };
  if (step.id === "tool-fragments" || step.id === "tool-assemble") {
    const fragments = make("div","cz-wire-deltas");
    const parts = visual.fragments;
    const fields = ["name","arguments"];
    parts.forEach((fragment,i) => {
      const part = make("div","cz-wire-part");
      part.style.setProperty("--cz-delay", i * .24 + "s");
      part.append(make("div","cz-wire-title","分片 " + (i + 1)));
      for (const field of fields) {
        if (!fragment[field]) continue;
        part.append(label(field), code(fragment[field]));
      }
      fragments.append(part);
    });
    const accumulator = sheet("同一调用缓冲 · index " + visual.index + " · " + visual.callId, "cz-wire-buffer");
    const name = parts.map(part => part.name || "").join("");
    const args = visual.arguments ?? parts.map(part => part.arguments || "").join("");
    const combined = code(args);
    combined.style.setProperty("--cz-delay", parts.length * .24 + "s");
    const status = make("div","cz-wire-buffer-state");
    status.append(make("span","cz-wire-buffer-name",name),make("span","cz-wire-count","已执行 " + visual.executions + " 次"));
    accumulator.append(status, combined);
    body.append(fragments,accumulator);
    return true;
  }

  if (step.id === "tool-validate" || step.id === "tool-execute") {
    const validation = step.id === "tool-validate";
    const list = sheet(validation ? "执行前逐项核对" : "景区工具的只读请求与回执","cz-wire-packet");
    visual.rows.forEach(([name,value],i) => {
      const row = make("div","cz-wire-field");
      row.style.setProperty("--cz-delay", i * .22 + "s");
      row.append(label(name), code(value));
      list.append(row);
    });
    body.append(list);
    return true;
  }

  if (step.id === "tool-pair") {
    const pair = make("div","cz-wire-match");
    const call = sheet("助手提议的调用");
    const reply = sheet("工具返回结果");
    const idField = (name,value) => {
      const field = code("");
      field.append(make("mark","cz-wire-key",value));
      return [label(name),field];
    };
    call.append(...idField("tool_calls[].id", visual.callId));
    reply.append(...idField("tool_call_id", visual.outputId));
    const matched = visual.callId === visual.outputId;
    const connector = make("span","cz-wire-link",matched ? "=" : "≠");
    connector.setAttribute("aria-label",matched ? "两个 ID 一致" : "两个 ID 不一致");
    pair.append(call,connector,reply);
    const output = sheet("工具查到的开放规则", "cz-wire-result");
    const receipt = visual.output;
    output.append(code(receipt.site + " · " + receipt.date + " · " + receipt.status), code(receipt.rule));
    const source = make("a","cz-wire-source","打开开放规则原文");
    source.href = receipt.source;
    output.append(source);
    body.append(pair,output);
    return true;
  }

  if (step.id !== "tool-return") return false;
  const packet = sheet("下一轮请求 · HTTP/2 流 " + visual.stream, "cz-wire-packet");
  visual.messages.forEach((message,index) => {
    const row = make("div","cz-wire-field");
    row.style.setProperty("--cz-delay", index * .22 + "s");
    row.append(label("messages[" + index + "] · " + message.role));
    const data = code("");
    if (message.tool_calls) {
      for (const call of message.tool_calls) {
        const line = make("span","cz-wire-message");
        line.append(make("span","cz-wire-endpoint",call.function.name),make("mark","cz-wire-key",call.id));
        data.append(line);
      }
    } else if (message.tool_call_id) {
      data.append(make("mark","cz-wire-key",message.tool_call_id),make("span","cz-wire-content",message.content));
    } else data.textContent = message.content;
    row.append(data);
    packet.append(row);
  });
  body.append(packet);
  return true;
}

/* The home timeline has its own recorded lecture and request. Use its values verbatim. */
function drawCourseTrace(mount, filmId, step, reduced, previousMeters) {
  const {visual} = step;
  const box = (name, text) => courseZoomElement("div", name, text);
  const figure = box("jt-figure cz-trace");
  figure.dataset.reduced = String(reduced);
  figure.dataset.step = step.id;
  const body = box("jt-body");
  const rows = visual.rows;
  const key = filmId + "-" + step.id;
  const chip = ([label,value], className = "") => {
    const item = box("cz-chip " + className);
    item.append(box("cz-row-label",label), box("cz-row-value",value));
    return item;
  };
  if (key === "http-tcp" && rows.length === 3) {
    const ends = box("jt-peers");
    ends.append(box("jt-peer",step.actor), box("jt-peer",step.next));
    const lanes = box("jt-time");
    rows.forEach(([label,value], i) => {
      const lane = box(i === 1 ? "jt-exchange jt-reverse" : "jt-exchange");
      const arrow = box("jt-shaft");
      arrow.setAttribute("aria-hidden", "true");
      arrow.append(box("jt-moving"));
      lane.style.setProperty("--jt-delay", (.12 + i * .5) + "s");
      lane.append(box("jt-message",label + "　" + value), arrow);
      lanes.append(lane);
    });
    body.append(ends,lanes);
  } else if (key === "http-frames") {
    let inner = null;
    for (const [i,[label,value]] of rows.entries()) {
      const layer = box("jt-layer");
      layer.dataset.layer = ["h2","tls","tcp"][i];
      layer.append(box("jt-layer-title",label + " · " + value));
      if (inner) layer.append(inner);
      inner = layer;
    }
    body.append(inner);
  } else if (key === "http-decode-delta" || key === "http-sse") {
    const strip = box("cz-utf8");
    strip.append(chip(rows[0]), box("cz-signal",key === "http-sse" ? "→" : "+"), chip(rows[1],"cz-chip-accent"));
    body.append(strip, chip(rows[2],"cz-wide"));
  } else if (key === "linux-cache") {
    const origin = chip(rows[0],"cz-cache-origin");
    const branches = box("cz-fork");
    rows.slice(1).forEach(row => branches.append(chip(row)));
    body.append(origin,branches);
  } else if (key === "linux-pipes" || key === "linux-stdio") {
    const bank = box("cz-pipe-bank");
    for (const [i,[label,value]] of rows.entries()) {
      if (key === "linux-stdio" && i === rows.length - 1) {
        bank.append(chip([label,value],"cz-wide"));
        continue;
      }
      const lane = box("cz-pipe-lane");
      const shaft = box("cz-pipe-shaft");
      shaft.style.setProperty("--cz-delay", (i * .32) + "s");
      lane.append(box("cz-port",label), shaft, box("cz-pipe-target",value));
      bank.append(lane);
    }
    body.append(bank);
  } else if (filmId !== "http" || !step.id.startsWith("tool-") || !drawCourseToolProtocol(body,step)) {
    const route = courseZoomElement("ol","cz-route");
    route.dataset.shape = visual.kind;
    for (const [i,[label,value]] of rows.entries()) {
      const row = courseZoomElement("li","cz-trace-row");
      row.style.setProperty("--cz-delay", (.08 + i * .18) + "s");
      row.append(courseZoomElement("strong","cz-row-label",label),courseZoomElement("span","cz-row-value",value));
      route.append(row);
    }
    body.append(route);
  }
  if (visual.caption) body.append(box("jt-note",visual.caption));
  if (visual.meters) {
    const counts = courseZoomElement("dl", "cz-counts");
    ["工具执行", "服务端已发文字", "浏览器已显示文字"].forEach((name, i) => {
      const entry = box("cz-count");
      if (previousMeters && previousMeters[i] !== visual.meters[i]) entry.classList.add("cz-count-changed");
      entry.append(courseZoomElement("dt", "cz-count-label", name),
        courseZoomElement("dd", "cz-count-value", visual.meters[i] + (i === 0 ? " 次" : " 段")));
      counts.append(entry);
    });
    body.append(counts);
  }
  figure.append(body);
  mount.replaceChildren(figure);
}

/* frameIndex is zero-based. Returns the same step record used for the illustration. */
function drawCourseZoom(container, filmId, frameIndex, reduced) {
  const lesson = getCourseZoomLesson(filmId);
  const index = Number(frameIndex);
  const step = Number.isInteger(index) ? lesson?.steps[index] : null;
  if (!step) {
    container.replaceChildren();
    return null;
  }

  let view = container.firstElementChild;
  const reuse = view?.classList.contains("cz-view") && view.dataset.film === filmId;
  const priorIndex = reuse ? Number(view.dataset.index) : -1;
  if (!reuse) {
    view = courseZoomElement("section","cz-view");
    view.dataset.film = filmId;
    view.setAttribute("aria-label", lesson.title);
    const handoff = courseZoomElement("div","cz-handoff");
    handoff.append(courseZoomElement("span","cz-from"), courseZoomElement("span","cz-arrow","→"), courseZoomElement("span","cz-to"));
    const art = courseZoomElement("div","cz-art");
    const details = courseZoomElement("details","cz-details");
    details.append(courseZoomElement("summary","cz-summary","查看这一步的数据与核对方法"));
    const content = courseZoomElement("div","cz-evidence");
    const values = courseZoomElement("dl","cz-values");
    for (const [name,label] of [["before","输入"],["after","输出"]]) {
      const pair = courseZoomElement("div","cz-pair");
      pair.append(courseZoomElement("dt","cz-field-name",label),courseZoomElement("dd","cz-"+name));
      values.append(pair);
    }
    content.append(values, courseZoomElement("div","cz-wire-original"),courseZoomElement("p","cz-inspect"), courseZoomElement("p","cz-provenance"));
    details.append(content);
    view.append(handoff,art,details);
    container.replaceChildren(view);
  } else if (priorIndex === index && view.dataset.reduced === String(Boolean(reduced))) {
    return step;
  }

  view.dataset.index = String(index);
  view.dataset.step = step.id;
  view.dataset.reduced = String(Boolean(reduced));
  view.querySelector(".cz-from").textContent = step.actor;
  view.querySelector(".cz-to").textContent = step.next;
  view.querySelector(".cz-before").textContent = step.before;
  view.querySelector(".cz-after").textContent = step.after;
  view.querySelector(".cz-inspect").textContent = step.inspect;
  const original = view.querySelector(".cz-wire-original");
  const visual = step.visual;
  const payload = visual?.messages || visual?.fragments;
  original.hidden = !payload;
  if (payload) {
    original.replaceChildren(
      courseZoomElement("strong","cz-row-label",visual.messages ? "本次请求的原始 messages" : "依次抵达的函数字段"),
      courseZoomElement("pre","cz-wire-code",JSON.stringify(payload,null,2))
    );
  } else original.replaceChildren();
  const origin = view.querySelector(".cz-provenance");
  origin.textContent = [step.evidence, lesson.evidenceScope].filter(Boolean).join(" · ");
  origin.hidden = !origin.textContent;
  const art = view.querySelector(".cz-art");
  const previousMeters = priorIndex === index - 1 ? lesson.steps[priorIndex]?.visual?.meters : undefined;
  if (step.visual?.rows?.length) drawCourseTrace(art,filmId,step,Boolean(reduced),previousMeters);
  else drawTechnicalScene(art,filmId,step,Boolean(reduced));
  animateCourseZoomChange(art, !reuse ? "enter" : index < priorIndex ? "previous" : "next", reduced);
  return step;
}
