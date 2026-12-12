/* The chapter IDs connect the overview to the existing weekly lessons. */
const journeyChapters = {
  input: "接收任务", network: "发出请求", model: "生成提议", find: "查讲义",
  test: "跑自测", repair: "循环修复", approve: "申请写回", deliver: "交付"
};

// Each week has a place to pause, including the work done before inference.
const journeyWeeks = [
  [1, "input", "Python 工程基础", "一轮输入要接到怎样的回复", "发出第一个问题后，服务可能回复文字，也可能交回空候选。在第 1 周给客户端三种回复，看它把哪一种交给下一步。"],
  [2, "model", "数学基础", "推理时的点积", "模型替「出处」挑上下文时要给候选打分。先算两项乘积之和，再交换两列，看看信息怎样对错了位置。"],
  [3, "model", "机器学习", "请求到来前 · 训练", "模型的权重早已学好。回到训练时刻，让一个预测偏大一点，算一次梯度更新，看下一次偏差有多大。"],
  [4, "model", "自动微分", "请求到来前 · 训练", "同一个权重走过两条计算路径。动手漏掉其中一条，用数值差分找出反向传播少算的影响。"],
  [5, "model", "神经网络", "请求到来前 · 学到的表示", "工具提议背后的网络能组合多个条件。先用两个开关做 XOR，看隐藏层怎样处理一条直线分不开的四个样本。"],
  [6, "model", "Attention", "生成时看哪段前文", "生成工具名时，当前位置能看见前面的需求。手动抬高未来位置的分数和数值，检查因果掩码能否挡住它。"],
  [7, "model", "Transformer", "一个 token 穿过一层", "把「查」所在位置的一行向量留在纸上，追踪注意力和前馈两次更新。看每条残差把哪一份旧值加回来。"],
  [8, "model", "Tokenizer", "请求从字节变成 token", "屏幕上的三个汉字可能被分作不同数量的 token。试一次相邻对合并，再解码回原句，核对标点有没有丢。"],
  [9, "model", "Mini GPT", "工具参数怎样逐个生成", "模型先写出工具名，再逐步生成参数。换掉前缀的最后一个符号，用讲义里的计数模型算下一符号的分布。"],
  [10, "model", "现代 LLM 架构零件", "一次推理经过哪些计算", "同一行激活送入不同的归一化会得到不同结果。试常量向量，再区分一层拥有的专家数和这个 token 实际用的专家数。"],
  [11, "model", "数据与预训练", "请求到来前 · 训练材料", "模型能写出像样的引用格式，仍需要本次查到的真实行号。检查重复样本会怎样让训练前的评估虚高。"],
  [12, "model", "微调", "请求到来前 · 学会任务格式", "怎样让已有模型学会按工具格式回答？算一遍低秩更新的参数量，指认推理时沿用的基础权重。"],
  [13, "model", "对齐", "请求到来前 · 回答偏好", "比较「已找到」和附证据的回答，自己调一对偏好分差。上线后，出处仍须通过文件结果核对。"],
  [14, "model", "推理优化", "权重怎样装进内存", "服务要先读出权重才能做乘法。把同一组数用两种刻度打包，算出省下的字节和多出来的误差。"],
  [15, "model", "推理框架", "续写工具参数", "字符还在往外出时，模型能复用旧前缀的 K、V。把新旧位置数开，算这段续写省了哪些重算和占了多少缓存。"],
  [16, "network", "模型服务", "回复传到一半怎么办", "对比首个事件前超时和参数只到一半。改总时限，观察客户端何时重试，以及为什么残缺调用只能丢弃。"],
  [17, "model", "结构化输出", "工具参数齐全了吗", "即使解析出一个 JSON 对象，也可能漏掉 query。把缺字段、错类型、合法空结果分别送进校验。"],
  [18, "find", "RAG", "为答案取回原文", "一次检索要交回可引用的原文片段。把标题关键词换掉，区分能在源文件定位的结果和应该请求补充资料的情况。"],
  [19, "find", "检索评估", "候选在哪一步丢了", "如果真正的小节在候选的第 3 位，只保留前 2 条会怎样？先查候选召回，再查排序，定位证据从哪里消失。"],
  [20, "repair", "Agent Loop", "测试失败后回到模型", "让失败断言成为下一轮输入，沿同一个任务编号追到新提议。把可用次数减到零，看循环在哪一步停下。"],
  [21, "approve", "Agent Runtime", "给谁哪一种权限", "在练习副本读写和修改正式版本需要不同许可。改角色、参数和剩余预算，找到这次请求最先停在哪项检查。"],
  [22, "find", "MCP", "工具如果来自 MCP 服务", "把本例的本地查询换成一个 MCP 工具。顺着初始化、工具发现、调用和同编号响应，找出标题第一次出现在哪条消息。"],
  [23, "test", "Coding Agent", "补丁该用什么证明", "第一版能找到标题，却把真实行号报小了 1。用正例、空查询和缺少出处三条断言，检查改动有没有损坏原先通过的用例。"],
  [24, "find", "Sandbox 与 Linux 进程", "从工具到文件再返回", "从一次 rg 查找追到工作目录、文件描述符、数据和退出状态。再取消一个有后台子进程的任务，分别观察进程与管道。"],
  [25, "repair", "Harness", "同一个失败怎样触发纠错", "保持错误、输入和模型不变，比较立即停止与带失败记录再试一次。读两条轨迹分岔的位置和各自代价。"],
  [26, "repair", "Orchestration", "从哪个检查点恢复", "模拟取证完成后中断。画出查询、打补丁、复测、写回的依赖，指出恢复时哪些成果还可复用。"],
  [27, "test", "Evaluation", "逐例比较改前改后", "第一轮有一条行号断言失败。把相同用例排成两列，逐项检查谁变好了、谁可能退步。"],
  [28, "test", "模型评估与红队", "核对主张与出处", "「找到这一节」和「它在第几行」可以分开查。故意换掉一个引用，看看事实核查与出处核查各抓到什么。"],
  [29, "network", "Production AI", "重试与重复工作的成本", "首个响应超时，再试一次会多花一笔成本。保留同一任务编号并逐次记账，比较降级与停止的条件。"],
  [30, "deliver", "综合项目", "能否交给学员", "拿出处、测试、授权和最终版本逐项验收。把同样的方法放进学习路线助手，演示缺一份资料时怎样暂停并恢复。"]
];

