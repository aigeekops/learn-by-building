"use strict";
(() => {
  const U=window.WorkbenchUI,C=window.WorkbenchCoding,Models=window.WorkbenchModels,plans=window.WorkbenchStudioPlan;
  const files=window.AIEW_PROJECT_FILES, suites=JSON.parse(files["data/studio-eval.json"]);
  const {h,icon}=U, $=id=>document.getElementById(id);
  const tabs={build:"开发",eval:"评测",deploy:"部署",debug:"排查"};
  const sessions=new Map();
  let ctx,project,tab;
  const codeName=id=>"studio_"+id+".py";
  const solution=id=>"studio_solution_"+id+".py";
  const path=(id="",page="build")=>"#/studio"+(id?"/"+id+"/"+page:"");
  function lesson(course,id){
    const learningHome=document.querySelector('meta[name="lbb-home"]')?.content;
    const url=new URL(learningHome||"https://aigeekops.github.io/learn-by-building/",document.baseURI);
    url.searchParams.set("application",course);
    url.searchParams.set("lesson",id);
    return url.href;
  }
  const fsdlRuns={early:{label:"看发布门禁拦住候选",epochs:1},trained:{label:"训练达标后发布并回滚",epochs:100}};
  const fsdl={busy:false,reports:{},message:""};
  const fsdlReceipt=id=>"fsdl-results/"+id+"/receipt.json";
  const fsdlCommand=id=>"python3 -B lbb_fsdl.py --epochs "+fsdlRuns[id].epochs+" --output fsdl-results/"+id;
  const json=value=>JSON.stringify(value,null,2);
  const actionButton=(label,action,{primary=false,id,busy=true}={})=>
    '<button type="button" class="btn '+(primary?"primary":"soft")+'" data-action="studio-'+action+'"'+
    (id?' data-id="'+h(id)+'"':"")+(busy?" data-studio-busy":"")+'>'+h(label)+'</button>';
  const knownErrors={
    holdout_required:"当前代码、数据和模型尚无通过的留出集回执。回评测页跑留出集。",
    stage_empty:"这个项目尚未部署。先通过留出集，再发布。",
    healthy_release_required:"先部署一个通过评测的正常版本。",
    previous_release_required:"没有可回滚的上一个构件。",
    rollback_drill_first:"请先回滚正在运行的故障演练。",
    service_unreachable:"项目 HTTP 服务未响应。请看终端或重启服务环境。"
  };
  const displayErrors={
    no_passage:"指定版本没有可用片段。",citation_invalid:"模型引用未通过原文校验。",model_abstained:"模型未找到足够证据。",
    warehouse_scope:"当前实训身份无权访问该仓库。",tool_rejected:"模型提出的工具或 SKU 超出本次任务。",vendor_timeout:"报价超时，已停止重试。",
    model_bad_json:"模型结果无法解析。服务停在校验前。",model_timeout:"模型调用在预算内没有返回。",
    model_changed:"该构件需要评测时使用的模型连接。",model_auth:"模型供应商拒绝鉴权。",
    model_rate_limit:"模型供应商限流。",total_mismatch:"明细金额与总金额不一致，转人工复核。",
    learner_syntax:"学员文件暂有语法错误。",learner_runtime:"学员文件运行异常。",draft_not_found:"该 intent 下没有草稿。",
    intent_conflict:"同一业务键已用于不同参数，请核对后再提交。",draft_already_closed:"草稿已进入终结状态。",
    order_id:"订单号和原文证据未对齐。",currency:"币种缺失、冲突或与原文不符。",line_coverage:"明细行未完整覆盖。"
  };
  function session(id){
    if(!sessions.has(id)){
      sessions.set(id,{id,target:"dev",fault:"",surface:"request",file:codeName(id),sample:0,input:json(suites[id].public[0].input),
        responses:{},traces:{},metrics:{},reports:{},release:null,previous:null,busy:false,message:""});
    }
    return sessions.get(id);
  }
  function catalog(id,page){
    return '<div class="side-intro"><span class="side-title">项目开发</span></div>'+
      '<a class="start-btn studio-all" href="'+path()+'">'+icon("compass",17)+'全部项目</a>'+
      Object.entries(plans).map(([key,item])=>
        '<div class="studio-side-project"><a class="lesson-link" href="'+path(key)+'" '+(key===id?'aria-current="page"':"")+'>'+
        icon(item.icon,17)+h(item.name)+'</a>'+
        (key===id?'<div class="studio-side-tabs">'+Object.entries(tabs).map(([slug,label])=>
          '<a href="'+path(key,slug)+'" '+(page===slug?'aria-current="step"':"")+'>'+h(label)+'</a>').join("")+'</div>':"")+
        '</div>').join("")+
      '<a class="lesson-link" href="'+path("fsdl")+'" '+(id==="fsdl"?'aria-current="page"':"")+'>'+icon("code",17)+'FSDL 模型发布实验</a>'+
      '<div class="side-foot studio-more"><a href="#/route">课程与职业路线</a><a href="#/project/api">工单助手专题</a><a href="./practicum.zip" download>下载全部练习代码</a></div>';
  }
  function hub(){
    return '<section class="studio-hub"><header><h1>AI Engineering 实战项目</h1>'+
      '<p>从一份能运行的起步代码开始。写 API、接模型、跑评测，发布到独立端口，再用线上故障回放检验自己的实现。</p></header>'+
      '<div class="studio-cards">'+Object.entries(plans).map(([key,item])=>
        '<article class="studio-card" data-accent="'+item.accent+'"><div class="studio-glyph">'+icon(item.icon,23)+'</div>'+
        '<h2>'+h(item.name)+'</h2><p>'+h(item.summary)+'</p>'+
        '<ol class="studio-flow" aria-label="项目流程">'+item.flow.map(word=>'<li>'+h(word)+'</li>').join("")+'</ol>'+
        '<div class="studio-card-foot"><span>'+h(item.artifact)+'</span><a class="btn primary" href="'+path(key)+'">进入项目 '+icon("right",15)+'</a></div></article>'
      ).join("")+'</div><div class="studio-hub-foot"><p>第一次做后端可以先走编程与 API 先修。准备面试、入职和跳槽时，用项目的请求记录与评测报告复盘。</p>'+
      '<div class="studio-actions"><a class="btn soft" href="#/route">打开课程与职业路线</a>'+
      '<a class="btn soft" href="'+path("fsdl")+'">FSDL 模型发布实验</a></div></div></section>';
  }
  function modelDialog(){
    return '<dialog id="studio-model-dialog" aria-labelledby="studio-model-title"><div class="studio-dialog">'+
      '<div class="modal-head"><h2 id="studio-model-title">接入自己的模型</h2>'+actionButton("关闭","close-model",{busy:false})+'</div>'+
      '<p>连接到 Chat Completions 兼容 API。启用前会向你的模型发送一次短测试。接入后，项目请求与评测都会使用这个连接。</p>'+
      '<form id="studio-model-form"><label>连接方式<select name="mode" id="studio-model-mode"><option value="direct">网页直连</option><option value="gateway">本机网关</option></select></label>'+
      '<div id="studio-model-fields"><label>Base URL<input name="base" type="url" placeholder="https://api.example.com/v1" autocomplete="off"></label>'+
      '<label>模型 ID<input name="model" type="text" placeholder="填写服务商给出的名称" maxlength="160" autocomplete="off"></label>'+
      '<label>API Key<input name="key" type="password" autocomplete="off" spellcheck="false" placeholder="本地无鉴权服务可留空"></label>'+
      '<label>输出 token 字段<select name="tokenField"><option value="max_completion_tokens">max_completion_tokens</option><option value="max_tokens">max_tokens</option></select></label>'+
      '<small>网页直连的密钥只在本页的内存中使用。刷新后回到离线样本。</small></div>'+
      '<div id="studio-gateway-help" hidden><p>按工程说明设置网关环境变量。在 index.html 所在目录执行下面的命令，再打开终端打印的地址。</p>'+
      '<pre><code>python3 -B studio_gateway.py</code></pre><a href="./practicum/STUDIO.md" target="_blank" rel="noopener">网关配置说明</a></div>'+
      '<p id="studio-model-status" role="status"></p><div class="control-row"><button class="btn primary" type="submit">测试并启用</button>'+
      actionButton("切回离线样本","clear-model",{busy:false})+'</div></form></div></dialog>';
  }
  function modelLabel(){
    const c=Models.current();
    return c.binding==="fixture"?c.label:"已连接 · "+c.label;
  }
  function actions(s){
    const group=(items)=>'<div class="studio-actions">'+items.join("")+'</div>';
    if(tab==="eval")return '<section class="studio-pane"><h2>回归评测</h2><p>先用公开集调试。部署前在当前版本和连接下跑留出集。评测逐例调用开发中的 API。</p>'+
      group([actionButton("跑公开集","eval",{primary:true,id:"public"}),actionButton("跑留出集","eval",{id:"holdout"}),actionButton("导出评测报告","report",{busy:false})])+
      '<div id="studio-report">'+reportView(s)+'</div></section>';
    if(tab==="deploy")return '<section class="studio-pane"><h2>独立预发布</h2><p>开发端口 8865，预发布端口 8866。通过评测的源码和数据会生成只读构件。修改开发区后可以继续对比预发布。</p>'+
      group([actionButton("发布当前版本","deploy",{primary:true}),actionButton("预发布冒烟","smoke"),actionButton("查看活动构件","health",{id:"stage"}),actionButton("回滚上一构件","rollback")])+
      '<div id="studio-release">'+releaseView(s)+'</div><h3>移交与独立运行</h3><p>下载当前项目源码、数据、命令行评测和 Dockerfile。可在本机启动独立服务并复用同一组冒烟请求。</p>'+
      group([actionButton("导出项目 ZIP","export"),'<a class="btn soft" href="'+path("fsdl")+'">练模型构件发布与回滚</a>'])+'</section>';
    if(tab==="debug")return '<section class="studio-pane"><h2>值班演练</h2><p>'+h(plans[project].incident)+'</p>'+
      group([actionButton("切到故障演练构件","incident",{primary:true}),actionButton("预发布冒烟","smoke"),actionButton("查请求 Trace","trace"),actionButton("看环境指标","metrics"),actionButton("回滚上一构件","rollback")])+
      '<div id="studio-release">'+releaseView(s)+'</div></section>';
    return '<section class="studio-pane"><h2>开发任务</h2><ol class="studio-tasks">'+plans[project].tasks.map(([name,body])=>
      '<li><strong>'+h(name)+'</strong><p>'+h(body)+'</p></li>').join("")+'</ol>'+
      '<div class="studio-actions">'+actionButton("打开起步代码","editor",{id:"code",busy:false})+
      '<a class="btn soft" href="'+path(project,"eval")+'">去跑评测</a></div>'+
      (plans[project].companion?'<p class="studio-note">'+h(plans[project].companion[2])+' <a href="'+
        h(lesson(...plans[project].companion.slice(0,2)))+'" target="_blank" rel="noopener">打开动手学配套课 ↗</a></p>':"")+'</section>';
  }
  function responseView(s){
    const res=s.responses[s.target],trace=s.traces[s.target],metrics=s.metrics[s.target];
    const snippet=(label,data)=>'<h3>'+h(label)+'</h3><pre tabindex="0">'+h(json(data))+'</pre>';
    return (res?'<div class="studio-http"><b data-http="'+res.status+'">HTTP '+res.status+'</b>'+
      '<span>'+h(res.path)+' · '+h(res.elapsed)+' ms</span>'+
      (res.smoke?'<strong>'+ (res.smoke.passed?"冒烟通过":"冒烟失败")+'</strong>':"")+'</div>'+
      (displayErrors[res.result.reason]?'<p>'+h(displayErrors[res.result.reason])+'</p>':"")+
      snippet("响应",res.result)+
      (res.smoke&&!res.smoke.passed?'<p>差异字段 '+h(res.smoke.missing.join("、"))+'</p>':""):
      '<p class="studio-empty">发送请求后，这里显示实际 HTTP 状态、构件和响应体。</p>')+
      (trace?snippet("请求 Trace",trace):"")+(metrics?snippet("环境指标",metrics):"");
  }
  function setupBody(s){
    const plan=plans[project];
    const fixtures=suites[project].public;
    const model=Models.current();
    const requestUI='<div class="studio-request-fields"><label>样本<select id="studio-sample">'+
      fixtures.map((x,i)=>'<option value="'+i+'" '+(s.sample===i?'selected':"")+'>'+h(project==="rag"?x.input.question:project==="agent"?"库存 "+x.input.sku+(i===2?" · 低预算":""):["单行采购单","合计对不上","缺币种"][i])+'</option>').join("")+
      '<option value="custom" '+(s.sample===undefined?'selected':"")+'>自定义请求</option></select></label>'+
      '<label for="studio-target">调用环境<select id="studio-target"><option value="dev" '+(s.target==="dev"?"selected":"")+'>开发 · 8865</option>'+
      '<option value="stage" '+(s.target==="stage"?"selected":"")+'>预发布 · 8866</option></select></label>'+
      (s.target==="dev"?'<label>故障样本<select id="studio-fault"><option value="">正常</option>'+Object.entries(plan.faults).map(([code,label])=>
          '<option value="'+code+'" '+(s.fault===code?'selected':"")+'>'+h(label)+'</option>').join("")+'</select></label>':"")+'</div>'+
      '<label for="studio-input">POST /'+project+'/run</label><textarea id="studio-input" rows="'+(project==="extract"?7:6)+'" spellcheck="false" wrap="off">'+h(s.input)+'</textarea>'+
      '<div class="studio-actions">'+actionButton("发送请求","request",{primary:true})+actionButton("查 Trace","trace")+
      (project==="agent"?actionButton("停止等待","stop-wait",{busy:false})+
        actionButton("按 intent 查草稿","draft")+actionButton("确认草稿","approve")+actionButton("取消待确认草稿","cancel"):"")+'</div>'+
      '<div id="studio-result" aria-live="polite">'+responseView(s)+'</div>';
    if(s.surface!=="editor")return requestUI;
    const editable=window.Workbench.validArtifact(s.file),source=ctx.state.drafts[s.file]??files[s.file]??"";
    const workspaceFiles=[codeName(project),solution(project),...(project==="extract"?[]:["data/studio-catalog.json"]),
      "studio_model.py","data/studio-eval.json"];
    return '<label>工程文件<select id="studio-file">'+workspaceFiles.map(name=>
        '<option '+(s.file===name?'selected':"")+'>'+h(name)+'</option>').join("")+'</select></label>'+
      '<label class="sr-only" for="studio-source">代码内容</label><textarea id="studio-source" rows="15" spellcheck="false" autocapitalize="off" wrap="off" '+(editable?"":"readonly")+
        ' maxlength="'+(s.file.endsWith(".py")?250000:18000)+'">'+h(source)+'</textarea>'+
      '<div class="studio-actions">'+(editable?
        actionButton("写入 Linux","write",{primary:true})+actionButton("从 Linux 读取","read")+(s.before!==undefined?actionButton("撤回填入参考解","undo"):""):
        s.file===solution(project)?actionButton("将参考解填入编辑器","apply-reference",{primary:true}):"")+'</div>'+
      '<p class="studio-note">'+(editable?(C.isDirty(s.file)?"编辑器里有待写入 Linux 的修改。":"也可在终端执行 vi "+h(s.file)+"。评测读取 Linux 中的实际文件。"):"参考文件，可用来对照实现和理解行为。")+'</p>'+
      '<div class="studio-note">评测命令 <code>python3 -B studio_tools.py eval --project '+project+
        ' --split public'+(model.binding==="fixture"?"":" --model "+model.binding)+'</code></div>';
  }
  function reportView(s){
    const report=s.reports[s.reportKey];
    if(!report)return '<p class="studio-empty">运行评测后可看每题实际回包、差异字段和请求 ID。</p>';
    const count=report.rows.filter(x=>x.passed).length;
    return '<div class="studio-report-summary"><strong>'+count+' / '+report.rows.length+' 通过</strong><span>p95 '+report.p95_ms+' ms</span>'+
      '<span>'+h(report.release)+'</span>'+(report.usage.input_tokens===undefined?"":'<span>'+report.usage.input_tokens+' 输入 token</span>')+'</div>'+
      '<div class="studio-report-list">'+report.rows.map(row=>'<details '+(!row.passed?"open":"")+'><summary><span class="'+(row.passed?"studio-pass":"studio-fail")+'">'+(row.passed?"通过":"失败")+'</span> '+h(row.id)+' <small>HTTP '+row.http+' · '+row.ms+' ms</small></summary>'+
        '<p>'+h(row.missing.length?"差异 "+row.missing.join("、"):"业务结果和状态符合预期。")+'</p>'+
        '<pre tabindex="0">'+h(json({expected:row.expected,actual:row.actual}))+'</pre>'+
        actionButton("查这一题的 Trace","eval-trace",{id:row.request_id})+'</details>').join("")+'</div>';
  }
  function releaseView(s){
    if(!s.release)return '<p class="studio-empty">尚无活动构件记录。</p>';
    return '<dl class="studio-release"><div><dt>活动构件</dt><dd>'+h(s.release.tag)+'</dd></div>'+
      '<div><dt>状态</dt><dd>'+h(s.release.fault?"故障演练 · "+s.release.fault:"就绪")+'</dd></div>'+
      '<div><dt>上一构件</dt><dd>'+h(s.previous?.tag||"无")+'</dd></div></dl>';
  }
  function interview(plan){
    return '<section class="studio-pane studio-interview"><h2>面试复盘</h2>'+
      plan.questions.map(([question,prompt])=>'<details><summary>'+h(question)+'</summary><p>'+h(prompt)+'</p></details>').join("")+
      '<p>带一条请求 ID、一项评测差异和一次修复后的复跑结果。讲清你改的是哪一步、实际效果怎样验证。</p></section>';
  }
  function fsdlReports(){
    const percent=value=>Number.isFinite(value)?(value*100).toFixed(1)+"%":"—";
    return Object.keys(fsdlRuns).map(id=>{
      const record=fsdl.reports[id];
      if(!record)return "";
      const checks=record.http_checks||[], predictions=checks.find(row=>row.case==="candidate_test");
      const rollback=checks.find(row=>row.case==="rollback"), damage=checks.find(row=>row.case==="bad_model_hash");
      const badInputs=checks.filter(row=>row.case==="bad_input"&&row.status===400).length;
      return '<section class="studio-fsdl-receipt"><h3>'+h(record.epochs)+' 轮 · '+(record.gate.allowed?"允许发布":"门禁拦截")+'</h3>'+
        '<dl class="studio-release"><div><dt>验证准确率</dt><dd>'+percent(record.gate.validation_accuracy)+'</dd></div>'+
        '<div><dt>训练损失比</dt><dd>'+percent(record.gate.loss_ratio)+'</dd></div>'+
        (predictions?'<div><dt>HTTP 留出题</dt><dd>'+h(predictions.correct)+' / '+h(predictions.requests)+'</dd></div>'+
          '<div><dt>无效输入</dt><dd>'+badInputs+' 次 HTTP 400</dd></div>'+
          '<div><dt>损坏构件</dt><dd>'+(damage?.rejected?"已拦截":"请检查回执")+'</dd></div>'+
          '<div><dt>回滚校验</dt><dd>'+(rollback?.same_response_as_baseline?"恢复基线响应":"请检查回执")+'</dd></div>':"")+'</dl>'+
        actionButton("下载这份回执","fsdl-download",{id,busy:false})+'</section>';
    }).join("");
  }
  function fsdlView(){
    return '<div class="studio-work"><header class="studio-head"><div><a href="'+path()+'">全部项目</a>'+
      '<h1>FSDL 模型发布实验</h1><p>从动手学的配套实验出发，训练一个条纹分类器并沿 HTTP 回执核对构件切换。</p></div>'+
      '<a class="btn soft" href="'+h(lesson("fsdl","fsdl-project-serve"))+'" target="_blank" rel="noopener">打开配套课 ↗</a></header>'+
      '<p id="studio-fsdl-status" class="studio-status" role="status">'+h(fsdl.message)+'</p>'+
      '<div class="studio-grid"><div class="studio-console-column">'+C.consoleView()+
      '<p id="terminal-notice" class="studio-terminal-notice" role="status"></p></div>'+
      '<section class="studio-pane studio-api"><h2>用两次训练检验部署门禁</h2>'+
      '<p>两次用同一组合成的 8×8 图片。按生成组划分训练、验证和留出。发布条件是验证准确率至少 95%，且末次训练损失至多为首轮的 20%。</p>'+
      '<ol class="studio-tasks">'+Object.entries(fsdlRuns).map(([id,item])=>'<li><strong>'+h(item.label)+'</strong>'+
        '<pre><code>'+h(fsdlCommand(id))+'</code></pre>'+actionButton("填入终端","fsdl-command",{id})+'</li>').join("")+'</ol>'+
      '<p>填入后按 Enter。对比两份回执，解释验证准确率相同时，发布决定为何可能不同。通过后核对留出请求、损坏构件与回滚响应。</p>'+
      '<div class="studio-actions">'+actionButton("读取实验回执","fsdl-read",{primary:true})+
      '<a class="btn soft" href="./practicum/lbb_fsdl.py" download>下载实验源码</a></div>'+
      '<div id="studio-fsdl-reports" aria-live="polite">'+fsdlReports()+'</div></section></div></div>';
  }
  function updateFsdl(){
    if(project!=="fsdl")return;
    $("studio-fsdl-status").textContent=fsdl.message;
    $("studio-fsdl-reports").innerHTML=fsdlReports();
    document.querySelectorAll("[data-studio-busy]").forEach(button=>button.disabled=fsdl.busy);
  }
  async function fsdlAction(name,id){
    if(fsdl.busy)return;
    if(name==="fsdl-download"){
      if(Object.hasOwn(fsdl.reports,id))U.saveFile(json(fsdl.reports[id]),"application/json","fsdl-"+id+"-receipt.json");
      return;
    }
    if(name==="fsdl-command"&&!Object.hasOwn(fsdlRuns,id))return;
    if(!["fsdl-command","fsdl-read"].includes(name))return;
    fsdl.busy=true;
    fsdl.message=name==="fsdl-command"?"正在准备 Linux 命令…":"正在读取 Linux 的实验输出…";
    updateFsdl();
    try{
      if(name==="fsdl-command"){
        await C.insertCommand(fsdlCommand(id));
        fsdl.message="命令已填入。按 Enter 运行，结束后读取回执。";
      }else{
        const engine=await C.runtime();
        const names=Object.keys(fsdlRuns);
        const output=await engine.readArtifacts(names.map(fsdlReceipt));
        fsdl.reports={};
        for(const run of names){
          if(!output[fsdlReceipt(run)])continue;
          try{
            const record=JSON.parse(output[fsdlReceipt(run)]);
            if(typeof record?.gate?.allowed==="boolean"&&Array.isArray(record.http_checks)&&
                record.http_checks.every(row=>typeof row?.case==="string"))fsdl.reports[run]=record;
          }catch{/* An unfinished receipt is absent from the result. */}
        }
        const count=Object.keys(fsdl.reports).length;
        fsdl.message=count?"已读取 "+count+" 份实际回执。":"先在终端执行实验命令，生成 receipt.json 后再读取。";
      }
    }catch(error){fsdl.message=error.message;}
    finally{fsdl.busy=false;updateFsdl();}
  }
  function view(state,save,id,page){
    project=id;tab=page;ctx={state,save};
    if(!id)return hub();
    if(id==="fsdl")return fsdlView();
    const s=session(id),plan=plans[id];
    return '<div class="studio-work"><header class="studio-head"><div><a href="'+path()+'">全部项目</a><h1>'+h(plan.name)+'</h1><p>'+h(plan.summary)+'</p></div>'+
      '<div class="studio-connection"><span id="studio-model-label">'+h(modelLabel())+'</span>'+actionButton("接入模型","model",{busy:false})+'</div></header>'+
      '<nav class="studio-tabs" aria-label="项目阶段">'+Object.entries(tabs).map(([key,label])=>
        '<a href="'+path(id,key)+'" '+(key===tab?'aria-current="page"':"")+'>'+h(label)+'</a>').join("")+'</nav>'+
      '<p id="studio-status" class="studio-status" role="status">'+h(s.message)+'</p>'+
      '<div class="studio-grid"><div class="studio-console-column">'+C.consoleView()+
      '<p id="terminal-notice" class="studio-terminal-notice" role="status"></p>'+
      '<div class="studio-instructions">'+actions(s)+'</div></div>'+
      '<section class="studio-pane studio-api"><div class="studio-api-tabs">'+
      actionButton("请求与响应","editor",{id:"request",busy:false})+actionButton("编辑代码","editor",{id:"keep",busy:false})+'</div>'+
      '<div id="studio-api-body">'+setupBody(s)+'</div></section></div>'+
      (tab==="debug"?interview(plan):"")+modelDialog()+'</div>';
  }
  function attach(state,save,id){
    if(!id)return;
    C.attach(state,save,"foundations-code","work",()=>{},false);
    if(id==="fsdl"){updateFsdl();return;}
    refresh(session(id));
  }
  function refresh(s){
    if(s.id!==project)return;
    const replace=(id,value)=>{if($(id))$(id).innerHTML=value;};
    replace("studio-report",reportView(s));
    replace("studio-release",releaseView(s));
    replace("studio-result",responseView(s));
    if($("studio-model-label"))$("studio-model-label").textContent=modelLabel();
    if($("studio-status"))$("studio-status").textContent=s.message;
    document.querySelectorAll('[data-action="studio-stop-wait"]').forEach(button=>button.hidden=!s.waiting);
    document.querySelectorAll("[data-studio-busy]").forEach(button=>button.disabled=s.busy);
    document.querySelectorAll(".studio-api-tabs button").forEach(button=>
      button.setAttribute("aria-pressed",String(s.surface===(button.dataset.id==="request"?"request":"editor"))));
  }
  function refreshAPI(s){
    if(s.id!==project||!$("studio-api-body"))return;
    $("studio-api-body").innerHTML=setupBody(s);refresh(s);
  }
  async function perform(s,label,run,waiting=null){
    if(s.busy)return;
    const operation={};
    const active=()=>s.operation===operation;
    s.busy=true;s.operation=operation;s.waiting=waiting;s.message=label;refresh(s);
    try{
      const engine=await C.runtime();
      if(!active())return;
      const message=await run(engine,active);
      if(active())s.message=message||"操作完成。";
    }catch(error){
      const msg=error?.message||"操作失败";
      if(active())s.message=knownErrors[msg]||msg;
    }finally{
      if(active()){s.busy=false;s.operation=null;s.waiting=null;refresh(s);}
    }
  }
  function pending(s){
    if(C.isDirty(codeName(s.id))||(s.id!=="extract"&&C.isDirty("data/studio-catalog.json"))){
      s.message="有草稿待写入 Linux。请先保存，或从 Linux 读取当前文件。";refresh(s);return true;
    }
    return false;
  }
  function useTarget(s,target){
    s.target=target;s.surface="request";refreshAPI(s);
  }
  function parseInput(s){
    const value=JSON.parse(s.input);
    if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("请求体需要一个 JSON 对象。");
    return value;
  }
  function headers(s,binding){
    return {"Content-Type":"application/json","X-Lab-Model":binding,...(s.target==="dev"&&s.fault?{"X-Lab-Fault":s.fault}:{})};
  }
  function keepResponse(s,target,path,res){
    const result=JSON.parse(res.body);
    s.traces[target]=null;
    s.responses[target]={...res,path,result};
    return result;
  }
  function track(s,key,engine,requestId){
    return engine.studioRequest(s.id,key,"/trace?request_id="+encodeURIComponent(requestId)).then(res=>{
      if(res.status!==200)throw new Error("找不到此请求的 Trace。请重发一次。");
      s.traces[key]=JSON.parse(res.body);
    });
  }
  function saveSource(s,text){
    const name=s.file;
    ctx.state.drafts[name]=text;
    C.markDirty(name,true);ctx.save();
  }
  async function action(name,button){
    if(!project)return;
    if(project==="fsdl"){await fsdlAction(name,button.dataset.id);return;}
    const s=session(project), id=button.dataset.id;
    if(name==="model"||name==="close-model"){
      const dialog=$("studio-model-dialog");
      if(name==="model")dialog.showModal();else dialog.close();
      return;
    }
    if(name==="clear-model"){
      Models.clear();$("studio-model-status").textContent="已切回离线模型样本。";refresh(s);return;
    }
    if(name==="editor"){
      s.surface=id==="request"?"request":"editor";if(id==="code")s.file=codeName(s.id);
      refreshAPI(s);return;
    }
    if(name==="apply-reference"||name==="undo"){
      const editor=codeName(s.id);
      s.file=editor;
      const previous=ctx.state.drafts[editor]??files[editor];
      const next=name==="undo"?s.before:files[solution(s.id)];
      if(next===undefined)return;
      s.before=name==="undo"?undefined:previous;
      saveSource(s,next);s.surface="editor";refreshAPI(s);return;
    }
    if(name==="report"){
      const record=s.reports[s.reportKey];
      if(record)U.saveFile(json(record),"application/json","ai-lab-"+s.id+"-"+record.split+".json");
      else {s.message="先运行一次评测。";refresh(s);}
      return;
    }
    if(name==="stop-wait"&&s.waiting){
      const {intent,target}=s.waiting;
      s.operation=null;s.waiting=null;s.busy=false;
      s.traces[target]=null;s.responses[target]=null;
      s.message="已停止等待。写入状态待核对，请按原 intent 查草稿"+(intent?"（"+intent+"）":"")+"。";
      refresh(s);return;
    }
    const binding=Models.current().binding;
    if(name==="write"||name==="read"){
      const file=s.file,value=$("studio-source")?.value,state=ctx.state,save=ctx.save;
      await perform(s,name==="write"?"正在写入 Linux…":"正在读取 Linux…",async engine=>{
        if(name==="write")await engine.writeArtifact(file,value);
        const text=name==="write"?value:await engine.readArtifact(file);
        state.drafts[file]=text;C.markDirty(file,false);save();
        if(s.file===file&&s.id===project&&$("studio-source"))$("studio-source").value=text;
        if(s.file===file&&s.id===project&&$("studio-source"))refreshAPI(s);
        return name==="write"?"已写入。下一次请求将读取新代码。":"已同步 Linux 文件。";
      });return;
    }
    if(["request","eval","deploy","export"].includes(name)&&pending(s))return;
    if(["request","draft","approve","cancel"].includes(name)){
      let input;
      try{input=parseInput(s);}catch{ s.message="请求体需要一个合法的 JSON 对象。";refresh(s);return;}
      const target=s.target, header=headers(s,binding);
      const endpoint=name==="request"?"/run":name==="draft"?"/draft?intent="+encodeURIComponent(input.intent||""):"/"+name;
      const payload=name==="request"?input:name==="draft"?null:{intent:input.intent,confirmed:true};
      const waiting=s.id==="agent"&&name==="request"?{intent:typeof input.intent==="string"?input.intent.slice(0,80):"",target}:null;
      await perform(s,"正在向项目 API 发送请求…",async (engine,active)=>{
        const options={headers:header,...(payload?{method:"POST",body:JSON.stringify(payload)}:{})};
        const response=await engine.studioRequest(s.id,target,endpoint,options);
        if(!active())return;
        keepResponse(s,target,"/"+s.id+endpoint,response);
        return "已收到 "+(target==="stage"?"预发布":"开发环境")+"响应。";
      },waiting);return;
    }
    if(name==="trace"||name==="eval-trace"||name==="metrics"){
      const target=name==="eval-trace"?"dev":s.target;
      const key=name==="eval-trace"?id:s.responses[target]?.result?.request_id;
      if(name!=="metrics"&&!key){s.message="先发请求或运行一次冒烟测试，再按请求 ID 查 Trace。";refresh(s);return;}
      useTarget(s,target);
      await perform(s,"正在读取服务观测数据…",async engine=>{
        if(name==="metrics"){
          const response=await engine.studioRequest(s.id,target,"/metrics");
          s.metrics[target]=JSON.parse(response.body);
        }else await track(s,target,engine,key);
        return name==="metrics"?"已读取当前环境的指标。":"已按 ID 查到这一次调用。";
      });return;
    }
    if(name==="health"){
      await perform(s,"正在读取预发布构件…",async engine=>{
        const response=await engine.studioRequest(s.id,"stage","/health");
        const info=JSON.parse(response.body);
        if(response.status!==200)throw new Error(info.reason);
        s.release=info.active;s.previous=info.previous;
        return "已读取活动构件。";
      });return;
    }
    if(name==="eval"){
      await perform(s,"正在跑 "+(id==="holdout"?"留出":"公开")+"评测集，每题会请求开发服务…",async engine=>{
        const report=await engine.studioAction(s.id,"eval",{split:id,binding});
        s.reports[id]=report;s.reportKey=id;
        return report.passed?(id==="holdout"?"留出集通过，可以部署当前版本。":"公开集通过，下一步跑留出集。"):"有失败样本，展开检查字段与 Trace。";
      });return;
    }
    if(name==="export"){
      await perform(s,"正在打包 Linux 中的当前项目…",async engine=>{
        const record=await engine.studioAction(s.id,"export",{binding});
        U.saveFile(Uint8Array.from(atob(record.base64),c=>c.charCodeAt(0)),"application/zip",record.name);
        return "已导出独立项目。";
      });return;
    }
    if(["deploy","smoke","incident","rollback"].includes(name)){
      useTarget(s,"stage");
      await perform(s,"正在操作预发布环境…",async engine=>{
        if(name!=="smoke"){
          const result=await engine.studioAction(s.id,name,{binding,target:"stage"});
          s.release=result.active;s.previous=result.previous;
          if(s.id===project)refresh(s);
        }
        const smoke=await engine.studioAction(s.id,"smoke",{binding,target:"stage"});
        const res=keepResponse(s,"stage","/"+s.id+"/run",smoke);
        await track(s,"stage",engine,res.request_id);
        return smoke.smoke.passed?"预发布冒烟通过。":"预发布冒烟失败，检查响应与 Trace。";
      });
    }
  }
  function input(el){
    if(!project||project==="fsdl")return;
    const s=session(project);
    if(el.id==="studio-input"){s.input=el.value;s.sample=undefined;$("studio-sample").value="custom";}
    if(el.id==="studio-source")saveSource(s,el.value);
  }
  function change(el){
    if(!project||project==="fsdl")return;
    const s=session(project);
    if(el.id==="studio-file"){s.file=el.value;refreshAPI(s);}
    if(el.id==="studio-target"){s.target=el.value;refreshAPI(s);}
    if(el.id==="studio-fault")s.fault=el.value;
    if(el.id==="studio-sample"&&el.value!=="custom"){
      s.sample=Number(el.value);
      s.input=json(suites[project].public[s.sample].input);$("studio-input").value=s.input;
    }
    if(el.id==="studio-model-mode"){
      $("studio-model-fields").hidden=el.value==="gateway";$("studio-gateway-help").hidden=el.value!=="gateway";
      $("studio-model-fields").querySelectorAll("input,select").forEach(field=>field.disabled=el.value==="gateway");
    }
  }
  async function model(form){
    const data=Object.fromEntries(new FormData(form));
    form.elements.key.value="";
    const status=$("studio-model-status"),button=form.querySelector('button[type="submit"]');
    button.disabled=true;status.textContent="正在发送一次模型测试请求…";
    try{
      const connection=await Models.connect(data);
      status.textContent="连接成功 "+connection.label+"。可以重跑项目请求和评测。";
      if(Object.hasOwn(plans,project))refresh(session(project));
    }catch(error){status.textContent=error.message;}
    finally{button.disabled=false;}
  }
  window.WorkbenchStudio={view,catalog,attach,path,action,input,change,model};
})();
