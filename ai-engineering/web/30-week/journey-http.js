/* One illustrative HTTPS connection. The stream IDs and application events are examples. */
const httpJourneyLesson = {
  title: "一个「查」字怎样往返模型服务",
  steps: [
    {
      id: "url", actor: "工作台", next: "浏览器",
      title: "点发送，浏览器先拆开地址",
      explanation: "工作台用 fetch 提交查询。浏览器从 URL 取出方案、主机和路径。https 默认连接 443 端口。本例假定页面已打开，当前没有可复用的连接。",
      object: "请求目标",
      before: "https://api.course.example/v1/turns",
      after: "主机 api.course.example\n端口 443 · 路径 /v1/turns",
      inspect: "域名、地址和时间均为教学示例。在自己的请求里，打开网络面板的 Headers 可以查看 URL 和方法。"
    },
    {
      id: "dns", actor: "浏览器", next: "DNS 解析器",
      title: "名字要先变成可连接的地址",
      explanation: "这里本地解析缓存未命中。配置好的递归解析器返回一条 IPv4 地址记录和剩余生存时间。浏览器随后向这个地址新建连接。",
      object: "DNS 的 A 记录",
      before: "api.course.example → 缓存未命中",
      after: "192.0.2.24 · 剩余 TTL 60 秒",
      inspect: "缓存若仍有效，这次请求可直接取得地址。打开 Timing，DNS Lookup 的时长因此可能很短或没有单列。"
    },
    {
      id: "tcp", actor: "客户端内核", next: "服务端内核",
      title: "三次握手，让两端认出彼此的序号",
      explanation: "客户端从临时端口 51024 发 SYN。服务端确认它并报出自己的起始序号，客户端再确认。每一方的 SYN 都占用一个序号。",
      object: "TCP 握手段",
      before: "① 客 → 服　SYN  seq=1000",
      after: "② 服 → 客　SYN+ACK  seq=7000 ack=1001\n③ 客 → 服　ACK  ack=7001",
      inspect: "此时建立的是可靠有序的字节通道。后续 TCP 确认到达，只能说明相应字节已到对端 TCP 层。"
    },
    {
      id: "tls", actor: "浏览器", next: "TLS 端点",
      title: "验证对方身份，协商加密和 h2",
      explanation: "完整 TLS 1.3 握手中，客户端提供临时密钥份额和 ALPN 协议列表。服务端给出密钥份额，在加密扩展里选 h2，并用证书与签名证明身份。客户端核对证书信任链、域名和握手记录，双方导出各自发送方向的应用流量密钥。",
      object: "TLS 握手消息",
      before: "ClientHello · 候选 h2 / http/1.1",
      after: "域名校验通过 · ALPN = h2\n应用数据用协商出的密钥加密",
      inspect: "本例只在握手成功后发送应用数据。若证书域名不匹配，进度会停在这里，服务端收不到这个 POST。"
    },
    {
      id: "headers", actor: "工作台", next: "HTTP/2 层",
      title: "把查询装进流 1，首部和正文各管一件事",
      explanation: "新连接先交换 HTTP/2 连接前言和设置。浏览器为首个请求使用流 1，把方法、方案、主机和路径写进伪首部。JSON 正文携带查询文字和工具名，使用 UTF-8 编码。",
      object: "请求首部与 JSON",
      before: ":method POST · :scheme https\n:authority api.course.example · :path /v1/turns",
      after: '{"input":"查第24周的「从你敲的命令」","tools":["查讲义"]}',
      inspect: "这个紧凑 JSON 是 72 字节，其中「查」占 3 字节 E6 9F A5。网络面板可分别查看 Headers 和 Payload。"
    },
    {
      id: "frames", actor: "HTTP/2 层", next: "发送端内核",
      title: "同一份正文，逐层装进帧和加密记录",
      explanation: "这里将压缩后的首部放在 HEADERS 帧，72 字节正文放在一个无填充的 DATA 帧，两者的流编号都是 1。DATA 设置 END_STREAM，表示请求端发送完毕。TLS 加密帧的字节，TCP 再传输加密记录。",
      object: "HTTP/2 帧 → TLS 记录 → TCP 字节流",
      before: "流 1 · HEADERS → DATA(72 B)",
      after: "DATA 帧头 9 B + 载荷 72 B\nTLS 加密后交给 TCP",
      inspect: "这里的 81 字节只计算这一帧。TLS 可以拆分或合并应用数据，TCP 也能重新分段，抓到的包数不等于 HTTP/2 帧数。"
    },
    {
      id: "ingress", actor: "发送端网卡", next: "服务端内核",
      title: "包过了网卡，才重新拼成连续字节",
      explanation: "发送端按路由经链路送出 IP 包。服务端网卡通常用 DMA 把接收数据放进内存。Linux 可在收到中断后安排 NAPI 轮询，批量处理数据包。TCP 按序号重组字节，供本例的 TLS 服务进程读取。",
      object: "网络包与接收缓冲区",
      before: "目的 192.0.2.24:443 · TLS 密文",
      after: "内核接收队列 → socket 可读\n服务进程取得有序密文字节",
      inspect: "如果有一段尚未抵达，已到达的后续段可以暂存。应用读取的次数与线上包数可以不同。"
    },
    {
      id: "dispatch", actor: "TLS 端点", next: "模型服务",
      title: "服务端解密，把流 1 交给模型处理",
      explanation: "本例在服务入口解密并验证 TLS 记录，再读出流 1 的帧。入口按路径路由，解析 JSON，核对字段与工具清单，随后将本轮上下文放入推理队列。",
      object: "已解析的推理请求",
      before: "流 1 · POST /v1/turns",
      after: "请求 r1 入队\n输入含「从你敲的命令」和查讲义工具",
      inspect: "首字节等待时间含网络往返和服务端等待等开销。若首字节前超时，上游仍可能正在计算。重试前检查剩余时限，并把两次尝试分别记账。"
    },
    {
      id: "inference", actor: "模型服务", next: "响应流",
      title: "模型逐步生成调用，服务开始回传事件",
      explanation: "推理服务把输入分词，先处理整段上下文，再逐 token 生成查找提议。服务在流 1 上发回状态 200 和 text/event-stream，把输出分批编码成事件。教学协议用 c1 标识本次调用，一个事件可以包含多个 token 的输出。",
      object: "响应首部与工具提议",
      before: "流 1 · :status 200\ncontent-type: text/event-stream",
      after: "调用 c1 · 工具「查讲义」\n参数中的文字开始到达",
      inspect: "收到 200 时可能一个模型事件都还没到。分别记录响应首部、首个内容事件和完整调用到达的时刻。"
    },
    {
      id: "sse", actor: "响应流", next: "浏览器",
      title: "到了一批字节，还不一定得到一个字",
      explanation: "浏览器从响应读取解密后的正文。本例把「查」的 UTF-8 字节拆在两次读取中。流式解码器留住前两字节，收到第三字节才输出这个字。SSE 解析还要读完以空行分隔的整个事件。",
      object: "正文片段 → 字符 → SSE 事件",
      before: "第 1 批末尾　E6 9F\n解码器暂存 2 字节",
      after: "第 2 批开头　A5 →「查」\n读到空行，交付本条事件",
      inspect: "一个 DATA 帧可含多个 SSE 事件，一个事件也可跨帧。下面的字节实验能亲手重现这一次字符跨界。"
    },
    {
      id: "complete", actor: "浏览器", next: "会话运行时",
      title: "等待 c1 完整，再决定能否执行",
      explanation: "会话运行时按 c1 累积事件，等到应用层的工具调用完成标记，再解析完整参数，检查周次、查询字段和允许的操作。即使某段文本看起来已经是 JSON，也要按协议确认调用完成。",
      object: "工具调用 c1",
      before: "c1 有参数片段 · 尚未完成",
      after: 'c1 已完成\n{"week":24,"query":"从你敲的命令"}',
      inspect: "如果这时断流且没有完成标记，丢弃未完成的 c1，记录已耗预算。重新请求提议前检查是否已执行过工具，避免重复执行。"
    },
    {
      id: "lookup", actor: "执行器", next: "会话运行时",
      title: "获准的查找在本地读出真正的行号",
      explanation: "执行器核对路径和只读权限，查找第 24 周讲义，收取标准输出和退出状态。行号第一次出现在文件工具的结果里。运行时将这个结果与 c1 配对。",
      object: "带出处的工具回执",
      before: "c1 · 查课程快照中的二级标题",
      after: "c1 → lectures/w24-theory.md:36\n退出码 0",
      inspect: "可在配套查找实录里核对输出。模型服务先前完成的是提议，本地文件证据要等执行器交回。"
    },
    {
      id: "turn-2", actor: "会话运行时", next: "模型服务",
      title: "同一条连接，另开流 3 送回出处",
      explanation: "第一轮已收完。会话把原任务、调用 c1 和工具结果组织成第二轮请求。同一条 h2 连接仍然可用，客户端用新的奇数流 3 发送另一次 POST，服务端得到第 36 行的依据。",
      object: "第二轮 HTTP 请求",
      before: "c1 → 第 36 行 · 已取证",
      after: "流 3 · POST /v1/turns\n工具结果 c1 → lectures/w24-theory.md:36",
      inspect: "连接复用时，这一轮通常省去 DNS、TCP 和 TLS 建连开销。c1 是应用层调用编号，1 和 3 是 HTTP/2 流编号。"
    },
    {
      id: "response", actor: "模型服务", next: "浏览器",
      title: "流 3 送回一份可以回查的答案",
      explanation: "模型依据第二轮上下文生成回答。服务在流 3 上传回文字事件、应用层结束事件，并结束响应流。客户端核对引用所指的文件和行号，才把这一轮标记为完成。",
      object: "引用与完成信号",
      before: "流 3 · 回答文字逐段返回",
      after: "讲义第 36 行\n完成事件已收 · 响应流结束",
      inspect: "一次查询完成，只能说明拿到了这条回答。整个改动任务还要在副本测试，并经过写回授权。"
    },
    {
      id: "pixels", actor: "浏览器", next: "屏幕",
      title: "回执里的 36，终于成了屏幕上的字",
      explanation: "工作台把第 36 行放进文本节点。浏览器按需更新样式与布局，生成绘制指令，栅格化得到像素，再合成并提交画面。屏幕刷新后，你才看到这个可回查的引用。",
      object: "文本节点 → 已合成画面",
      before: '文本节点「第 36 行」',
      after: "文字区域绘制 → 像素图块 → 显示",
      inspect: "网络面板的响应结束时间与人眼看到文字的时间可以不同。用 Performance 时间线对照数据到达和之后的绘制工作。"
    }
  ],
  sources: [
    ["DNS 资源记录与 TTL", "https://www.rfc-editor.org/rfc/rfc1035.html#section-3.2.1"],
    ["TCP 三次握手与序号", "https://www.rfc-editor.org/rfc/rfc9293.html#section-3.5"],
    ["TLS 1.3 握手", "https://www.rfc-editor.org/rfc/rfc8446.html#section-2"],
    ["HTTP/2 连接、流与帧", "https://www.rfc-editor.org/rfc/rfc9113.html"],
    ["Linux 网卡收包与 NAPI", "https://docs.kernel.org/networking/napi.html"],
    ["UTF-8 流式解码", "https://encoding.spec.whatwg.org/#dom-textdecoder-decode"],
    ["SSE 事件的解析规则", "https://html.spec.whatwg.org/multipage/server-sent-events.html#event-stream-interpretation"],
    ["Chrome 网络请求计时", "https://developer.chrome.com/docs/devtools/network/reference/#timing"],
    ["Chromium 渲染流水线", "https://developer.chrome.com/docs/chromium/renderingng-architecture"]
  ]
};