const journeyZoom = {
  input: {
    title: "点「发送」时，离开输入框的是什么？",
    steps: ["键盘事件更新编辑框。听写路径先采样声音，识别出文本，再让你核对「第 24 周」。",
      "确认后，会话把文字与此前的消息、可用工具整理为请求。正文里的一个「查」在 UTF-8 中占三个字节。",
      "语音听写和直接传音频是两条不同路径。前导片可以分别播放，观察两条路最后怎样来到同一个权限检查。"],
    links: [["看文字与语音前导片", "message-to-action.html"], ["UTF-8 编码规范", "https://encoding.spec.whatwg.org/"]]
  },
  network: {
    title: "同一句话，网卡和服务端分别看到什么？",
    steps: ["这里选一次新建的 HTTPS / HTTP/2 连接。DNS 取得地址，TCP 建连，TLS 协商密钥。已有连接时可以复用。",
      "HTTP/2 的帧经过 TLS 加密，密文由 TCP 传输。网卡收包后，Linux 驱动可用中断通知内核，再由 NAPI 轮询处理一批包。",
      "接收端重组有序字节，TLS 端点解密，服务读出请求。一个应用事件可能跨越多个包，半截参数还不能交给工具。"],
    links: [["HTTP/2 标准", "https://datatracker.ietf.org/doc/html/rfc9113"], ["TLS 1.3", "https://www.ietf.org/rfc/rfc8446.html"], ["Linux 收包与 NAPI", "https://docs.kernel.org/networking/napi.html"]]
  },
  model: {
    title: "模型怎样从「附出处」走到一次查找提议？",
    steps: ["分词器把请求切成 token ID，模型查嵌入表得到向量。试着把「查」编码成字节，对比第 8 周的 token 边界。",
      "注意力为已有上下文计算权重，前馈网络再变换每个位置的表示。推理硬件执行矩阵乘加，权重、激活与缓存占用内存带宽。",
      "模型逐 token 产生工具名和参数。会话等调用结束并校验字段，才把参数交给执行器。第 3–5、11–13 周解释这组权重在请求到来前怎样学成。"],
    links: [["Transformer 原论文", "https://arxiv.org/abs/1706.03762"], ["KV 缓存与推理服务", "https://arxiv.org/abs/2309.06180"]]
  },
  find: {
    title: "是谁第一次知道小节在哪一行？",
    steps: ["执行器解析目标路径并检查读取权限。在配套实录里，它把参数交给 rg 进程，内核按进程的工作目录解析文件名。",
      "内核可直接从页缓存提供内容。需要的数据尚未驻留时，文件系统才需要向存储设备取回相应数据。",
      "查找程序扫描换行并匹配标题，把行号与原文写进标准输出。父进程收取输出和退出状态后，模型才有可核对的出处。"],
    links: [["播放真实查找", "linux-path-preview.html"], ["自己查一行", "#source-lab"], ["看行号的一位怎样锁存", "#clock-lab"], ["Linux 虚拟文件系统", "https://docs.kernel.org/filesystems/vfs.html"]]
  },
  test: {
    title: "只看「程序跑完了」，会漏掉什么？",
    steps: ["第一次实现返回数组下标。断言按读者拿到的行号去原文件查，比较那一行和回答引用的标题。",
      "另外两条断言分别给空关键词和不存在的标题。空输入应要求补充，找不到应返回空结果，两者都不能附上猜出来的出处。",
      "实际 Linux 测试进程还会留下 stdout、stderr 和退出状态。若中途取消，组内进程退出与管道读到 EOF 需要分别核对。"],
    links: [["在讲义里核对", "#source-lab"], ["运行进程与取消实验", "index.html#week-24-practice"], ["Linux 管道", "https://man7.org/linux/man-pages/man7/pipe.7.html"]]
  },
  repair: {
    title: "下一轮拿到什么，它又凭什么能停？",
    steps: ["会话把同一用例的期望与实际值附到工具结果上。保留这对数值，才能把修复落在引用换算处。",
      "模型提议把数组位置加一。执行器只更新副本，再让完全相同的三条断言跑一遍，保留逐例结果。",
      "Harness 对照测试结果与剩余尝试次数。通过才能申请写回。若用尽次数，带着最后一个失败用例停下。"],
    links: [["比较两种纠错规则", "index.html#week-25-demo"], ["检查恢复顺序", "index.html#week-26-demo"]]
  },
  approve: {
    title: "自测已经通过，谁决定能不能写回？",
    steps: ["测试进程有权读练习资料，并在副本里改动。正式版本是另一个目标，执行器在提交前重新检查动作和路径。",
      "审核让你看到写到哪里、用哪一版补丁、会改变什么。一次放行只覆盖这次请求。许可之后仍须检查底层文件操作的结果。",
      "文件系统执行时还会检查进程身份与目录权限。即使人点了同意，也要拿到写入回执，才能告诉用户「已写回」。"],
    links: [["切换读取与写入", "message-to-action.html"], ["改变角色和预算", "index.html#week-21-demo"]]
  },
  deliver: {
    title: "回执里的字，怎样成为你看见的像素？",
    steps: ["执行器报告目标版本和写入结果，会话把它跟原调用配对。回执丢失时，先读取版本核对该动作是否已经生效。",
      "客户端收到最终结果后更新 DOM。Chromium 按需计算样式、布局和绘制指令，栅格化把内容变成图块，合成器组合画面。",
      "显示设备刷新后，你才能看见附行号的答复。下面的时钟实验再把一次状态变化缩小到一个寄存器位。"],
    links: [["Chromium 渲染流水线", "https://developer.chrome.com/docs/chromium/renderingng-architecture"], ["动手推进一个时钟沿", "#clock-lab"]]
  }
};

