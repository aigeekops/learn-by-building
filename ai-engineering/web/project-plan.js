"use strict";
window.WorkbenchProjectPlan={
  phases:[
    {title:"从 0 到 1",cases:["api","version-rag","model-contract"]},
    {title:"测试与排查",cases:["retry-draft","regression","latency"]},
    {title:"发布与恢复",cases:["release","incident"]}
  ],
  cases:{
    "api":{
      title:"跑通第一个 HTTP API",duration:"20–30 分钟", file:"project_app.py",symbol:"prepare_request",
      task:"支持同事要用 HTTP 查退款政策。启动服务，用 /health 确认它可用，再发送一条不带版本的请求。把默认政策改为 v2，并把无效输入挡在检索之前。",
      steps:[
        "点击「启动服务」，看 HTTP 200 和当前代码构件。终端会留在 /workbench。",
        "复现问题。请求未给 version，代码按 v1 处理。再把问题改成数值 42，观察它为什么进入了业务逻辑。",
        "在 prepare_request 中校验 question 的类型和长度。默认使用 v2，显式输入仅支持 v1、v2。写入文件后重发。"
      ],
      check:"省略版本得到 v2，问题为数字或版本未知时返回 HTTP 422。",
      hint:"从 payload.get('question') 读取原值。类型检查通过后才调用 strip()。先写输入校验，再调用搜索，错误由 InputError 交给 HTTP 适配层。",
      lesson:"model-api",
      request:{method:"POST",path:"/ask",payload:{question:"个人套餐付款后，最迟多久内申请退款？"}}
    },
    "version-rag":{
      title:"修复引用旧政策的 RAG",duration:"35–60 分钟",file:"project_app.py",symbol:"search",
      task:"用户明确问 v2 的退款期限，响应却引用 v1 的 7 天。通过同一个请求 ID 看检索候选，再修改排名函数。",
      steps:[
        "复现问题，打开「追踪」。比较请求里的 version、检索候选和最终引用。",
        "让 search 只对请求版本建词频统计，使用 BM25 取正分 Top K。阅读 reference.py 里已有的检索组件，再决定如何调用或实现。",
        "重发请求，确认 v2 结果引用 personal-refund@v2。试 v1 原样仍有旧版依据，再发一条团队导出问题。"
      ],
      check:"验收会同时请求两版退款政策、另一种业务范围，并读取 HTTP 追踪中的候选数据。",
      hint:"先过滤 version。排序后才过滤会浪费 Top K 的位置。可先调用 reference.retrieve 得到工作版本，再对照 BM25 课复算分数。",
      lesson:"search-index",
      request:{method:"POST",path:"/ask",payload:{question:"个人套餐付款后，最迟多久内申请退款？",version:"v2"}}
    },
    "model-contract":{
      title:"让错误模型输出安全退回",duration:"35–60 分钟",file:"project_app.py",symbol:"validate_reply",
      task:"模型可能返回字段类型不符、捏造出处或空结果。让产品在证据不足时仍返回调用方可处理的结果。",
      steps:[
        "复现上游字段错误。看响应状态、模型阶段和证据阶段位置。",
        "在 validate_reply 校验输出结构。要求 claim 和 source 对应当前版本、所问对象、事项与原文。证据冲突或缺失返回空 Answer()。",
        "切换测试故障为「无效引用」与「首次超时」，再分别测试一次真实可答问题和一个资料不足问题。"
      ],
      check:"异常输出不造成 HTTP 500，虚构出处会被拒绝，短暂超时最多重试一次。",
      hint:"reference.answer 可依据传入的 hits 算出唯一支持的断言。比较上游提议和这份独立判断，先验证状态再使用字段。",
      lesson:"grounded-answers",
      request:{method:"POST",path:"/ask",payload:{question:"个人版的退款期限是多少？",version:"v1"},fault:"invalid-output"}
    },
    "retry-draft":{
      title:"把重复提交变成同一张工单",duration:"45–70 分钟",file:"project_app.py",symbol:"submit_draft",
      task:"工单已写 SQLite，但客户端只收到 503。用户重试时要收到原 ID，同一个键的不同业务请求必须报冲突。",
      steps:[
        "复现问题。第一次返回 503，随后点「发送请求」重放完全相同的 JSON。",
        "修改 submit_draft。SQLite 唯一键仲裁，同一事务中取出已有行并核对载荷。用 common.validate_draft 获得稳定的序列化结果。",
        "保留 request_key 再发一次。更换问题文本重发，观察两种重试的状态差异。"
      ],
      check:"真实 HTTP/SQLite 并发核验会创建两路同键请求，要求一个 201、一个 200，且 draft_id 相同。",
      hint:"reference.create_draft 已经实现唯一键仲裁。用 connect() 获得连接，with closing(...) 释放，不要把唯一键错误全部当作同一请求。",
      lesson:"tool-loop",
      request:{method:"POST",path:"/drafts",payload:{question:"团队版导出规则需要确认",version:"v2",request_key:"demo-retry"},fault:"lost-receipt"}
    },
    "regression":{
      title:"把回归检测接到发布前",duration:"30–50 分钟",file:"project_policy.json",symbol:"",
      task:"检索能命中，不代表最终答案有依据。用真实服务逐题跑开发集与留出集，设定质量门槛后，定位未通过题。",
      steps:[
        "先跑开发集。记录检索命中、有据答对、缺证拒答的各自分母。",
        "修改发布策略。有据答对至少 80%，资料不足题全部拒答，基线正确的题不得回退。门槛应来自需求。",
        "冻结代码与策略后跑留出集。对比逐题 HTTP 结果，修一类失败，再运行验收。"
      ],
      check:"同时核对策略、留出题答案与出处、每道基线题的变化。通过时仍可导出逐题结果。",
      hint:"若 Hit 高而有据答对低，先查 citation 和原文。判定门槛使用整数分子分母，报告保留基线与候选版本。",
      lesson:"evaluate",
      ops:["eval-dev","eval-holdout"],
      request:{method:"POST",path:"/ask",payload:{question:"团队版操作日志保留多久？",version:"v2"}}
    },
    "latency":{
      title:"定位慢请求并控制超时重试",duration:"40–60 分钟",file:"project_app.py",symbol:"limit_attempt",
      task:"模型每次要 400ms，业务只留给它 100ms。现有代码会按固定时限重试两次。把每次调用限制在同一个截止时间内，耗尽后返回检索到的原文。",
      steps:[
        "复现 400ms 模型延迟、100ms 预算的请求。在追踪中看模型尝试和每次获得的时限。",
        "实现 limit_attempt。每次用 deadline−now 重算剩余毫秒，单次最多 250ms，最多两次；到期后返回 0。",
        "做两组对照：模拟慢检索和慢模型，再跑 12 次真实 HTTP 请求，核对 p95 和 5xx。"
      ],
      check:"独立验收用两档预算，验证每档均只尝试一次，超时仍带原文。另验证正常请求及慢检索轨迹。",
      hint:"deadline 和 now 的单位是秒，时限要转换成毫秒。向下取整后可能余下零点几毫秒，不能凭空多给上游时间。",
      lesson:"system-design",
      ops:["load"],
      request:{method:"POST",path:"/ask",payload:{question:"个人版的退款期限是多少？",version:"v1"},fault:"model-slow",delay:400,budget:100}
    },
    "release":{
      title:"检测通过后交付预发布构件",duration:"35–55 分钟",file:"project_policy.json",symbol:"",
      task:"把开发文件变成可追溯的发布版。验收读取运行中的服务，部署绑定源码哈希，并在独立端口做冒烟请求。",
      steps:[
        "先提交前几个实战的代码和发布策略，确保留出集、工具重放与延迟检查可通过。",
        "点击「检测并发布候选」。程序先跑 HTTP 检测与回归，再把同一份代码固化成构件，指针只在通过后切换。",
        "在预发布环境发送请求，对照实际的 X-App-Build、源码摘要和引用。此后修改开发文件，预发布仍读取此前固化的构件。"
      ],
      check:"验收检查预发布服务的实读版本与候选哈希一致，并要求 v2 冒烟请求引用正确。",
      hint:"遇到发布失败先看具体检测报告。用 GET /health 取得构件，不以页面按钮的颜色判断是否部署。",
      lesson:"release-ci",ops:["deploy","audit"],
      request:{method:"GET",path:"/health",target:"stage"}
    },
    "incident":{
      title:"复现上线退步并回滚",duration:"30–45 分钟",
      task:"一次演练发布把 v2 退款重新答成了 v1。你能用请求 ID 和构件日志找到事故版本，并确认恢复的服务真的读回了正确证据。",
      steps:[
        "在预发布点「注入演练回归」，发 v2 退款请求。保留引用、请求 ID 和 X-App-Build。",
        "确认故障后回滚到稳定版，再发送相同请求。对照 /health、实际回答与发布日志。",
        "运行事故核验，导出记录。交接时写出告警可用的数据、谁执行回退、以及恢复后的验证请求。"
      ],
      check:"核验会读取真实发布日志中的注入和回滚，并发请求验证稳定版与正确引用。",
      hint:"切换指针是发布动作，恢复证据来自切换之后的一条成功请求。对照同一个输入的两份响应。",
      lesson:"day-90",ops:["inject","rollback","audit"],
      request:{method:"POST",path:"/ask",target:"stage",payload:{question:"个人套餐付款后，最迟多久内申请退款？",version:"v2"}}
    }
  }
};
