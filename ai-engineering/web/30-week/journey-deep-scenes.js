/* Visual mechanisms for the two technical close-ups. All other steps use their own trace data. */
function drawTechnicalScene(container, kind, step, reduced) {
  const el = (name, text, tag = "div") => {
    const item = document.createElement(tag);
    item.className = "jt-" + name;
    if (text !== undefined) item.textContent = text;
    return item;
  };
  const figure = el("figure");
  figure.dataset.reduced = String(Boolean(reduced));
  figure.dataset.step = step.id;
  const body = el("body");

  function unit(title, value, style = "paper") {
    const box = el("unit");
    box.dataset.style = style;
    box.append(el("title", title), el("value", value));
    return box;
  }

  function arrow() {
    const span = el("shaft");
    span.setAttribute("aria-hidden", "true");
    span.append(el("moving"));
    return span;
  }

  function transfer(first, last, label) {
    const row = el("transfer");
    const connection = el("connection");
    connection.append(arrow(), el("verb", label));
    row.append(first, connection, last);
    body.append(row);
  }

  function cap(text) { body.append(el("note", text)); }

  function telegrams(peers, entries) {
    const scroller = el("diagram");
    const stations = el("peers");
    peers.forEach(label => stations.append(el("peer", label)));
    const time = el("time");
    entries.forEach(([reverse, message], i) => {
      const lane = el("exchange");
      if (reverse) lane.classList.add("jt-reverse");
      lane.style.setProperty("--jt-delay", (.2 + i * .65) + "s");
      lane.append(el("message", message), arrow());
      time.append(lane);
    });
    scroller.append(stations, time);
    body.append(scroller);
  }

  function layers() {
    const tcp = el("layer"), tls = el("layer"), h2 = el("layer");
    tcp.dataset.layer = "tcp"; tls.dataset.layer = "tls"; h2.dataset.layer = "h2";
    tcp.append(el("layer-title", "TCP · 按序号传送字节"));
    tls.append(el("layer-title", "TLS 记录 · 加密并认证"));
    const bytes = el("frame-bytes");
    bytes.append(el("head-bytes", "帧头 9 B"), el("data-bytes", "JSON 正文 72 B"));
    h2.append(el("layer-title", "HTTP/2 · 流 1 的 DATA 帧"), bytes);
    tls.append(h2); tcp.append(tls);
    body.append(tcp);
    cap("流 1 先传 HEADERS，再传 DATA。TLS 记录和 TCP 段都可以跨越内层边界。");
  }

  function utf8() {
    const strip = el("utf8");
    const chunk = (title, values) => {
      const box = el("chunk");
      const bytes = el("byte-row");
      values.forEach(value => bytes.append(el("byte", value)));
      box.append(el("title", title), bytes);
      return box;
    };
    strip.append(chunk("读取 1 · 暂存", ["E6", "9F"]), chunk("读取 2 · 补齐", ["A5"]), el("glyph", "查"));
    const event = el("event");
    event.append(el("title", "SSE 解析器"), el("literal", "data: …查…"), el("blank", "空行"), el("event-done", "交付事件"));
    body.append(strip,event);
    cap("解码器等到 A5 才输出这个字。SSE 解析器继续读到空行，才把完整事件交给会话。");
  }

  function checklist(items) {
    const flow = el("stations");
    items.forEach(([title, detail], i) => {
      const station = el("station");
      station.style.setProperty("--jt-delay", (.2 + i * .35) + "s");
      station.append(el("station-heading", title), el("station-text", detail));
      flow.append(station);
    });
    body.append(flow);
  }

  function pipes(connected) {
    const headers = el("pipe-row");
    headers.classList.add("jt-pipe-head");
    [connected ? "子进程描述符" : "预留的写端", "内核管道", "父执行器读端"].forEach(s => headers.append(el("pipe-cell",s)));
    body.append(headers);
    for (const [fd, stream, label] of [["1","stdout","读标准输出"],["2","stderr","读标准错误"]]) {
      const row = el("pipe-row");
      const pipe = el("pipe");
      pipe.append(el("pipe-name", stream), arrow());
      row.append(el("fd", connected ? "fd " + fd : stream + " 写端"), pipe, el("sink", label));
      body.append(row);
    }
    cap(connected ? "启动后，rg 的 fd 1 和 fd 2 分别连到两个写端。父执行器保留读端，关掉多余写端。" :
      "先建好两对端点，启动时再把写端接给子进程。每条管道都有独立的缓冲区。");
  }

  function cache() {
    const start = el("cache-entry", "read() 读取文件内容");
    const branches = el("branches");
    const hit = el("branch"), miss = el("branch");
    hit.append(el("branch-heading","页缓存命中"),el("branch-step","内存中已有文件页"),el("branch-end","复制到读缓冲区"));
    miss.append(el("branch-heading","页缓存未命中"),el("branch-step","向存储设备请求数据"),el("branch-step","填入页缓存"),el("branch-end","复制到读缓冲区"));
    branches.append(hit, miss); body.append(start, branches);
    cap("同一个普通缓冲读取可以走两条路。命中页缓存时，读取直接从内存完成。");
  }

  function endOfFile() {
    const results = el("branches");
    const log = el("branch"), process = el("branch");
    log.append(el("branch-heading","输出这一路"),el("branch-step","相关写端全部关闭"),el("branch-step","管道缓存已经读空"),el("branch-end","read() 返回 0 · EOF"));
    process.append(el("branch-heading","进程这一路"),el("branch-step","直接子进程已经退出"),el("branch-step","父进程读取退出状态"),el("branch-end","waitpid() 报告结果"));
    results.append(log,process); body.append(results);
    cap(step.id === "reap" ? "rg 的退出状态分别为命中 0、未命中 1、错误 2。本次成功回执同时收到了 58 B 正文和退出码 0。" :
      "成功查找读到了 58 B 正文。若后台进程还开着写端，直接子进程退出后，父进程仍可能在等 EOF。");
  }

  function fallback() {
    transfer(unit(step.actor, step.before, "terminal"), unit(step.next, step.after), "交接");
  }

  function dataGrid(headings, rows) {
    const table = el("registers", undefined, "table");
    const head = el("reg-head", undefined, "tr");
    headings.forEach(label => head.append(el("reg-label", label, "th")));
    const group = el("reg-group", undefined, "thead");
    group.append(head);
    const entries = el("reg-group", undefined, "tbody");
    rows.forEach((values, index) => {
      const row = el("reg-row", undefined, "tr");
      row.style.setProperty("--jt-delay", (index * .15) + "s");
      values.forEach(value => row.append(el("reg-value", value, "td")));
      entries.append(row);
    });
    table.append(group, entries);
    body.append(table);
  }

  function addBits() {
    const a = 730, b = 40;
    const math = el("bit-math");
    for (const [label, number] of [["730",a],["+ 40",b],["= 770",a + b]]) {
      const row = el("bit-word");
      row.append(el("bit-label",label));
      (number & 0xff).toString(2).padStart(8,"0").split("").forEach((bit,index) => {
        const cell = el("bit", bit);
        cell.dataset.set = bit;
        cell.style.setProperty("--jt-delay", (index < 4 ? .85 : .25) + "s");
        row.append(cell);
      });
      math.append(row);
    }
    body.append(math);
    cap("只放大低八位。十六进制 DA 加 28，个位 A + 8 写 2 进 1，高位 D + 2 + 1 写 0 再进 1。完整结果 0302₁₆，即零点后 770 分钟，也就是 12:50。");
  }

  function timing() {
    const grid = el("timing");
    grid.append(el("tick-head","信号"));
    ["初态","建立","上升沿","保持后"].forEach(v => grid.append(el("tick-head",v)));
    for (const [name, values] of [["CLK",[0,0,1,1]],["输入 D",[0,1,1,0]],["输出 Q",[0,0,1,1]]]) {
      grid.append(el("tick-name",name));
      values.forEach((n,i) => {
        const sample = el("tick-bit",n);
        sample.dataset.level = String(n);
        if (i === 2) sample.classList.add("jt-at-edge");
        if (i && values[i - 1] !== n) sample.classList.add("jt-signal-edge");
        grid.append(sample);
      });
    }
    body.append(grid);
    cap("0302₁₆ 的第 1 位为 1（从位 0 起数）。满足建立和保持时间后，Q 在上升沿之后跟随 D。再改 D，Q 仍保存 1。");
  }

  function cpu() {
    switch (step.id) {
      case "rename":
        dataGrid(["指令", "读", "新物理结果"], [["加载 730", "[RDI]", "P7"], ["加载 40", "[RDI+4]", "P9"], ["加法", "P7 与 P9", "P12"]]);
        cap("调度器可以分别推进两条就绪的加载。两份输入都到齐后，加法才能产生 P12。");
        break;
      case "cache-path":
        dataGrid(["依次尝试", "命中或取得数据", "未命中时"], [["L1D", "交付 730 和 40", "查 L2"], ["L2", "返回缓存行", "查 LLC"], ["LLC", "返回缓存行", "访问 DRAM"], ["DRAM", "读回所需缓存行", "完成加载"]]);
        cap("示例中两个 4 B 输入落在同一条 64 B 缓存行。命中处即可返回数据，较远的层级只在需要时参与。");
        break;
      case "alu-carry": addBits(); break;
      case "clock-edge": timing(); break;
      case "retire":
        dataGrid(["抵达分钟", "与 780 分钟比较", "JA 的结果"], [["779 · 12:59", "ZF=0，CF=1", "不跳，提前到"], ["780 · 13:00", "ZF=1，CF=0", "不跳，刚好到"], ["781 · 13:01", "ZF=0，CF=0", "跳到迟到分支"]]);
        cap("本次估算 770 分钟，早到 10 分钟。即使刚好在 13:00 到，ZF=1，JA 也不会跳到迟到分支。");
        break;
      default: fallback();
    }
  }

  function warp(masked) {
    body.append(el("title", masked ? "一条算术指令 · 32 条 lane 中 4 条有效" : "一个 block → 一个 SM 上的一个 warp"));
    const lanes = el("warp");
    for (let n = 0; n < 32; n++) {
      const lane = el("lane", n);
      lane.dataset.active = String(!masked || n < 4);
      lane.style.setProperty("--jt-delay", (n % 8 * .05) + "s");
      lanes.append(lane);
    }
    body.append(lanes);
    cap(masked ? "着色的 lane 0–3 用各自的寄存器运算。浅色 lane 这条指令不写乘积。" :
      "方格内是线程在该 warp 内的编号 0–31。这个教学 grid 只启动一个 32 线程块。");
  }

  function memoryLane() {
    const bus = el("memory-strip");
    ["A","A+4","A+8","A+12"].forEach((address,i) => {
      const cell = el("mem-col");
      cell.style.setProperty("--jt-delay", i*.12 + "s");
      cell.append(el("mem-lane","lane "+i), el("mem-pointer","↓"), el("mem-addr",address), el("mem-val",[1,1,1,-1][i]));
      bus.append(cell);
    });
    body.append(el("title", "四条 lane 各请求一个 FP32 值"), bus);
    cap("四个地址连续覆盖 16 B 有效数据。同一 warp 的请求可以合并，实际事务数量还取决于对齐、粒度和缓存。");
  }

  function mma() {
    const strip = el("matrix-strip");
    const items = [["A","16 × 16"],["B","16 × 8"],["C","16 × 8"],["D","16 × 8"]];
    items.forEach(([name,dimensions],i) => {
      if (i) strip.append(el("math-symbol",["", "×", "+", "="][i]));
      const matrix = el("matrix-card");
      matrix.dataset.matrix = name;
      matrix.append(el("matrix-label", name), el("matrix-grid"), el("matrix-size",dimensions));
      strip.append(matrix);
    });
    body.append(el("title", "矩阵块对照 · m16n8k16"), strip);
    cap("矩阵块按协作线程分片，计算 D=A×B+C。这是相应设备支持的另一条计算路径，前面的四个标量乘积已经由普通浮点管线算完。");
  }

  function attentionWeights(weighted) {
    const side = Math.exp(-2 / Math.sqrt(2));
    const denom = 1 + side;
    const titleWeight = 1 / denom, noteWeight = side / denom;
    if (weighted) {
      dataGrid(["来源", "权重 × V", "两维贡献"], [
        ["3 岁孩子", titleWeight.toFixed(4)+" × [4,0]", "["+(4*titleWeight).toFixed(4)+", 0]"],
        ["午休", noteWeight.toFixed(4)+" × [0,4]", "[0, "+(4*noteWeight).toFixed(4)+"]"],
        ["向量相加", "逐维累加", "["+(4*titleWeight).toFixed(4)+", "+(4*noteWeight).toFixed(4)+"]"]
      ]);
      cap("输出两个分量之和为 4。它们是这一个查询位置的新表示。");
    } else {
      const bars = el("attention");
      for (const [label,w] of [["3 岁孩子",titleWeight],["午休",noteWeight]]) {
        const meter = el("meter");
        const fill = el("meter-fill");
        fill.style.width = (w*100)+"%";
        meter.append(fill);
        bars.append(el("meter-label",label),meter,el("meter-value",(w*100).toFixed(2)+"%"));
      }
      body.append(el("title","指数归约求和，再共用分母"), el("reduction","1 + "+side.toFixed(7)+" ≈ "+denom.toFixed(7)), bars);
      cap("两个分子分别除以同一个和，得到的注意力权重相加为 1。");
    }
  }

  function gpu() {
    switch (step.id) {
      case "dispatch": warp(false); break;
      case "issue": warp(true); break;
      case "coalesce": memoryLane(); break;
      case "fma":
        dataGrid(["lane","归属","FMA(a,b,0)","寄存器结果"],[["0","3 岁孩子","1×1+0","1"],["1","3 岁孩子","1×1+0","1"],["2","午休","1×1+0","1"],["3","午休","1×(−1)+0","−1"]]);
        cap("同一行的两个部分积相加。“3 岁孩子”得到 1+1=2，“午休”得到 1+(−1)=0。");
        break;
      case "mma": mma(); break;
      case "reduce":
        checklist([["点积","3 岁孩子 2、午休 0"],["按维度缩放","[2,0] ÷ √2"],["归约最大值","max(√2,0)=√2"],["逐项减去它","[0,−√2]"]]);
        break;
      case "softmax": attentionWeights(false); break;
      case "weighted": attentionWeights(true); break;
      case "cache":
        dataGrid(["位置", "保留的 K", "保留的 V"],[["旧位置 1","2×4 B","2×4 B"],["旧位置 2","2×4 B","2×4 B"],["新位置 3","新增 8 B","新增 8 B"]]);
        cap("单层单头教学示例中，旧位置共 32 B。第三个位置追加 16 B，合计 48 B。");
        break;
      default: fallback();
    }
  }

  if (kind === "http") {
    switch (step.id) {
      case "url":
        checklist([["方案", "https"], ["主机", "api.course.example"], ["路径", "/v1/turns"]]);
        cap("浏览器连向该主机的 443 端口，请求路径是 /v1/turns。");
        break;
      case "tcp":
        telegrams(["客户端 · 51024", "服务端 · 443"], [[false,"① SYN　seq=1000"], [true,"② SYN + ACK　seq=7000　ack=1001"], [false,"③ ACK　ack=7001"]]);
        cap("沿箭头读发送方向。ack 给出下一次期望收到的序号。");
        break;
      case "tls":
        telegrams(["浏览器", "TLS 端点"], [[false,"ClientHello · 密钥份额及候选协议"], [true,"服务端握手 · 选择 h2，提供身份证明"], [false,"校验身份后发送 Finished"]]);
        cap("TLS 1.3 完整握手成功后，HTTP/2 的应用数据开始加密传输。");
        break;
      case "headers":
        transfer(unit("HEADERS · 流 1", step.before, "terminal"),unit("DATA · 同一条流", step.after),"再发");
        break;
      case "frames": layers(); break;
      case "ingress":
        checklist([["网卡", "收到发往 192.0.2.24:443 的包"], ["DMA → 内存", "接收数据进入内存"], ["NAPI / TCP", "处理数据包，按序号重组"], ["socket", "可读的连续密文字节"]]);
        break;
      case "sse": utf8(); break;
      case "turn-2":
        telegrams(["会话运行时", "模型服务"], [[true,"流 1 已交回工具提议 c1"],[false,"流 3 · POST　送回 c1 的第 36 行"],[true,"流 3 将接收最终答复"]]);
        cap("两次请求共用已建立的 h2 连接。c1 配对工具结果，流编号区分两次 HTTP 请求。");
        break;
      case "pixels":
        checklist([["DOM", "第 36 行"], ["布局与绘制", "确定文字位置和绘制指令"], ["栅格化", "生成像素图块"], ["合成显示", "屏幕呈现「第 36 行」"]]);
        break;
      default: fallback();
    }
  } else if (kind === "linux") {
    switch (step.id) {
      case "argv": {
        const args = el("args");
        ["rg", "-n", "-m", "1", "-F", "--", "## 从你敲的命令", "lectures/w24-theory.md"].forEach(s => args.append(el("arg", s)));
        body.append(el("title", "argv · 每格一个参数"), args);
        cap("即使包含空格，整段查找模式也只占 argv 中的一个元素。");
        break;
      }
      case "pipes": case "stdio": pipes(step.id === "stdio"); break;
      case "path":
        checklist([["工作目录", "资料包根目录"], ["子目录", "lectures/"], ["源文件", "w24-theory.md"], ["打开成功", "返回只读 fd"]]);
        break;
      case "scan":
        checklist([["扫描", "匹配到目标标题"], ["计数", "标题前 35 个 LF"], ["加上第一行", "35 + 1"], ["返回行号", "36"]]);
        break;
      case "emit":
        checklist([["行号与冒号", "36: · 3 B"], ["标题", "UTF-8 · 54 B"], ["换行 LF", "0A · 1 B"], ["写入 fd 1", "合计 58 B"]]);
        break;
      case "cache": cache(); break;
      case "drain": case "reap": endOfFile(); break;
      case "cancel":
        checklist([["发送信号", "目标是本任务进程组"], ["核对进程", "组内工作者已停止？"], ["核对输出", "读端已到 EOF？"], ["核对状态", "直接子进程已回收？"]]);
        break;
      default: fallback();
    }
  } else if (kind === "cpu") cpu();
  else if (kind === "gpu") gpu();
  else fallback();
  figure.append(body);
  container.replaceChildren(figure);
}
