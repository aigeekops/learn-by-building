"use strict";

function mountPractice() {
  const lab = document.getElementById("lab");
  const code = document.getElementById("practice-code");
  const output = document.getElementById("practice-output");
  const status = document.getElementById("practice-status");
  const run = document.getElementById("practice-run");
  const stop = document.getElementById("practice-stop");
  const reset = document.getElementById("practice-reset");
  const sessions = new Map();
  const frameUrl = new URL("python-frame.html", location.href);
  const empty = "运行后，结果会显示在这里。";
  let session;
  let frame;
  let timer;
  let busy = false;

  function display() {
    status.textContent = session.status;
    output.textContent = session.output;
    output.dataset.tone = session.tone;
    code.readOnly = busy;
    run.disabled = busy;
    stop.hidden = !busy;
    reset.disabled = busy;
  }

  function finish(message, result, tone) {
    clearTimeout(timer);
    busy = false;
    Object.assign(session, { status: message, output: result, tone });
    display();
  }

  function stopRunner(message, result = message) {
    frame?.remove();
    frame = null;
    finish(message, result, "idle");
  }

  function start() {
    if (busy || !session) return;
    if (!code.value.trim()) {
      status.textContent = "先输入一段 Python 代码。";
      code.focus();
      return;
    }

    busy = true;
    Object.assign(session, {
      status: frame ? "准备运行代码…" : "首次运行，正在加载 Python…",
      output: "",
      tone: "idle",
    });
    display();
    timer = setTimeout(() => stopRunner("Python 加载超时，请检查网络后重试。"), 60000);
    const request = { type: "run", code: code.value, packages: [] };
    if (frame) {
      frame.contentWindow.postMessage(request, "*");
      return;
    }

    const runner = document.createElement("iframe");
    runner.hidden = true;
    runner.title = "Python 运行容器";
    runner.setAttribute("sandbox", "allow-scripts");
    runner.src = frameUrl.href;
    runner.addEventListener("load", () => {
      if (frame === runner) runner.contentWindow.postMessage(request, "*");
    }, { once: true });
    frame = runner;
    lab.append(runner);
  }

  window.addEventListener("message", ({ source, origin, data }) => {
    if (!busy || !frame || source !== frame.contentWindow || origin !== "null") return;
    if (data?.type === "running") {
      clearTimeout(timer);
      status.textContent = "正在运行…";
      timer = setTimeout(() => stopRunner("代码运行超过 10 秒，已停止。"), 10000);
    } else if (data?.type === "complete") {
      const result = String(data.output || "").slice(0, 12500);
      finish(data.failed ? "代码出错" : "运行完成",
        result || "没有打印内容。用 print() 查看结果。", data.failed ? "blocked" : "success");
    } else if (data?.type === "load-error") {
      stopRunner("Python 加载失败，可以重试。", String(data.output || "").slice(0, 1000));
    }
  });

  run.addEventListener("click", start);
  stop.addEventListener("click", () => stopRunner("已停止运行。"));
  reset.addEventListener("click", () => {
    code.value = session.code = session.original;
    finish("已恢复示例", empty, "idle");
    code.focus();
  });
  code.addEventListener("input", () => {
    session.code = code.value;
    session.status = "代码已修改，重新运行查看结果";
    session.output = empty;
    session.tone = "idle";
    display();
  });
  code.addEventListener("keydown", event => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      start();
    }
  });

  return (week, original) => {
    if (sessions.get(week) === session && session) return;
    if (busy) stopRunner("已停止运行。");
    if (!sessions.has(week)) {
      sessions.set(week, { original, code: original, status: "等待运行", output: empty, tone: "idle" });
    }
    session = sessions.get(week);
    code.value = session.code;
    code.scrollTop = 0;
    display();
  };
}
