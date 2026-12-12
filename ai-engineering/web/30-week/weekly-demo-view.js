/* Mounts the browser-only exercises without changing the Python editor or progress. */
function mountWeeklyDemo(container, node) {
  const visits = new Map();
  let active, interval, play, previous, next, chooser, result, worksheet, controls;

  function button(text, action, className = "button") {
    const control = node("button", text, className);
    control.type = "button";
    control.addEventListener("click", action);
    return control;
  }

  function pause() {
    clearInterval(interval);
    interval = null;
    if (play) {
      play.textContent = "播放";
      play.setAttribute("aria-pressed", "false");
    }
  }

  function choose(index) {
    pause();
    active.index = index;
    render();
  }

  function togglePlay() {
    if (interval) {
      pause();
      return;
    }

    const last = chooser.children.length - 1;
    if (active.index === last) active.index = 0;
    play.textContent = "暂停";
    play.setAttribute("aria-pressed", "true");
    render();
    interval = setInterval(() => {
      active.index += 1;
      render();
      if (active.index === last) pause();
    }, 2400);
  }

  function render() {
    const computed = active.model.calculate(active.values);
    const frame = computed.steps[active.index];
    for (const [,field,control] of controls) {
      if (field.visibleWhen) {
        const [key, expected] = field.visibleWhen;
        control.parentElement.hidden = active.values[key] !== expected;
      }
    }
    for (const [index, control] of [...chooser.children].entries()) {
      control.lastElementChild.textContent = computed.steps[index].title;
      if (index === active.index) control.setAttribute("aria-current", "step");
      else control.removeAttribute("aria-current");
    }
    previous.disabled = active.index === 0;
    next.disabled = active.index === computed.steps.length - 1;
    const [label, value] = computed.result;
    result.firstElementChild.textContent = label;
    result.lastElementChild.textContent = value;

    const heading = node("h2", frame.title);
    const description = node("p", frame.explanation, "demo-explanation");
    worksheet.replaceChildren(heading, description);
    if (frame.rows.length) {
      const values = node("dl", undefined, "demo-values");
      for (const [name, entry] of frame.rows) {
        const row = node("div");
        row.append(node("dt", name), node("dd", entry));
        values.append(row);
      }
      worksheet.append(values);
    }
    if (frame.table?.rows.length) {
      const grid = node("div", undefined, "demo-table");
      const table = node("table");
      const head = table.createTHead().insertRow();
      for (const column of frame.table.columns) {
        const label = node("th", column);
        label.scope = "col";
        head.append(label);
      }
      const body = table.createTBody();
      for (const values of frame.table.rows) {
        const row = body.insertRow();
        for (const value of values) row.append(node("td", value));
      }
      grid.append(table);
      worksheet.append(grid);
    }
  }

  function makeField(field, key, control) {
    control.dataset.demoField = key;
    if (field.type === "select") {
      field.options.forEach(([, name], index) => {
        const option = node("option", name);
        option.value = String(index);
        control.append(option);
      });
    } else {
      if (field.rows) control.rows = field.rows;
      else control.type = field.type;
      if (field.type === "number") {
        control.min = field.min;
        control.max = field.max;
        control.step = field.step;
      } else {
        control.maxLength = field.maxLength;
        control.spellcheck = false;
      }
    }
    const label = node("label", undefined, "demo-field");
    label.append(node("span", field.label), control);
    return label;
  }

  function updateField(control, field, value) {
    control.value = field.type === "select" ?
      String(field.options.findIndex(([option]) => option === value)) : value;
    control.removeAttribute("aria-invalid");
  }

  function show(week) {
    if (active?.week === week) return;
    pause();

    const model = window.LBB_WEEKLY_DEMOS[week];
    const entries = Object.entries(model.fields);
    const defaults = Object.fromEntries(entries.map(([key, field]) => [key, field.value]));
    if (!visits.has(week)) visits.set(week, {week, model, values: {...defaults}, index: 0});
    active = visits.get(week);
    container.dataset.demoWeek = week;

    const shell = node("div", undefined, "demo-shell");
    const journey = node("a", "回到贯穿任务，看本周解释哪一步", "button");
    journey.href = "index.html#week-" + week;
    shell.append(journey);
    if (week === 1 || week === 16 || week === 24) {
      const system = node("a", week === 24 ? "逐步看 Linux 怎样执行查找" : "逐步看一次 HTTP 请求与响应", "button");
      system.href = "system-journey.html#" + (week === 24 ? "linux" : "http");
      shell.append(system);
    }
    if (week === 24) {
      const prelude = node("a", "前导篇 · 一句话怎样变成获准执行的操作？", "button");
      prelude.href = "message-to-action.html";
      const preview = node("a", "试看第 1 集 · Codex 怎样运行一条查找命令？", "button");
      preview.href = "linux-path-preview.html";
      shell.append(prelude, preview);
    }
    const conditions = node("fieldset", undefined, "demo-conditions");
    conditions.append(node("legend", "实验条件"));
    const fields = node("div", undefined, "demo-fields");
    const error = node("p", "", "demo-error");
    error.setAttribute("role", "status");
    error.hidden = true;

    controls = entries.map(([key, field]) => {
      const tag = field.rows ? "textarea" : field.type === "select" ? "select" : "input";
      const control = node(tag);
      fields.append(makeField(field, key, control));
      updateField(control, field, active.values[key]);
      control.addEventListener(field.type === "select" ? "change" : "input", () => {
        pause();
        if (field.type === "number" && (!control.validity.valid || !Number.isFinite(control.valueAsNumber))) {
          control.setAttribute("aria-invalid", "true");
          error.textContent = field.label + "请填 " + field.min + " 到 " + field.max + "，单位步长为 " + field.step + "。结果仍用上一次有效值。";
          error.hidden = false;
          return;
        }
        control.removeAttribute("aria-invalid");
        error.hidden = !fields.querySelector('[aria-invalid="true"]');
        active.values[key] = field.type === "select" ? field.options[control.selectedIndex][0] :
          field.type === "number" ? control.valueAsNumber : control.value;
        render();
      });
      return [key, field, control];
    });
    const reset = button("恢复默认条件", () => {
      pause();
      active.values = {...defaults};
      for (const [key, field, control] of controls) updateField(control, field, defaults[key]);
      error.hidden = true;
      render();
    }, "button demo-reset");
    conditions.append(fields, reset, error);

    result = node("div", undefined, "demo-result");
    result.setAttribute("aria-live", "polite");
    result.setAttribute("aria-atomic", "true");
    result.append(node("span"), node("strong"));
    const navigation = node("nav", undefined, "demo-navigation");
    navigation.setAttribute("aria-label", "分步演示");
    chooser = node("div", undefined, "demo-step-chooser");
    model.calculate(active.values).steps.forEach((frame, index) => {
      const control = button("", () => choose(index), "demo-step");
      control.append(node("span", String(index + 1), "number"), node("span", frame.title));
      chooser.append(control);
    });
    const transport = node("div", undefined, "demo-transport");
    previous = button("上一步", () => choose(active.index - 1));
    next = button("下一步", () => choose(active.index + 1), "button primary");
    play = button("播放", togglePlay);
    play.setAttribute("aria-pressed", "false");
    transport.append(previous, play, next);
    navigation.append(chooser, transport);

    worksheet = node("section", undefined, "demo-worksheet");
    worksheet.setAttribute("aria-label", "当前演示步骤");
    const challenge = node("details", undefined, "demo-challenge");
    challenge.append(node("summary", "试一组对照"), node("p", model.challenge));
    shell.append(conditions, result, navigation, worksheet, challenge);
    container.replaceChildren(shell);
    container.scrollTop = 0;
    render();
  }

  return {show, pause};
}
