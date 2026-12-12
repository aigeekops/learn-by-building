/* One family's seven-day Beijing itinerary connects all four close-ups. */
globalThis.CourseTimeline = (() => {
  const firstDelta = "故宫周一通常闭馆。";
  const secondDelta = "把故宫调到周二，再核对全家的午休。";
  const endpoint = "/v1/chat/completions";
  const model = "beijing-demo";
  const callId = "call_hours_1";
  const dateMessage = {role: "system", content: "离线教学行程。待核草稿暂排周一故宫、周二北海。按普通周一核对故宫开放规则，特殊安排需要另查公告。"};
  const userMessage = {role: "user", content: "想带家里人 10 月去北京玩一周，帮我排排行程吧。"};
  const askWho = {role: "assistant", content: "都有谁一起去？"};
  const family = {role: "user", content: "我和爱人、一个 3 岁孩子，还有两位老人，一共五口。"};
  const clarification = {role: "assistant", content: "十月具体哪几天来，准备住哪儿？孩子平时几点睡午觉，我给你们留出回去的时间。"};
  const conditions = {role: "user", content: "2027 年 10 月 17 日到 23 日，住东四附近。每天上午只排一个主要活动，13:00–15:00 回住处午休。"};
  const conversation = [userMessage, askWho, family, clarification, conditions];
  const interruption = [
    {role: "user", content: "等等，尽量少排队。老人和孩子体力有限，想走得舒服一点，来回走的路也要算。"},
    {role: "assistant", content: "好，那我把路上走的也算进去。排队多久你们就想换个地方？平时走多久想歇一歇，一天大概走多少舒服？"},
    {role: "user", content: "预计排队超过 15 分钟就换，每走 20 分钟坐一会儿，一天步行尽量不超过 60 分钟。"}
  ];
  const hoursTool = {type: "function", function: {
    name: "get_opening_hours", description: "按景点和日期，只读查询本地景区开放规则快照。",
    parameters: {type: "object", properties: {
      site: {type: "string", enum: ["故宫"]}, date: {type: "string", enum: ["2027-10-18"]}
    }, required: ["site", "date"], additionalProperties: false}
  }};
  const firstRequest = {model, messages: [dateMessage, ...conversation], tools: [hoursTool], stream: true};
  const requestBody = JSON.stringify(firstRequest);

  // This local teaching gateway emits Chat Completions chunks. Both names and arguments are fragmented here.
  function chatChunk(id, delta, finishReason = null) {
    return {id, object: "chat.completion.chunk", created: 1796256000, model,
      choices: [{index: 0, delta, finish_reason: finishReason}]};
  }
  const fragments = [
    {name: "get_", arguments: '{"site":'},
    {name: "opening_", arguments: '"故宫",'},
    {name: "hours", arguments: '"date":"2027-10-18"}'}
  ];
  const firstReply = "chatcmpl-beijing-1";
  const toolChunks = fragments.map((part, i) => {
    const call = i === 0 ? {index: 0, id: callId, type: "function", function: part} : {index: 0, function: part};
    return chatChunk(firstReply, i === 0 ? {role: "assistant", tool_calls: [call]} : {tool_calls: [call]});
  });
  const toolFinish = chatChunk(firstReply, {}, "tool_calls");
  const callsByIndex = new Map();
  for (const chunk of toolChunks) {
    const choice = chunk.choices[0];
    for (const part of choice.delta.tool_calls) {
      const key = `${choice.index}/${part.index}`;
      if (!callsByIndex.has(key)) callsByIndex.set(key, {id: part.id, type: part.type, function: {name: "", arguments: ""}});
      const call = callsByIndex.get(key);
      call.function.name += part.function.name;
      call.function.arguments += part.function.arguments;
    }
  }
  const completedCall = callsByIndex.get("0/0");
  const assistantCall = {role: "assistant", content: null, tool_calls: [completedCall]};
  const argsText = completedCall.function.arguments;

  const heading = "故宫通常周一闭馆，法定节假日除外。";
  // This separate, local read sits between the two model API requests.
  function requestOpeningSnapshot(call, finishReason) {
    if (finishReason !== "tool_calls" || call.type !== "function" || call.function.name !== hoursTool.function.name) {
      throw new Error("收到完整调用且匹配只读权限后，才能查询景区快照。");
    }
    const args = JSON.parse(call.function.arguments);
    const schema = hoursTool.function.parameters;
    if (!args || typeof args !== "object" || Array.isArray(args) ||
        Object.keys(args).some(key => !schema.required.includes(key)) ||
        !schema.required.every(key => schema.properties[key].enum.includes(args[key]))) {
      throw new Error("景点与日期须符合本地教学快照的查询范围。");
    }
    const request = {method: "GET", url: "https://sights.example/opening-hours?site=" + encodeURIComponent(args.site) + "&date=" + args.date};
    const response = {site: args.site, date: args.date, status: "closed", rule: heading, source: "beijing-sources.html#hours"};
    return {request, response};
  }
  const siteExchange = requestOpeningSnapshot(completedCall, toolFinish.choices[0].finish_reason);
  const toolOutput = siteExchange.response;
  const toolMessage = {role: "tool", tool_call_id: completedCall.id, content: JSON.stringify(toolOutput)};
  const secondRequest = {...firstRequest, messages: [...firstRequest.messages, assistantCall, toolMessage], tool_choice: "none"};
  const secondBody = JSON.stringify(secondRequest);
  const returnChunk = chatChunk("chatcmpl-beijing-2", {content: firstDelta});
  const secondChunk = chatChunk("chatcmpl-beijing-2", {content: secondDelta});
  const draftFinish = chatChunk("chatcmpl-beijing-2", {}, "stop");
  const eventLine = "data: " + JSON.stringify(returnChunk);
  // Each percent escape represents one UTF-8 byte. Raw characters left by encodeURIComponent are ASCII.
  function utf8Bytes(text) { return encodeURIComponent(text).replace(/%[0-9A-F]{2}/g, "x").length; }
  const requestBytes = utf8Bytes(requestBody);
  const secondBytes = utf8Bytes(secondBody);
  const path = "design/learning-workbench/labs/beijing-opening.txt";
  const pattern = "周一闭馆";
  const command = "rg -n -m 1 '" + pattern + "' " + path;
  const stdout = "1:" + heading;
  const headingBytes = utf8Bytes(heading);
  const outBytes = utf8Bytes(stdout + "\n");

  function flow(rows, caption, kind = "flow") { return {kind, rows, caption}; }
  function adapt(lesson, changes) {
    return lesson.steps.map(step => ({...step, ...changes[step.id]}));
  }

  const functionSteps = [
    {
      id: "tool-fragments", actor: "模型服务", next: "会话缓冲区", title: "首轮返回的是查故宫开放规则的提议",
      explanation: "流 1 的前两条 SSE 消息各携带一个 choices[0].delta.tool_calls[0]。第一条给出 id 与函数名的开头，第二条继续同一位置。每条 SSE 消息用空行分隔；网络分包另有自己的边界。",
      object: "两条工具增量", before: "choice 0 · 尚无工具调用", after: JSON.stringify(toolChunks[0]) + "\n" + JSON.stringify(toolChunks[1]),
      inspect: "按 choice 的 index 与工具自己的 index 配对。这里两个下标恰好都是 0。首段记下 id，后续片段即使省略 id，仍接到同一缓冲区。",
      visual: {...flow([["第一段", fragments[0].name + "　" + fragments[0].arguments], ["第二段", fragments[1].name + "　" + fragments[1].arguments], ["调用", callId + " · 工具 index=0"]], "本地执行 0 次。此时参数停在逗号处。"), fragments: fragments.slice(0, 2), callId, index: 0, executions: 0}
    },
    {
      id: "tool-assemble", actor: "会话缓冲区", next: "待完成的调用", title: "第三段补上函数名末尾和参数右括号",
      explanation: "同一工具位置收到 hours 与最后一段参数。应用按到达顺序，把 name 与 arguments 这两个字符串各自拼接。屏幕上的参数已经成形，模型仍未说明这轮为何结束。",
      object: "完整文本缓冲", before: JSON.stringify(toolChunks[2]), after: completedCall.function.name + "\n" + argsText,
      inspect: "教学网关把名称也拆成三段。许多服务一次给出完整名称，只拆分参数；应按实际增量来组装。",
      visual: {...flow([["名称", completedCall.function.name], ["参数字符串", argsText], ["调用状态", "尚未收完第一轮"]], "看起来已经闭合的 JSON，仍须等本轮结束。"), fragments, arguments: argsText, callId, index: 0, executions: 0}
    },
    {
      id: "tool-finish", actor: "流 1", next: "会话运行时", title: "等到 tool_calls 结束原因，再交给执行器",
      explanation: "这一轮最后的 choice 带有 finish_reason=tool_calls。随后 SSE 发送 data: [DONE] 并结束响应。运行时现在保留原助手的 tool_calls 消息，准备检查参数。",
      object: "首轮结束信号", before: "已收三段，finish_reason 一直为 null", after: "data: " + JSON.stringify(toolFinish) + "\n\ndata: [DONE]\n\n",
      inspect: "如果连接提前断开、没有收到该结束原因，丢弃未完成调用。HTTP 200、一次 read() 返回或一个右括号都不足以启动工具。",
      visual: {...flow([["choice 0", "finish_reason = tool_calls"], ["SSE", "data: [DONE]"], ["已完成", "保存原 assistant.tool_calls"]], "结束第一轮模型输出；执行次数仍为 0。"), executions: 0}
    },
    {
      id: "tool-validate", actor: "会话运行时", next: "只读执行器", title: "参数拼齐之后，谁同意查这一天？",
      explanation: "运行时解析 JSON，核对景点、日期、额外字段和只读权限。这份教学快照只接收故宫与 2027-10-18 这组输入；其他地点或日期要另取资料。",
      object: "景区工具的参数与权限", before: argsText, after: "参数通过 · 只读查询获准 · 尚未执行",
      inspect: "试着移除 date 或加入未登记的字段，观察它停在校验层。工具名能被模型看见，并不等于已经执行。",
      visual: {...flow([["检查函数", "get_opening_hours · 只读"], ["解析参数", "故宫 · 2027-10-18（周一）"], ["核对 schema", "两个字段都有，取值在快照范围内"]], "运行时现在才准许问一次景区开放资料。"), executions: 0}
    },
    {
      id: "tool-execute", actor: "本地执行器", next: "景区资料服务", title: "两次模型 POST 之间，单独查一次景区规则",
      explanation: "运行时执行 get_opening_hours，把景点和日期写进另一项景区资料服务的 GET 查询。片中由本地快照回放该服务的应答。这个普通周一返回 closed，并附节假日例外与出处。",
      object: "独立的景区工具请求与回执", before: JSON.stringify(siteExchange.request), after: toolMessage.content,
      inspect: "模型 API 收到两次 POST，景区开放规则工具另执行一次。故宫普通周一闭馆，原草稿需要调整；此时还没有证据说明全部七天都排得合适。",
      visual: {...flow([["模型提议", "get_opening_hours · 故宫 · 2027-10-18"], ["运行时 → 景区服务", "GET /opening-hours · site=故宫 · date=2027-10-18"], ["景区服务 → 运行时", "200 · closed · " + heading], ["来源", toolOutput.source]], "模型服务收到两次 POST，中间这次 GET 发往另一台教学服务。工具回执将随第二次 POST 回到模型。"), executions: 1}
    },
    {
      id: "tool-pair", actor: "工具结果", next: "会话消息列表", title: "把工具回执对回原来的调用 ID",
      explanation: "运行时保留原 assistant 消息，另建 role 为 tool 的消息。tool_call_id 填入原 tool_calls 项的 id。content 放入景区状态、规则与来源的 JSON 字符串，模型才能对上哪次提议产生了这些数据。",
      object: "同一个调用的两端", before: JSON.stringify(assistantCall), after: JSON.stringify(toolMessage),
      inspect: "两个 id 应逐字符相同。若它们对不上，先停止并核对消息顺序；靠返回内容猜配对会串到其他调用。",
      visual: {...flow([["assistant.tool_calls[0].id", completedCall.id], ["tool.tool_call_id", toolMessage.tool_call_id], ["content", "故宫 · 普通周一闭馆 · 含出处"]], "两端的调用 ID 相同；它与 HTTP/2 流号是不同的标识。"), callId, outputId: toolMessage.tool_call_id, output: toolOutput, executions: 1}
    },
    {
      id: "tool-return", actor: "会话运行时", next: "模型服务", title: "复用连接，在流 3 发出第二次 POST",
      explanation: "客户端在同一条 HTTP/2 连接开新的客户端流 3，保留待核草稿、家庭首问、助手追问及家人确认的日期和节奏，随后附上原助手工具调用和配对的工具回复。本例为第二轮设置 tool_choice=none，让模型根据景区回执写出调整建议。",
      object: "第二次请求的完整 JSON", before: "流 1 已结束 · 草稿、完整对话、调用和回执已就绪", after: secondBody,
      inspect: `第二份紧凑正文共 ${secondBytes} B。本例复用已经建立的连接，因此这一轮省去建连。一次请求不会自动继承上一轮的消息，完整前文由客户端传入。`,
      visual: {...flow([["messages[0–5]", "草稿 + 家庭对话五条"], ["messages[6]", "assistant · 原 tool_calls"], ["messages[7]", "tool · 普通周一闭馆，ID 已配对"]], "POST " + endpoint + " · 同一连接，新的流 3。"), messages: secondRequest.messages, stream: 3, executions: 1}
    },
    {
      id: "second-response", actor: "模型服务", next: "流 3", title: "模型在第二轮说明周一为什么需要调整",
      explanation: "模型读到故宫通常周一闭馆的规则与来源，在流 3 返回另一个 200 与 text/event-stream。这次要读的是 choices[0].delta.content。北海能否替换到周一、能否按时回东四午休仍须复核。流 3 若在写出文字前超时，本课允许在次数与总时限都充足时复用景区回执。客户端重新 POST 必须开新流，此连接若没有其他请求就用流 5。",
      object: "第二轮响应首部", before: "景区规则回执已进入模型上下文", after: "流 3 · 200 · text/event-stream · 行程调整草稿待收",
      inspect: "第二轮的 completion id 与第一轮不同。工具关联沿用 tool_call_id，网络交换由流 1 和流 3 分别承载。",
      visual: flow([["响应首部", "流 3 · 200"], ["正文格式", "text/event-stream"], ["接下来读取", "choices[0].delta.content"]], "工具轮已经结束，现在才开始收取可显示的查证草稿。")
    }
  ];

  const http = {
    title: "两轮模型请求之间，谁替全家查到故宫周一闭馆？",
    evidenceScope: "教学网关采用 Chat Completions 消息与 SSE 增量格式。主机、模型、握手序号与分片均为离线示意；景区查询来自独立的本地开放规则快照，按普通周一演示，不代表采集到未来当日的实时公告。",
    sources: [["OpenAI 函数调用 · Chat 消息与流式工具分片", "https://developers.openai.com/api/docs/guides/function-calling/"], ...httpJourneyLesson.sources],
    exchange: {requests: [firstRequest, secondRequest], requestBodies: [requestBody, secondBody], toolChunks, toolFinish, assistantCall, toolMessage, siteExchange, returnChunk, secondChunk, draftFinish},
    steps: adapt(httpJourneyLesson, {
      url: {
        title: "把全家的要求和周一故宫的草稿交给模型服务",
        explanation: "浏览器从 URL 拆出主机、端口和路径。这次教学用一条新的 HTTPS 连接。第一次请求让模型选择工具，第二次请求带回工具结果，让模型解释周一的故宫为何需要调整。",
        before: "https://api.beijing.example" + endpoint, after: "api.beijing.example:443 · " + endpoint,
        visual: flow([["方案", "https"], ["主机", "api.beijing.example"], ["端口与路径", "443 · /v1/chat/completions"]], "这条 POST 将携带待核草稿、家庭首问、助手追问与家人的确认。")
      },
      dns: {before: "api.beijing.example → 缓存未命中", visual: flow([["查询", "api.beijing.example"], ["本地解析缓存", "未命中"], ["A 记录", "192.0.2.24 · 剩余 TTL 60 秒"]], "该地址属于文档示例地址段。")},
      tcp: {visual: flow([["客户端 → 服务端", "SYN · seq=1000"], ["服务端 → 客户端", "SYN+ACK · seq=7000, ack=1001"], ["客户端 → 服务端", "ACK · ack=7001"]], "两端消耗各自的 SYN 序号，现在能够传送有序字节。")},
      tls: {visual: flow([["浏览器", "ClientHello · 密钥份额、h2 / http/1.1"], ["服务端", "选择 h2 · 证书与身份证明"], ["浏览器", "校验主机与握手记录，完成握手"]], "接下来的应用数据采用双方协商出的应用流量密钥。")},
      headers: {
        title: "首轮请求带上待核草稿、完整对话和只读工具声明",
        explanation: `浏览器用流 1 向教学网关 POST。messages 带来待核草稿、家庭首问、助手追问与家人的日期及午休约束，tools 声明 get_opening_hours 的用途与参数 schema，stream=true 请求 SSE。实际紧凑 JSON 用 UTF-8 编码共 ${requestBytes} 字节。`,
        object: "首轮首部与完整正文", before: ":method POST · :scheme https\n:authority api.beijing.example · :path " + endpoint, after: requestBody,
        inspect: `把输出中的 JSON 原样交给 TextEncoder，长度为 ${requestBytes} B。景区工具由运行时执行；模型在这一轮只看得到工具声明。`,
        visual: flow([["messages[0] · 草稿", "周一故宫，周二北海 · 等待核实"], ["messages[1–3]", "问行程 → 追问同行人 → 家人补充五口构成"], ["messages[4–5]", "追问日期作息 → " + conditions.content], ["tools[0] · function", "get_opening_hours(site, date)"], ["传输", "流 1 · stream=true · " + requestBytes + " B"]], "展开本步数据，可以看到完整 JSON 和参数约束。")
      },
      frames: {
        explanation: `把 ${requestBytes} B 紧凑 JSON 放进一个未填充的 HTTP/2 DATA 帧，外加固定 9 B 帧头。流 1 的请求方向设置 END_STREAM。TLS 加密这些字节，TCP 继续发送，流 1 的响应方向仍可用。`,
        before: `流 1 · HEADERS → DATA(${requestBytes} B)`, after: `9 B 帧头 + ${requestBytes} B 正文 = ${requestBytes + 9} B`,
        inspect: `${requestBytes + 9} B 只计算该 DATA 帧。TLS 记录、TCP 分段与每次 fetch 读取都有各自的边界。`,
        visual: flow([["HTTP/2", `9 B 帧头 + ${requestBytes} B 正文`], ["TLS", "认证并加密帧字节"], ["TCP", "按序号传送密文"]], "流编号为 1，请求方向的 END_STREAM 已置位。")
      },
      ingress: {visual: flow([["网卡", "发往 192.0.2.24:443"], ["DMA / 接收队列", "密文字节进入内存"], ["TCP → socket", "服务进程可读取有序字节"]], "一次 socket 读取可以跨越多个网络包。")},
      dispatch: {
        title: "入口把任务和景区工具声明交给模型",
        explanation: "入口解密 TLS 记录，解析流 1 的帧。网关按路径路由，读取 messages、tools 与 stream，模型据此决定要不要提出开放规则查询。",
        before: "流 1 · POST " + endpoint, after: "待核草稿 + 5 条对话消息 · 可用工具 1 个 · 流式响应开启",
        inspect: "核对模型可见的工具名和 JSON Schema。此时模型得到的是景区工具的说明，执行器尚未读取快照。",
        visual: flow([["路由", "POST " + endpoint], ["首轮上下文", "system 草稿 + 家庭对话五条"], ["工具说明", "get_opening_hours"]], "景区原文尚未进入本轮上下文。")
      },
      inference: {
        title: "首轮的 200 到了，工具还没运行",
        explanation: "模型依据工具声明生成一次调用提议。服务在流 1 先发响应首部。会话接下来要累积的是模型选择的函数名与参数，草稿文字仍为空。",
        object: "首轮响应首部", before: "流 1 · 请求已进入模型", after: "200 · text/event-stream · 执行次数 0",
        inspect: "HTTP 200 表示服务已开始这份响应。要动用景区查询权限，运行时还须收齐工具调用并通过校验。",
        visual: flow([["HTTP 状态", "流 1 · 200"], ["媒体类型", "text/event-stream"], ["会话", "等待 tool_calls 增量"]], "模型将提议调用；执行器仍在等待。")
      },
      sse: {
        title: "流 3 的第一批文字停在「故」字中间",
        explanation: "本例中服务端已写完流 3 的一个文本事件，浏览器尚未显示文字。应用读到的 UTF-8 字节分了两批：浏览器先收到「故」的 UTF-8 首字节 E6。解码器缓存这个字节，等待余下两个字节。",
        object: "第一个字的 UTF-8 前缀", before: "读到 data 行前缀与 E6", after: "解码器暂存 1 B，文字字段未齐",
        inspect: "应保持同一个 TextDecoder 并使用流式解码。每批重建解码器，跨界字符可能变成替代字符。",
        visual: flow([["读取 1", "… E6"], ["解码器", "暂存 1 B"], ["事件解析器", "等待 data 行余下的字节"]], "「故」的完整编码是 E6 95 85。")
      },
      complete: {
        id: "decode-delta", actor: "响应流", next: "UTF-8 解码器", title: "后两个字节补齐第一个字",
        explanation: "流 3 的下一次读取从 95 85 开始。解码器把三个字节合成「故」，再还原其余文字和内容增量的 JSON 末尾，得到完整 data 行。",
        object: "第一段行程文字的 data 行", before: "E6 + 95 85", after: eventLine,
        inspect: "在两次 read() 的边界切开另一个中文字符，只要流式解码正确，最终的字符串相同。",
        visual: flow([["保留字节", "E6"], ["下一批开头", "95 85 → 故"], ["恢复的字段", "delta.content = " + firstDelta]], "完整 data 行暂存在事件解析器。")
      },
      lookup: {
        id: "dispatch-delta", actor: "SSE 解析器", next: "草稿处理器", title: "遇到空行，应用才拿到第一段正文",
        explanation: "解析器读到结束 data 行后的空行，向应用分发 SSE 消息。运行时解析其中的 Chat 完成块，取出 choices[0].delta.content。这一个文本增量可包含多个 token。",
        object: "第一个内容事件", before: eventLine + "\n", after: "空行 → 分发 SSE 消息，收到首个文本增量",
        inspect: "让响应停在最后的空行前，这一条完整事件仍在等待分隔符。",
        visual: flow([["SSE 数据行", "data: {…}"], ["Chat 增量", "choices[0].delta.content"], ["分隔符", "空行 → 分发 1 个事件"]], "事件完成只表示第一段可以使用。")
      },
      "turn-2": {
        id: "append-delta", actor: "草稿处理器", next: "任务状态", title: "把这段文字追加到行程草稿",
        explanation: "草稿处理器把 delta.content 追加到当前的行程草稿，记录收到 1 个文本增量。流 3 的响应继续打开，第二轮尚未收到 finish_reason=stop 与 [DONE]。",
        object: "任务草稿", before: "草稿为空 · 已收 delta 1 个", after: firstDelta + "\n状态：生成中",
        inspect: "服务端已经写出 1 个文本事件，屏幕仍可显示 0 段。此时中断须结束并标记草稿未完成；自动重放可能重复追加。",
        visual: flow([["收到的 delta", firstDelta], ["任务状态", "草稿 · 生成中"]], "HTTP/2 流 3 仍打开，继续等本轮其余文字与结束标记。", "transfer")
      },
      response: {
        id: "draft-dom", actor: "界面", next: "浏览器", title: "更新一条草稿文本节点",
        explanation: "界面把刚刚追加的草稿写入 DOM。布局和绘制要到合适的渲染时机才处理这块变化，任务状态仍保持生成中。",
        object: "草稿节点", before: "旧文本节点为空", after: "新文本节点「" + firstDelta + "」",
        inspect: "核对第一段是否准确保留「通常」。周一冲突已经查到，哪天去北海和两天的回程还需复核。",
        visual: flow([["任务状态", "生成中"], ["DOM 文本节点", firstDelta]], "这段先解释冲突，具体换日建议随后到达。", "transfer")
      },
      pixels: {
        title: "家人看到第一段，服务还在继续说",
        explanation: "浏览器按需更新布局，生成绘制指令，栅格化并合成这一行。屏幕刷新后，家人看到故宫普通周一闭馆这一条解释。这次特写到第一批可见为止。",
        object: "第一个可见的草稿片段", before: "DOM 中已有第一段文字", after: "屏幕显示「" + firstDelta + "」 · 等待后续事件",
        inspect: "网络读到字节、应用收到 delta 和文字实际可见，是三个可以分别观察的时刻。",
        visual: flow([["DOM", firstDelta], ["绘制与栅格化", "生成文字图块"], ["合成显示", "第一段可见 · 生成中"]], "回到第 16 周，等第二条草稿与结束事件。接着考虑如何对调故宫与北海，并保住每天的午休。")
      }
    }).flatMap(step => step.id === "sse" ? [...functionSteps, step] : [step])
  };

  let toolRuns = 0, writtenText = 0, displayedText = 0;
  for (const step of http.steps) {
    if (step.id === "tool-execute") toolRuns++;
    if (step.id === "sse") writtenText++;
    if (step.id === "pixels") displayedText++;
    step.visual.meters = [toolRuns, writtenText, displayedText];
  }

  const linux = {
    title: "周一闭馆规则究竟写在哪一行？",
    evidenceScope: "输入、标准输出、标准错误与退出码可用资料包中的景区开放规则原文件复核。Linux 的进程、页缓存和调度分镜说明可能的执行路径。",
    sources: [["本次 rg 读取的开放规则原件", "labs/beijing-opening.txt"], ["景区开放规则", "beijing-sources.html#hours"], ["家人确认的条件", "beijing-sources.html#family"], ["七日行程草稿与调整", "beijing-sources.html#plan"], ...linuxJourneyLesson.sources.slice(2)],
    steps: adapt(linuxJourneyLesson, {
      dispatch: {
        explanation: "答复副本把故宫周一闭馆的规则引用成第 0 行。执行器先核对只读权限、资料包根目录和指定的开放规则文件，然后才准许 rg 搜索「周一闭馆」。",
        before: "副本引用第 0 行 · 等待独立核对", after: "允许在资料包根目录只读查找",
        inspect: "从资料包根目录可复跑同一条命令。文件和退出状态能直接核对，接下来的内核分镜用来解释 Linux 的机制。",
        visual: flow([["副本", "故宫普通周一闭馆 · 第 0 行？"], ["操作", "在指定条款文件搜索「周一闭馆」"], ["执行权限", "仅允许只读"]], "此时执行器还没有读到文件。")
      },
      argv: {
        title: "把文件名与搜索词分别交给 rg",
        explanation: "运行时按参数数组启动 rg，关键词「周一闭馆」独占一项。命令里的单引号是 Shell 的写法，直接传数组时无须放进参数。rg 按正则搜索，这个短语不含正则元字符。",
        before: command, after: JSON.stringify(["rg", "-n", "-m", "1", pattern, path]),
        inspect: "-n 输出文件行号，-m 1 表示遇到该文件的第一条匹配后停止。搜索词只限定这四个字，没有要求它们出现在行首。",
        visual: flow([["程序", "rg"], ["选项", "-n  -m  1"], ["模式（一个参数）", pattern], ["文件", path]], "从资料包根目录启动，采用相对路径。")
      },
      pipes: {
        inspect: "本机复核分别收取 stdout 与 stderr。打开管道后，内核分配的描述符编号取决于进程当时打开了哪些文件。",
        visual: flow([["stdout 管道", "rg 写端 → 父进程读端"], ["stderr 管道", "rg 写端 → 父进程读端"]], "两个流分别收取，方便区别原文与诊断。")
      },
      spawn: {
        inspect: "启动成功后，父进程取得一个可等待的子进程句柄。仅凭输出无法判断具体采用 fork/exec 还是 posix_spawn。",
        visual: flow([["执行器", "资料包根目录"], ["创建子进程", "取得可等待的 PID"], ["相对路径起点", "继承或指定的工作目录"]], "PID 和进程创建实现随运行环境变化。")
      },
      stdio: {visual: flow([["子进程 fd 1", "接入 stdout 写端"], ["子进程 fd 2", "接入 stderr 写端"], ["程序映像", "按给定 argv 执行 rg"]], "父进程关闭自己多余的写端并保留读端。")},
      path: {
        explanation: "rg 从资料包根目录沿 design、learning-workbench、labs 逐级查找 beijing-opening.txt。Linux 的 VFS 解析路径并检查目录搜索权限。文件以只读方式打开成功后，rg 获得描述符。",
        before: path, after: "rg 持有开放规则的只读 fd",
        inspect: "把文件名拼错，rg 会报告打开错误。文件能打开、搜索词却不存在，属于另一个结果，两者的退出状态不同。",
        visual: flow([["起点", "资料包根目录"], ["目录", "design/learning-workbench/labs/"], ["文件", "beijing-opening.txt"], ["打开成功", "返回只读 fd"]], "文件首行给出普通周一的规则和节假日例外，第二行保留特殊安排须看最新公告的提示。")
      },
      cache: {
        object: "包含故宫规则的文件页",
        inspect: "单看本次 rg 输出推断不出是否访问了存储设备。若选择文件映射，驻留页还可能只需解决次缺页。",
        visual: flow([["文件偏移", "故宫规则所在页"], ["页缓存命中", "从驻留内存读取"], ["数据尚未就绪", "可能提交块 I/O，再唤醒等待者"]], "两个分支描述可能的读取路径。")
      },
      scan: {
        title: "找到「周一闭馆」，它前面有几个换行？",
        explanation: "CPU 执行查找程序。在这份 UTF-8 文件中，短语的首字「周」从字节偏移 12 开始。它前面是「故宫通常」四个汉字，但没有换行符，因此这是文件的第一行。",
        object: "关键词字节与一基行号", before: "偏移 12 · E5 91 A8（周） · 前置 LF=0", after: "0 + 1 = 文件第 1 行",
        inspect: "按 UTF-8 打开原文件。字节偏移从 0 算起；rg 的文件行号从 1 算起。把匹配位置表示成文件行号时要数之前的 LF。",
        visual: flow([["命中字节偏移", "12 → 周一闭馆"], ["命中前换行", "0 个 LF"], ["文件行号", "0 + 1 = 1"]], "家人可按文件路径和一基行号找到原文。")
      },
      emit: {
        title: "rg 写出带行号的 54 字节原文",
        explanation: "rg 将 ASCII 行号、冒号、匹配的整行和末尾换行写入 fd 1。管道变为可读后，等待数据的父进程可被唤醒，等调度器安排执行。",
        before: `行号与冒号 2 B + 规则首行 ${headingBytes} B + LF 1 B`, after: `stdout 共 ${outBytes} B`,
        inspect: "把命令输出交给 wc -c 可复核总字节数。这个数不能推断底层 write() 或 read() 分别调用了几次。",
        visual: flow([["行号与冒号", "1: · 2 B"], ["完整首行", `UTF-8 · ${headingBytes} B`], ["末尾 LF", "0A · 1 B"], ["fd 1", `2 + ${headingBytes} + 1 = ${outBytes} B`]], "rg 同时保留了闭馆规则与法定节假日例外。")
      },
      drain: {
        before: `正文管道收到 ${outBytes} B`, inspect: "即便 rg 已退出，继承了写端的后台子进程仍可能让读端等待。缓冲读空且所有写端关闭后，再读返回 0，即该管道的 EOF。",
        visual: flow([["stdout", `先读出 ${outBytes} B 正文`], ["stdout 与 stderr", "分别等剩余写端关闭"], ["缓冲排空", "再 read() 返回 0，得到 EOF"]], "正常命中时 stderr 内容长度为 0。")
      },
      reap: {
        inspect: "本次命令的返回码实际为 0。rg 的常见约定是找到匹配返回 0，没有匹配返回 1，发生错误返回 2。",
        visual: flow([["直接子进程", "rg 退出"], ["父进程等待", "回收直接子进程"], ["本次状态", "exit 0"]], "管道 EOF 和退出状态需要分别取得。")
      },
      cancel: {
        title: "只停止启动器 A，后台 B 和管道各怎样？",
        explanation: "对照实验另外启动 A 和 B。每次均只停止 A，等待并回收它，再通过独立通道问 B 是否仍在工作。只改变 B 的标准输出，便能得到两种不同的 EOF 结果。",
        before: "A 已退出并回收 · B 回应探测",
        after: "B 继承写端：未到 EOF；B 的输出独立：已到 EOF。两次 B 都仍活着。",
        inspect: "实验最后向本任务独立进程组发送终止信号并读尽余下输出。回到正常路径时交回原来 rg 的 54 字节和退出状态。",
        visual: flow([["A 已退出，B 继承写端", "B 仍响应 · stdout 等待"], ["A 已退出，B 的输出独立", "B 仍响应 · stdout 已读到 EOF"], ["清理测试进程组", "结束 B，再读尽管道"]], "EOF 证明这条管道已经没有写端且缓冲已空。")
      },
      receipt: {
        title: "把开放规则首行及退出状态交回答复副本",
        explanation: "执行器将命中原文、空的标准错误与退出码 0 关联到同一次只读调用。独立复核确认配套文件的第 1 行给出了闭馆规则，下一步可以修正副本的错误引用。",
        object: "当前资料包的只读回执", before: `stdout ${outBytes} B · stderr 0 B · exit 0`, after: path + ":1\n" + stdout,
        inspect: "同一文件的第 2 行提醒，特殊安排须看最新公告。分别核对两行，可区分常规规则与出发前仍需确认的事项。",
        visual: flow([["rg stdout", stdout], ["状态", `stdout ${outBytes} B · stderr 0 B · exit 0`], ["可回查引用", path + ":1"]], "这条回执可以纠正引用的行号，也保留了闭馆规则适用的边界。")
      }
    })
  };

  const lessons = {http, linux, cpu: cpuCourseLesson, gpu: gpuCourseLesson};

  // Each close-up runs immediately before the weekly action whose observable result it explains.
  const bridges = {
    gpu: {week: 6, step: 0,
      in: "家人先提到「3 岁孩子」，后来又确认「午休」。模型处理后面的「午休」时，怎么取用前面的家庭信息？进入 GPU，把两处线索拆成四个乘积。",
      out: "算例中索引 0「3 岁孩子」得到约 80.44% 的权重，索引 1「午休」约 19.56%。这次计算给下一层一个新向量。13:00–15:00 必须回住处午休，是家人亲口确认的条件。"},
    http: {week: 16, step: 0,
      in: "七天草稿把故宫放在周一。家人如果按这个上午出门，会不会白跑？进入网络层，沿两轮模型 POST 和中间一次独立的景区工具调用，追到屏幕上出现第一行解释。",
      out: "景区快照已查 1 次。模型在流 3 写出「" + firstDelta + "」家人看到了草稿的第一处冲突。回到七日表，接收下一段换日建议，再查北海和回东四午休是否合适。"},
    linux: {week: 24, step: 2,
      in: "副本把故宫闭馆规则引到了文件第 0 行。家人想看清有没有例外，能按这个引用找到吗？进入 Linux，跟着只读命令 rg 看原文怎样变成带行号的一整行。",
      out: "rg 的标准输出是「" + stdout + "」加换行，共 54 字节。退出码 0，错误流为空。副本应引 " + path + " 第 1 行，连同节假日例外一起保留。"},
    cpu: {week: 29, step: 0,
      in: "换日后，家人更关心能否赶回东四午休。按教学估算，上午活动 12:10 结束，返程 40 分钟。进入 CPU，看加法和比较怎样核对 13:00 这条界线。",
      out: "730 + 40 = 770 分钟，即 12:50，比 13:00 早 10 分钟。恰好 13:00 仍可按时开始午休，13:01 则已经迟到。带这个判断回七日表，返程时间仍要按当天路况留余量；这 40 分钟是全程耗时，步行部分另计入当天含往返的步行总数。"}
  };

  const acts = [
    {id: "brief", first: 1, last: 2, label: "问清一家人的一天", context: "家人只说想在 10 月去北京玩一周。助手先问同行人，再问具体日期、住处和作息。"},
    {id: "model", first: 3, last: 15, label: "让模型记住午休", context: "家人确认 10 月 17 日到 23 日住东四附近，一天上午一个主要活动，13:00–15:00 回住处午休。",
      question: "家人先在回答「都有谁一起去」时说到孩子，后来才确认「午休」，模型怎样把它们放进同一份行程？",
      narration: "先暂停这次规划，回到上线前模型怎么学的短练习。再带着训练好的模型回到对话，观察它如何读出家庭成员和午休条件。此刻它还没有查故宫开放规则。",
      sheetTitle: "家人确认的节奏", sheet: [["成员", "两位家长、3 岁孩子、两位老人"], ["日期与住处", "2027-10-17 至 10-23 · 东四附近"], ["每天", "上午一个主活动 · 13:00–15:00 回住处午休"]]},
    {id: "draft", first: 16, last: 17, label: "发现周一的冲突", context: "七日草稿里周一去故宫、周二去北海。景区规则尚未核实。",
      question: "先查哪条规则，可以避免一家五口周一白跑？",
      narration: "跟着助手查询故宫在这个普通周一是否开放。看运行时去哪里取回依据，再回到七日表，区分刚发现的冲突和仍待验证的换日建议。",
      sheetTitle: "等待核对的两个上午", sheet: [["10 月 18 日 周一", "故宫 · 待查开放规则"], ["10 月 19 日 周二", "北海 · 暂排"], ["每天午休", "东四住处 · 13:00–15:00"]]},
    {id: "sources", first: 18, last: 22, label: "验证换日建议", context: "故宫的普通周一闭馆规则已到手。模型建议周二去故宫，还需补齐另一半安排。",
      question: "把北海放到周一，周二留给故宫，两个上午和全家的午休都能保住吗？",
      narration: "回到开放规则、家庭条件和七日底稿，逐项核对替换。景点换到别的日期，仍须一天只排一个主要活动，下午回东四。缺原文时先把对应项留作待核。",
      sheetTitle: "待验证的最小调整", sheet: [["周一与周二", "建议周一北海、周二故宫"], ["其他五天", "抵京、天坛、休整、颐和园、返程"], ["约束", "13:00–15:00 回住处午休"]]},
    {id: "review", first: 23, last: 30, label: "交付七天安排", context: "三份依据已齐，两个上午有了新位置，还要复核规则行号、午休和第 20 周家人补充的体力条件。",
      question: "一家人拿到行程，能找到规则原文，也能看出上午最迟何时该返程吗？",
      narration: "用原文件纠正第 0 行的引用，算一遍午休返程。逐日把到景点、在园内和返回住处的步行加起来，核对排队阈值和沿途休息点。最后交付七日表，提醒家人出发前核对预约和最新公告。",
      sheetTitle: "等待复核的七天", sheet: [["需要动的格子", "周一北海 · 周二故宫"], ["五天照旧", "周日抵京、周三天坛、周四休整、周五颐和园、周六返程"], ["家人追加的条件", "预计排队超过 15 分钟就换；每走 20 分钟坐一会儿，含往返步行尽量 ≤ 60 分钟"]]}
  ];

  function build() {
    const frames = [];
    const inserts = new Map(Object.entries(bridges).map(([system, bridge]) => [`${bridge.week}/${bridge.step}`, system]));
    for (let week = 1; week <= 30; week++) {
      const act = acts.find(item => item.first === week);
      if (act && week !== 1) frames.push({type: "story", week, step: 0, act});
      for (let step = 0; step < 3; step++) {
        const system = inserts.get(`${week}/${step}`);
        if (system) {
          const sequence = lessons[system].steps;
          sequence.forEach((lessonStep, index) => {
            const frame = {type: "system", week, step, system, index, lessonStep};
            if (index === 0) frame.bridgeIn = bridges[system].in;
            if (index === sequence.length - 1) frame.bridgeOut = bridges[system].out;
            frames.push(frame);
          });
        }
        frames.push({type: "week", week, step});
      }
    }
    return frames;
  }
  return {frames: build(), build, lessons, bridges, acts, conversation, interruption};
})();
