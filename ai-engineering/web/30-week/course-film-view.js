/* A single workbook stays open as the selected step changes. Safe for file:// use. */
function drawCourseFrame(container, frame, substep, reduced, worksheet, missingEvidence = false) {
  const index = Math.max(0, Math.min(2, Number(substep) || 0));
  const phaseNames = ["输入", "处理", "输出"];
  const week = Number(frame.week);
  const kind = week === 1 ? "intake" : week <= 15 ? "math" :
    week === 30 ? "plan" : [18, 19, 24, 28].includes(week) ? "source" : "trace";
  const beat = frame.steps[index];
  const current = missingEvidence ? {...beat, label: "等待补证",
    value: "已取得 2/3 份材料。家人的要求和七天草案还在，周一闭馆的原文暂缺，换日依据待核对。"} : beat;
  const captions = missingEvidence
    ? ["已有家人的要求和行程草案", "等待补回故宫开放规则", "暂缓确认，保存 0 次"]
    : [frame.before, frame.action, frame.after];
  const make = (tag, className, text) => {
    const el = document.createElement(tag);
    el.className = "cfv-" + className;
    if (text !== undefined) el.textContent = text;
    return el;
  };

  // Keep original strings intact. Emphasise only numbers, fields and citations actually present.
  function typeset(el, text) {
    const pieces = text.split(/(beijing-sources\.html#(?:hours|family|plan)|(?:lectures\/)?w\d{2}-(?:theory|practice)\.md(?::\d+)?|\[[^\]\n]{1,42}\]|HTTP\s*\d{3}|\b(?:choices|message|query|stdout|stderr|token|Recall@\d+)\b|[−-]?\d+(?:\.\d+)?(?:\/\d+|%|h)?)/g);
    for (const [i, piece] of pieces.entries()) {
      if (!piece) continue;
      if (piece.startsWith("beijing-sources.html#")) {
        const labels = {hours: "故宫开放规则", family: "家人的要求", plan: "七日行程草案"};
        const link = make("a", "source-link", labels[piece.split("#")[1]]);
        link.href = piece;
        el.append(link);
      } else if (i % 2) {
        el.append(make("span", "literal", piece));
      } else {
        el.append(document.createTextNode(piece));
      }
    }
  }

  let board = container.firstElementChild;
  if (!board || !board.classList.contains("cfv-desk")) {
    board = make("div", "desk");
    const book = make("div", "book");
    const heading = make("div", "heading");
    const emblem = make("span", "book-icon");
    emblem.setAttribute("aria-hidden", "true");
    heading.append(emblem, make("strong", "title", "一家五口 · 北京七日行程"), make("span", "week"));
    const body = make("div", "body");
    const route = make("ol", "route");
    route.setAttribute("aria-label", "本周的输入、处理与输出");
    for (const phase of phaseNames) {
      const stop = make("li", "stop");
      stop.append(make("span", "phase", phase), make("span", "context"));
      route.append(stop);
    }
    const detail = make("div", "detail");
    const leaf = make("div", "leaf");
    leaf.append(make("span", "mobile-context"), make("h3", "step-title"), make("div", "value"));
    detail.append(leaf);
    body.append(route, detail);
    const plan = make("table", "plan-rows");
    plan.createCaption();
    const labels = plan.createTHead().insertRow();
    for (const label of ["序号", "要核对什么", "查到的信息", "证据状态"]) {
      const cell = make("th", "column", label);
      cell.scope = "col";
      labels.append(cell);
    }
    plan.createTBody();
    book.append(heading, body, plan);
    board.append(book);
    container.replaceChildren(board);
  }

  const previous = board.dataset.step;
  const sameWeek = board.dataset.week === String(week);
  const nextBeat = (week - Number(board.dataset.week)) * 3 + index - Number(previous) === 1;
  board.dataset.week = String(week);
  board.dataset.kind = kind;
  board.dataset.step = String(index);
  board.dataset.reduced = String(Boolean(reduced));
  board.style.setProperty("--cfv-step", String(index));
  board.querySelector(".cfv-week").textContent = "第 " + week + " 周";
  const stops = board.querySelectorAll(".cfv-stop");
  stops.forEach((stop, i) => {
    stop.lastElementChild.textContent = i <= index ? captions[i] : "";
    if (i === index) stop.setAttribute("aria-current", "step");
    else stop.removeAttribute("aria-current");
  });
  const mobileContext = board.querySelector(".cfv-mobile-context");
  mobileContext.textContent = captions[index];
  const plan = board.querySelector(".cfv-plan-rows");
  const rows = plan.tBodies[0];
  const preceding = nextBeat && !plan.hidden
    ? Array.from(rows.rows, row => Array.from(row.cells, cell => cell.textContent)) : [];
  plan.hidden = !worksheet;
  if (worksheet) plan.caption.textContent = worksheet.week === week ? "家庭行程核查记录" : "沿用第 " + worksheet.week + " 周的核查记录";
  rows.replaceChildren();
  for (const [number, subject, finding, source] of worksheet?.rows || []) {
    const row = rows.insertRow();
    const heading = make("th", "plan-week", String(number));
    heading.scope = "row";
    row.append(heading);
    const unavailable = missingEvidence && number === 1;
    const fields = [subject, unavailable ? "待查" : finding, unavailable ? "缺故宫开放规则原文" : source];
    for (const [col, field] of fields.entries()) {
      const cell = row.insertCell();
      cell.textContent = field;
      const prior = preceding[number - 1];
      if (prior && prior[col + 1] !== field) cell.classList.add("cfv-updated");
    }
  }
  const detailTitle = board.querySelector(".cfv-step-title");
  detailTitle.textContent = current.label;
  const value = board.querySelector(".cfv-value");
  value.replaceChildren();
  const lines = kind === "math" ? current.value.split(/\s*[；;]\s*/) : current.value.split("\n");
  for (const line of lines) {
    const row = make("p", "value-line");
    typeset(row, line);
    value.append(row);
  }
  if (week === 1) {
    const chain = make("div", "response-path");
    chain.setAttribute("aria-hidden", "true");
    ["HTTP 200", "choices[0]", "message.content"].forEach((name, i) => {
      const field = make("span", "response-field", name);
      field.dataset.seen = String(i <= index);
      chain.append(field);
    });
    value.append(chain);
  }
  if ((week === 2 && index > 0) || (week === 6 && index === 2)) {
    const scores = week === 2 ? Array.from(frame.steps[1].value.matchAll(/(?:A|B|甲|乙)\s*=.*?=\s*(\d+(?:\.\d+)?)/g), m => Number(m[1])) :
      Array.from(frame.after.matchAll(/(\d+(?:\.\d+)?)%/g), m => Number(m[1]));
    if (scores.length === 2) {
      const bars = make("div", "scores");
      const labels = frame.scoreLabels || ["材料 A", "材料 B"];
      const scale = week === 2 ? Math.max(...scores, 1) : 100;
      scores.forEach((n, i) => {
        const row = make("div", "score");
        const meter = make("span", "score-track");
        const fill = make("i", "score-fill");
        fill.style.width = (100 * n / scale) + "%";
        meter.append(fill);
        row.append(make("span", "score-name", labels[i]), meter, make("b", "score-val", n + (week === 6 ? "%" : "")));
        bars.append(row);
      });
      value.append(bars);
    }
  }
  const leaf = board.querySelector(".cfv-leaf");
  // Cancel the previous turn when a learner scrubs rapidly or requests reduced motion.
  for (const animation of leaf.getAnimations()) animation.cancel();
  if (!reduced && !matchMedia("(prefers-reduced-motion: reduce)").matches && (!sameWeek || String(index) !== previous)) {
    const delta = sameWeek && Number(previous) > index ? -1 : 1;
    leaf.animate([
      {opacity: .45, transform: "translateX(" + delta * 14 + "px) rotate(" + delta * .55 + "deg)"},
      {opacity: 1, transform: "translateX(0) rotate(0)"}
    ], {duration: 390, easing: "cubic-bezier(.18,.75,.23,1)"});
  }
}
