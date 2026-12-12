/* Small, self-contained props for the offline journey player. */
function drawJourneyScene(container, frame, {source, condition, input, reduced}) {
  const make = (tag, name, text) => {
    const element = document.createElement(tag);
    if (name) element.className = "jr-" + name;
    if (text !== undefined) element.textContent = text;
    return element;
  };
  const part = (name, text) => make("div", name, text);
  const word = "从你敲的命令";
  const hit = lookupSection(source, word);
  const line = hit.line;
  const filename = source.path.split("/").pop();
  const id = frame.id;
  const voice = input === "voice";
  const badPatch = condition === "budget";

  function textLines(lines) {
    const body = part("lines");
    lines.forEach(text => body.append(part("line", text)));
    return body;
  }

  function sheet(title, ...contents) {
    const paper = part("sheet");
    paper.append(part("clip"), part("paper-title", title), ...contents);
    return paper;
  }

  function terminal(title, body) {
    const monitor = part("monitor");
    const bar = part("chrome");
    bar.append(part("lights"), make("span", "", title));
    const face = part("screen-face");
    face.append(bar, body);
    monitor.append(face, part("keyboard"));
    return monitor;
  }

  function checks(title, entries) {
    const rows = part("checks");
    for (const [symbol, text] of entries) {
      const row = part("check");
      const mark = make("i", "check-mark", symbol);
      mark.dataset.tone = symbol === "×" ? "error" : symbol === "✓" ? "pass" : "todo";
      row.append(mark, make("span", "", text));
      rows.append(row);
    }
    return sheet(title, rows);
  }

  function tag(text, tone) {
    const result = make("span", "stamp", text);
    result.dataset.tone = tone;
    return result;
  }

  function documentPage(number, tone, move = false) {
    const rows = part("file-lines");
    for (let n = line - 1; n <= line + 1; n++) {
      const row = part("file-line");
      const raw = source.lines[n - 1];
      row.append(make("b", "gutter", n), make("span", "", raw ? raw.replace(/^## /, "") : "（空行）"));
      if (n === number) row.dataset.tone = tone;
      rows.append(row);
    }
    if (move) rows.classList.add("jr-slide-ruler");
    const folder = part("file");
    folder.append(part("file-tab", filename), rows);
    return folder;
  }

  function numberSlip(title, value, note, tone) {
    const big = part("big-number", value);
    big.dataset.tone = tone;
    return sheet(title, big, part("small-note", note));
  }

  function codeWindow(title, code, sub) {
    const body = part("code-body");
    body.append(make("code", "statement", code), part("code-note", sub));
    return terminal(title, body);
  }

  function output(title, main, detail, tone = "pass") {
    return sheet(title, part("answer", main), tag(detail, tone));
  }

  function messageBox() {
    const body = part("message");
    if (voice && id === "request") {
      const wave = part("voice");
      for (const height of [10, 17, 29, 12, 38, 23, 14, 33, 44, 24, 12, 19, 8]) {
        const bar = make("i");
        bar.style.height = height + "px";
        wave.append(bar);
      }
      body.append(wave, part("code-note", "第 24 周讲义"));
    } else {
      const prompt = part("prompt");
      prompt.append(make("span", "chevron", "›"), make("strong", "", "查第 24 周讲义，回答附出处。"));
      body.append(prompt, part("code-note", "通过测试再写回"));
    }
    return terminal(voice && id === "request" ? "语音输入" : voice ? "确认听写" : "对话输入", body);
  }

  function fieldSlip(valid, incomplete = false) {
    const fields = part("key-values");
    for (const [k,v] of [["工具", "查讲义"], ["周次", "24"], ["query", valid ? (condition === "material" ? "命令漫游记" : word) : incomplete ? "从你敲…" : "缺少字段"]]) {
      const key = make("span", "field-name", k);
      const value = make("b", "field-value", v);
      if (!valid && k === "query") value.dataset.tone = "error";
      fields.append(key, value);
    }
    return sheet("工具调用", fields);
  }

  function writing(open, label, version) {
    const lock = part("lock");
    if (open) lock.classList.add("jr-unlocked");
    lock.setAttribute("aria-hidden", "true");
    const pad = part("safe");
    pad.append(part("safe-name", "正式工作台"), lock, part("safe-version", version), part("safe-label", label));
    return pad;
  }

  let left, right, action;
  const init = (a, b, c) => { left = a; action = b; right = c; };
  switch (id) {
    case "request":
    case "dictation":
      init(messageBox(), voice && id === "request" ? "听写" : "发送",
        voice && id === "request" ? sheet("听写稿", part("answer", "查第 24 周讲义，回答附出处。"), tag("等你核对", "idle")) :
        checks("会话任务单", [["", "查第 24 周讲义"], ["", "附文件和行号"], ["", "测试通过，再问我"]]));
      break;
    case "wire": {
      const glyph = part("glyph", "查");
      const bitRow = part("octets");
      for (const byte of new TextEncoder().encode("查")) bitRow.append(make("b", "", byte.toString(16).toUpperCase()));
      init(sheet("请求中的文字", glyph), "编码", sheet("UTF-8 字节", bitRow, part("small-note", "同一个字占 3 个字节")));
      break;
    }
    case "retry":
      init(codeWindow("网络请求 1", "等待回复…", "尚无完整响应"), "超时重试", output("网络请求 2", "同一个任务", "工具执行 0 次", "idle"));
      break;
    case "compute": {
      const pairs = part("math");
      pairs.append(part("math-row", "标题键　[1, 1]"), part("math-row", "旁注键　[1, −1]"));
      const bars = part("bars");
      for (const [name, score] of [["标题", 2], ["旁注", 0]]) {
        const bar = part("bar");
        const fill = make("i");
        fill.style.width = score ? "100%" : "2px";
        bar.append(fill);
        bars.append(make("span", "", name), bar, make("b", "", score));
      }
      init(sheet("查询向量　[1, 1]", pairs), "点乘", sheet("匹配分数", bars, part("small-note", "随后缩放并归一化")));
      break;
    }
    case "inference":
    case "new-call": {
      const incomplete = id === "inference" && ["stream","schema"].includes(condition);
      init(codeWindow("模型服务", "查讲义", "逐步生成工具名和参数"), "提议", fieldSlip(!incomplete, condition === "stream"));
      break;
    }
    case "bad-call":
      init(fieldSlip(false, condition === "stream"), "校验", output("会话", condition === "stream" ? "参数未传完" : "补齐 query", "工具执行 0 次", "error"));
      break;
    case "dispatch":
    case "open":
      init(codeWindow("执行器", id === "open" ? "rg -n -F" : "读取讲义", id === "open" ? "按原文匹配标题" : "核对工具和路径"), id === "open" ? "打开" : "只读", sheet("第 24 周讲义", part("file-name", filename), textLines([id === "open" ? "逐行读取" : "限定本次读取的目标"])));
      break;
    case "missing":
    case "no-evidence":
      init(codeWindow("查找关键词", "命令漫游记", filename), "查找", output("匹配结果", "0 条", id === "missing" ? "等待补充" : "已暂停", "idle"));
      break;
    case "resume":
      init(sheet("补充关键词", part("answer", word)), "重查", codeWindow("执行器", filename, "从查讲义继续"));
      break;
    case "source":
      init(documentPage(line, "pass"), "取证", numberSlip("查找回执", line, "标题所在行", "pass"));
      break;
    case "draft":
      init(codeWindow("副本 v1", "line = index", "数组从 0 开始计数"), "返回", numberSlip("副本给出的行号", line - 1, "尚待核对", "idle"));
      break;
    case "failed":
    case "retest": {
      const ok = id === "retest" && !badPatch;
      init(documentPage(ok ? line : line - 1, ok ? "pass" : "error"), "断言",
        checks("自测　" + frame.tests, [[ok ? "✓" : "×", ok ? "引用命中标题" : "引用指到空行"], ["✓", "空查询"], ["✓", "无匹配"]]));
      break;
    }
    case "diagnose":
      init(numberSlip("副本引用", line - 1, "数组下标", "error"), "核对", documentPage(line, "pass"));
      break;
    case "patch":
      init(codeWindow("修复副本", badPatch ? "line = position" : "line = index + 1", badPatch ? "只改了变量名" : "将下标换成行号"),
        "再定位", documentPage(badPatch ? line - 1 : line, badPatch ? "error" : "pass", !badPatch));
      break;
    case "cancel":
    case "cancelled":
      init(codeWindow("任务进程组", id === "cancel" ? "停止信号" : "已退出", id === "cancel" ? "回收子进程" : "输出收尾"), "停止", output("副本", "自测未完成", "写回 0 次", "idle"));
      break;
    case "permission":
    case "denied":
      init(checks("候选副本 v2", [["✓", "引用命中标题"], ["✓", "空查询"], ["✓", "无匹配"]]),
        id === "permission" ? "待授权" : "已拒绝", writing(false, id === "permission" ? "等你决定" : "保持原版", "原版"));
      break;
    case "write":
      init(sheet("已授权的副本", part("version", "v2"), tag("自测 3/3", "pass")), "写回",
        writing(true, condition === "receipt" ? "回执待核对" : "写回 1 次", "v2"));
      break;
    case "verify-version":
      init(writing(true, "最近变更 24", "v2"), "读回", output("核对回执", "已生效", "累计写回 1 次"));
      break;
    case "paint":
      init(documentPage(line, "pass"), "引用", output("交给你的答案", filename, "第 " + line + " 行"));
      break;
    default:
      init(codeWindow("会话", frame.label, ""), "传递", sheet("回执", part("answer", frame.payload)));
  }
  const board = part("board");
  board.dataset.reduced = String(Boolean(reduced));
  board.dataset.frame = id;
  const desk = part("desk");
  const path = part("arrow");
  const track = part("track");
  track.append(part("parcel"));
  path.append(make("span", "verb", action), track);
  desk.append(left, path, right);
  board.append(desk);
  container.replaceChildren(board);
}