function lookupSection(source, query, corrected = true) {
  const word = query.trim();
  if (!word) return {status: "empty"};
  const index = source.lines.findIndex(line => line.startsWith("## ") && line.includes(word));
  if (index < 0) return {status: "missing"};
  return {status: "hit", path: source.path, line: corrected ? index + 1 : index, heading: source.lines[index]};
}

function checkCitations(source, word, corrected) {
  const hit = lookupSection(source, word, corrected);
  const checks = [
    ["引用能回到原行", hit.path === source.path && source.lines[hit.line - 1] === hit.heading && hit.status === "hit"],
    ["空关键词要求补充", lookupSection(source, "  ", corrected).status === "empty"],
    ["缺少标题时返回空结果", lookupSection(source, "本讲义没有这个标题xyz", corrected).status === "missing"]
  ];
  return {hit, checks, score: checks.filter(([, passed]) => passed).length + "/" + checks.length};
}

function makeJourney(source, input, condition, material, approval) {
  const word = "从你敲的命令";
  const first = checkCitations(source, word, false);
  const repaired = checkCitations(source, word, condition !== "budget");
  const reference = lookupSection(source, word);
  const citation = reference.path + ":" + reference.line;
  const text = "查第 24 周讲义，回答附出处。";
  const bytes = n => Array.from(new TextEncoder().encode(n), b => b.toString(16).padStart(2, "0")).join(" ");
  const report = r => r.checks.map(([name, passed]) => (passed ? "✓ " : "× ") + name).join("    ");
  const frames = [];
  function add(chapter, id, from, to, title, copy, label, payload, state = {}) {
    frames.push({chapter, id, from, to, title, copy, label, payload, ...state});
  }
  add("input", "request", 0, 1, input === "voice" ? "你先说出要查的讲义" : "你把验收条件写进任务",
    input === "voice" ? "麦克风把声压变化采样成数字，这条听写路径先生成文字。你可以在发送前校对「第 24 周」。" :
    "会话收到目标和两项约束。给出出处才算答对，通过测试以后还要单独征得写回许可。",
    input === "voice" ? "预设语音片段 · 离线示意" : "用户消息", text + "\n先在副本测试，通过后问我再写回。");
  if (input === "voice") {
    add("input", "dictation", 0, 1, "你确认听写稿，再按发送", "从这一步起，请求里装的是确认后的文字。下一步与键盘输入走相同的连接。",
      "听写稿", text);
  }
  add("network", "wire", 1, 2, "把同一句话交给模型服务", "客户端把上下文和工具说明编码进请求。观察「查」变成字节，接收端按同一编码还原文字。",
    "请求正文 · UTF-8 局部", "查  →  " + bytes("查") + "  →  查\n本例沿 HTTPS / HTTP/2 传输");
  if (condition === "network") {
    add("network", "retry", 1, 2, "首个响应超时，保留原任务再试一次",
      "客户端看不见服务端是否已经计算。此时没有收到完整工具调用，文件执行次数仍为零。记录第一次开销，在时限内重发推理请求。",
      "请求尝试", "任务 24 · 请求 1 超时 → 请求 2\n工具执行 0 次");
  }
  add("model", "compute", 2, 2, "把文本变成模型能计算的向量", "服务把输入切成 token，读取嵌入和权重，在推理设备上做矩阵乘加。用下方的两行向量换一次查询，观察注意力怎样从标题转向旁注。",
    "一次推理 · 教学算例", "查询 [1, 1]   标题键 [1, 1]   旁注键 [1, −1]\n点积 2 和 0 → 缩放 → softmax");
  add("model", "inference", 2, 1, "从请求逐步生成一条工具调用",
    "服务用已经训练好的权重处理 token，续写工具名和参数。此刻模型手里只有任务和工具说明，还需要去文件里找行号。",
    "模型提议 · 调用 1", condition === "stream" ? '{"tool":"查讲义","query":"从你敲' :
      condition === "schema" ? '{"tool":"查讲义","week":24}' :
      JSON.stringify({tool: "查讲义", week: 24, query: condition === "material" ? "命令漫游记" : word}));
  if (condition === "stream" || condition === "schema") {
    const interrupted = condition === "stream";
    add("model", "bad-call", 1, 2, interrupted ? "参数只到一半，丢弃这次未完成的提议" : "参数少了 query，请模型补齐",
      interrupted ? "流已断开，会话尚未收到完整调用。它保留原任务，重新请求一条完整提议。没有任何文件操作需要重放。" :
      "JSON 能解析，查找工具却需要一个非空的 query。会话把缺少的字段报给模型，此轮跳过执行。",
      "校验结果", (interrupted ? "未收到调用结束事件" : "缺少必填字段 query") + "\n已执行的文件调用 0 次");
    add("model", "new-call", 2, 1, "新提议带齐了参数", "会话等这条新调用完整后，才把它交给执行器。",
      "模型提议 · 调用 2", JSON.stringify({tool: "查讲义", week: 24, query: word}));
  }
  add("find", "dispatch", 1, 3, "执行器接过只读查找", "会话给出讲义路径和关键词。执行器核对允许的操作与目录，再把查找交给工具。",
    "只读参数", source.path + "\n关键词  " + (condition === "material" ? "命令漫游记" : word));
  if (condition === "material") {
    add("find", "missing", 4, 1, "没有匹配的标题，暂停取证", "查找正常结束，结果为空。你可以补上讲义里的关键词，让任务从这里继续。",
      "查询回执", "命令漫游记 → 匹配 0 条\n检查点 · 已读第 24 周，尚无可引用行", {gate: "material"});
    if (!material) return frames;
    if (material === "stop") {
      add("find", "no-evidence", 1, 0, "任务停在等资料", "这次没有可引用的讲义行。交付记录保留缺失条件，正式版本保持原版。",
        "停止原因", "需要可定位的标题或关键词\n写回次数 0");
      return frames;
    }
    add("find", "resume", 0, 3, "你补上关键词，从查讲义继续", "用户提供了讲义里的原措辞。复用现有任务与文件，只重跑这次查询。",
      "补充资料", "命令漫游记 → " + word);
  }
  add("find", "open", 3, 4, "子进程沿路径打开讲义", "在配套实录里，执行器把 rg 和参数分开交给操作系统。子进程按工作目录找到文件，读取内容，逐行匹配标题。",
    "执行器参数 → 子进程", 'rg -n -m 1 -F -- "## ' + word + '" ' + source.path);
  const stdout = reference.line + ":" + reference.heading + "\n";
  add("find", "source", 4, 3, "文件里第一次出现了行号", "把这行原文留作测试依据。配套实录里能看到查找进程把结果写入管道，执行器在读取输出后还核对了退出码。",
    "rg 输出格式 · " + new TextEncoder().encode(stdout).length + " 字节，含换行", stdout, {evidence: "第 " + reference.line + " 行"});
  add("test", "draft", 2, 3, "先在副本做出第一版", "数组从位置 0 开始。第一版把匹配位置原样交给读者，看起来只差一个小数值。",
    "副本 v1 · 返回的引用", "line = index\n" + source.path + ":" + first.hit.line);
  if (condition === "cancel") {
    add("test", "cancel", 0, 3, "你在测试运行时按了停止", "这个 Linux 示例让测试及其普通子进程留在任务进程组里。执行器向该组发终止信号，收尾输出，再回收直接子进程。",
      "取消过程 · 示意", "收到取消 → 终止本任务进程组 → 收尾 stdout / stderr", {tests: "取消中"});
    add("test", "cancelled", 3, 0, "取消已确认，停在副本", "本分支确认组内任务已经停止，测试没有完整结果。打开第 24 周实践，可自己对照后台进程与管道写端的寿命。",
      "任务结果", "已取消 · 测试无结论\n写回次数 0", {tests: "已取消"});
    return frames;
  }
  add("test", "failed", 3, 1, "自测抓到差了一行", "断言用引用去查原文件。第一版报第 " + first.hit.line + " 行，真正的标题在第 " + reference.line + " 行。其余两条边界用例通过。",
    "浏览器运行的断言 · " + first.score, report(first) + "\n实际 " + first.hit.line + "  /  应为 " + reference.line, {tests: first.score});
  add("repair", "diagnose", 1, 2, "把失败用例送回同一个循环", "会话把输入、期望和实际值发给模型。它能从这对相邻数字追到下标换算，无需重新猜标题。",
    "修复输入", "关键词  " + word + "\n引用下标 " + first.hit.line + " → 用户看到的行号 " + reference.line);
  add("repair", "patch", 2, 3, condition === "budget" ? "这次修改只换了变量名" : "只改引用的行号换算",
    condition === "budget" ? "模型重命名了变量，返回的数值仍是旧下标。留给本次修复的机会已经用掉。" :
    "执行器在副本改动一处，把从零计的数组位置换算为从一计的文件行号。接着运行原来的三条断言。",
    "副本差异", condition === "budget" ? "− line = index\n+ line = position   （position 仍等于 index）" : "− line = index\n+ line = index + 1");
  add("repair", "retest", 3, 1, condition === "budget" ? "次数用完，带着失败用例停止" : "同样三条断言全部通过",
    condition === "budget" ? "引用仍指向错误的行，执行器停止自动修复，并把未通过的用例交给用户。此时没有写回请求。" :
    "再次拿返回的文件和行号定位原文，再查空输入与无匹配。三项都成立，副本达到申请写回的条件。",
    "浏览器重跑的断言 · " + repaired.score, report(repaired) + "\n本轮引用  " + repaired.hit.path + ":" + repaired.hit.line,
    {tests: repaired.score});
  if (condition === "budget") return frames;
  add("approve", "permission", 3, 0, "现在才向你申请写回", "请核对目标和已通过测试的副本。点下面的按钮决定这次演示的结局。",
    "待确认的改动", "讲义查询组件 · 原版 → 已通过测试的副本 v2\n引用改为 index + 1", {gate: "approval"});
  if (!approval) return frames;
  if (approval === "deny") {
    add("approve", "denied", 3, 0, "你拒绝了写回，副本可供查看", "执行器把决定记进回执，正式版本停在原版。上一步可以重新比较两种授权结果。",
      "授权回执", "授权范围  无\n写回次数 0", {write: "原版 · 已拒绝"});
    return frames;
  }
  add("deliver", "write", 3, 4, "按你批准的范围写回一次", "执行器只把这个查询组件的已测版本写入目标。任务有固定的变更编号，收到回执时可以据此核对。",
    "模拟写回事务", "变更 24 · 原版 → v2\n" + (condition === "receipt" ? "提交完成，回执在返回途中丢失" : "回执已到 · 写回 1 次"),
    {write: condition === "receipt" ? "回执待核对" : "v2 · 写回 1 次"});
  if (condition === "receipt") {
    add("deliver", "verify-version", 4, 3, "先读目标版本，找回丢失的回执",
      "执行器查询变更编号和当前版本，发现目标已经包含 v2。它据此恢复交付记录，写回次数仍是一次。",
      "读取后的记录", "目标版本 v2 · 最近变更 24\n写回次数 1", {write: "v2 · 写回 1 次"});
  }
  add("deliver", "paint", 1, 0, "你看见可回查的答案", "客户端收到结果，更新页面并把字画到屏幕。你可以按这条引用打开原文件，也可以用下面的小实验换个关键词再查。",
    "交付回执", citation + "\n" + reference.heading + "  ·  自测 " + repaired.score + "  ·  已授权写回一次");
  return frames;
}
