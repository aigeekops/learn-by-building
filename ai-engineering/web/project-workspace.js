"use strict";
(() => {
  const M=window.Workbench,U=window.WorkbenchUI,C=window.WorkbenchCoding;
  const {h,icon}=U;
  const {phases,cases}=window.WorkbenchProjectPlan;
  const files=window.AIEW_PROJECT_FILES;
  const $=id=>document.getElementById(id);
  const fileNames=["project_app.py","project_policy.json","ticketserver.py","project_tools.py","reference.py",
    "project_complete.py","data/policies.json","data/dev.json","data/holdout.json"];
  const routes=[
    ["GET","/health"],["POST","/ask"],["POST","/drafts"],["GET","/metrics"],["GET","/draft"]
  ];
  const faults={
    clean:"正常", "invalid-output":"模型字段错误","invented-source":"无效引用","timeout-first":"首次模型超时",
    "model-slow":"慢模型","retrieval-slow":"慢检索","lost-receipt":"写入后丢回执"
  };
  const operations={
    "eval-dev":["跑开发集","eval","dev"],"eval-holdout":["跑留出集","eval","holdout"],load:["发 12 次请求","load"],
    deploy:["检测并发布候选","deploy"],audit:["读取发布记录","audit"],inject:["注入演练回归","inject"],
    rollback:["回滚到稳定版","rollback"]
  };
  let current="api",tab="terminal",file="project_app.py",ctx,busy=false;
  const sessions={};
  function freshRequest(id){
    const preset=cases[id].request;
    const body=preset.payload?{...preset.payload}:null;
    if(body?.request_key)body.request_key="ticket-"+Date.now().toString(36);
    return {target:preset.target||"dev",route:preset.method+" "+preset.path,
      body:JSON.stringify(body||{},null,2),fault:preset.fault||"clean",delay:preset.delay??320,budget:preset.budget??250,key:""};
  }
  function getSession(id=current){
    if(!sessions[id])sessions[id]={form:freshRequest(id),result:null,trace:null,message:"服务尚未启动。",checks:null};
    return sessions[id];
  }
  const statusLabel=record=>record?.passed?"已通过":record?"待修订":"待实作";
  function catalog(state,id){
    const count=Object.values(state.projectChecks).filter(r=>r.passed).length;
    return `<div class="side-intro"><span class="side-title">实战场景</span><span class="count">${count} / ${Object.keys(cases).length}</span></div><nav class="project-index" aria-label="实战场景">${phases.map(group=>
      `<section><h2>${h(group.title)}</h2>${group.cases.map(key=>{
        const r=state.projectChecks[key],active=key===id;
        return `<a href="${M.projectPath(key)}" ${active?'aria-current="page"':""}><span class="scenario-mark ${r?.passed?"done":""}" aria-label="${statusLabel(r)}">${r?.passed?icon("check",12):""}</span>${h(cases[key].title)}</a>`;
      }).join("")}</section>`
    ).join("")}</nav><div class="side-foot"><a href="#/route">${icon("book",15)}课程与职业路线</a></div>`;
  }

  function brief(info){
    const phase=phases.find(group=>group.cases.includes(current));
    return `<header class="project-heading"><p>${h(phase.title)} <span aria-hidden="true">/</span> ${h(info.duration)}</p>
      <h1>${h(info.title)}</h1><p class="project-task">${h(info.task)}</p></header>`;
  }
  function requestFields(form){
    const [,path]=form.route.split(" ");
    const post=form.route.startsWith("POST");
    return `<fieldset class="request-fields"><legend>发送给服务的请求</legend>
      <div class="request-target"><label>环境<select id="project-target" data-project-field="target"><option value="dev" ${form.target==="dev"?"selected":""}>开发 · 8765</option><option value="stage" ${form.target==="stage"?"selected":""}>预发布 · 8766</option></select></label>
      <label>接口<select id="project-endpoint" data-project-field="route">${routes.map(([method,url])=>{const v=method+" "+url;return `<option ${v===form.route?"selected":""}>${h(v)}</option>`;}).join("")}</select></label></div>
      ${post?`<label class="field">JSON 请求体<textarea id="project-request" rows="5" maxlength="13500" spellcheck="false" data-project-field="body">${h(form.body)}</textarea></label>
      <details class="project-fault" ${form.fault!=="clean"?"open":""}><summary>测试故障与时间预算</summary><div class="fault-grid">
        <label>故障<select data-project-field="fault" id="project-fault">${Object.entries(faults).map(([k,label])=>`<option value="${k}" ${k===form.fault?"selected":""}>${label}</option>`).join("")}</select></label>
        <label>延迟（ms）<input type="number" min="0" max="800" data-project-field="delay" value="${h(form.delay)}"></label>
        <label>模型预算（ms）<input type="number" min="20" max="2000" data-project-field="budget" value="${h(form.budget)}"></label>
      </div></details>`:path==="/draft"?`<label class="field">请求键<input id="project-lookup" data-project-field="key" value="${h(form.key)}" maxlength="120"></label>`:""}
      </fieldset><div class="control-row project-request-actions"><button class="btn primary" type="submit" data-project-busy>发送请求</button><button class="btn soft" type="button" data-action="project-reproduce" data-project-busy>复现本场景</button></div>`;
  }
  const jsonText=value=>JSON.stringify(value,null,2);
  function decodeResponse(response){
    try{return JSON.parse(response.body);}catch{return response.body;}
  }
  function responseView(session){
    if(!session.result)return '<p class="empty">启动服务后可查看真实 HTTP 状态、响应体和请求 ID。</p>';
    const r=session.result,body=decodeResponse(r),status=r.status>=400?"problem":"ok";
    return `<div class="http-response"><div class="http-meta"><strong class="${status}">HTTP ${r.status}</strong>
      <span>${h(r.target==="stage"?"预发布":"开发")}</span><span>${r.elapsed} ms</span>${r.headers["x-app-build"]?`<code>${h(r.headers["x-app-build"])}</code>`:""}</div>
      <pre><code>${h(typeof body==="string"?body:jsonText(body))}</code></pre>
      <p class="http-id">${r.headers["x-request-id"]?"请求 ID "+h(r.headers["x-request-id"]):""}</p>
      ${r.method==="POST"&&r.headers["x-request-id"]?'<button class="btn soft" data-action="project-trace" data-project-busy>读取请求追踪</button>':""}</div>`;
  }
  function guide(info){
    const path=M.path(info.lesson);
    return `<section class="project-guide"><h2>按这三步交付</h2><ol>${info.steps.map(step=>"<li>"+h(step)+"</li>").join("")}</ol>
      <p class="project-criterion"><strong>怎样算完成</strong><br>${h(info.check)}</p>
      <details><summary>卡住时看提示</summary><p>${h(info.hint)}</p></details>
      <a href="${path}">查原理与练习</a> <a class="project-template-download" href="./practicum.zip" download>下载起步包</a></section>`;
  }
  function commandLine(scenario){
    return "python3 -B project_tools.py verify "+scenario;
  }
  function commandShelf(scenario){
    return `<div class="project-command">
      <code>${h(commandLine(scenario))}</code><button class="btn text-btn" data-action="project-command" data-project-busy>填入终端</button></div>`;
  }
  function codeValue(state,name){
    return state.drafts[name]??files[name]??"";
  }
  function editor(state){
    const editable=M.validArtifact(file);
    const name=editable?"文件编辑器":"只读工程资料";
    return `<div class="project-file-bar"><label>${name} <select id="project-file">${fileNames.map(path=>`<option ${path===file?"selected":""}>${h(path)}</option>`).join("")}</select></label>
     <span id="project-dirty">${editable&&C.isDirty(file)?"草稿待写入":" "}</span></div>
     <label class="sr-only" for="project-source">源代码</label><textarea id="project-source" rows="16" wrap="off" maxlength="${file.endsWith(".py")?250000:18000}" spellcheck="false" ${editable?"":"readonly"}>${h(codeValue(state,file))}</textarea>
     <div class="control-row project-editor-actions">${editable?'<button class="btn primary" data-action="project-write" data-project-busy>写入并生效</button><button class="btn soft" data-action="project-read" data-project-busy>读取运行文件</button>':""}
     <button class="btn text-btn" data-action="project-download-file">下载此文件</button></div>
     <p class="project-subnote">保存后下一条开发请求读取新构件。需要定位语法错误时运行 GET /health。</p>`;
  }
  function traceView(trace,logs){
    const logView=`<button class="btn soft" data-action="project-logs" data-project-busy>刷新服务日志</button>
      ${logs?`<details class="project-log" open><summary>当前环境最近的服务日志</summary><pre class="code-block"><code>${h(logs)}</code></pre></details>`:""}`;
    if(!trace)return '<p class="empty">发送 POST 请求，再读取同一条请求的追踪。</p>'+logView;
    const spans=Array.isArray(trace.steps)?trace.steps:[];
    return `<div class="trace-caption"><strong>${h(trace.request_id||"")}</strong><code>${h(trace.build||"")}</code><span>服务端 ${h(trace.duration_ms)} ms</span></div>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>阶段</th><th>ms</th><th>字段</th></tr></thead>
      <tbody>${spans.map(row=>{const {stage,ms,...detail}=row;return `<tr><th>${h(stage)}</th><td>${h(ms)}</td><td>${h(JSON.stringify(detail))}</td></tr>`;}).join("")}</tbody></table></div>${logView}`;
  }
  function checksView(data){
    if(!data)return '<p class="empty">运行一次核验。失败项会显示该接口实际返回的值。</p>';
    const rows=data.checks||[];
    return `${rows.length?`<ul class="project-checks">${rows.map(row=>`<li><span class="${row.ok?"ok":"retry"}">${row.ok?"通过":"修订"}</span><div><strong>${h(row.name)}</strong><p>${h(row.evidence)}</p></div></li>`).join("")}</ul>`:""}${data.digest?`<p class="project-subnote">源码摘要 <code>${h(data.digest.slice(0,16))}</code></p>`:""}`;
  }
  function metricsView(data){
    if(data?.split){
      const metrics=[["检索命中",data.hit],["有据答对",data.grounded],["资料不足拒答",data.refusal],["接口拒绝",data.invalid]];
      return `<div class="project-metrics">${metrics.map(([name,s])=>`<div><span>${h(name)}</span><strong>${s?s.join(" / "):"—"}</strong></div>`).join("")}</div>
      <p class="project-subnote">${data.split==="dev"?"开发集":"留出集"} · 回退题 ${h(data.regressions.join(", ")||"0")}</p>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>样例</th><th>真值</th><th>HTTP</th><th>出处</th><th>验收</th></tr></thead>
      <tbody>${data.rows.map(r=>`<tr><td>${h(r.id)}</td><td>${h({answerable:"可答",unsupported:"缺证据",invalid:"非法请求"}[r.kind])}</td><td>${h(r.http)}</td><td>${h(r.citation||"—")}</td><td>${r.passed?"通过":"修订"}</td></tr>`).join("")}</tbody></table></div>`;
    }
    if(Number.isFinite(data?.p95_ms)){
      return `<div class="project-metrics">${[["请求量",data.requests],["P50",data.p50_ms+" ms"],["P95",data.p95_ms+" ms"],["5xx",data.server_errors]].map(([k,v])=>`<div><span>${k}</span><strong>${h(v)}</strong></div>`).join("")}</div>
        <p class="project-subnote">${data.workers} 路并行，${data.requests_per_second} 请求/秒。用每条请求的 ID 查服务端轨迹。此结果基于当前浏览器的教学负载。</p>`;
    }
    return "";
  }
  function toolView(session,state){
    const data=session.checks||state.projectChecks[current];
    if(tab==="editor")return editor(state);
    if(tab==="trace")return traceView(session.trace,session.logs);
    if(tab==="checks")return checksView(data)+metricsView(session.metrics||data?.report)+
      (session.metrics||data?.report?'<button class="btn soft" data-action="project-metrics-export">导出检测明细</button>':"")+
      (session.published?'<button class="btn primary" data-action="project-smoke" data-project-busy>请求预发布 API</button>':"")+
      (session.operation?'<pre class="code-block">'+h(jsonText(session.operation))+'</pre>':"");
    return "";
  }
  function view(state,id){
    const changed=current!==id;
    current=cases[id]?id:"api";
    if(changed){file=cases[current].file||"project_app.py";tab="terminal";}
    const info=cases[current],session=getSession();
    return `<div class="project-page">${brief(info)}<div class="project-toolbar"><div class="control-row">
      <button class="btn primary" data-action="project-launch" data-project-busy>${icon("play",16)}启动服务</button>
      <button class="btn soft" data-action="project-verify" data-project-busy>核验本场景</button>
      ${info.file?`<button class="btn soft" data-action="project-open-code">${icon("code",15)}编辑实现</button>`:""}
      <button class="btn text-btn" data-action="project-export" data-project-busy>${icon("download",15)}导出当前工程</button></div>
      <span id="project-runtime" role="status">${h(session.message)}</span></div>
      <div class="project-grid"><div class="project-left"><section class="project-client"><h2>试用 API</h2><form id="project-api-form">${requestFields(session.form)}</form>
      <div id="project-response" aria-live="polite">${responseView(session)}</div></section>${guide(info)}</div>
      <section class="project-studio" aria-label="项目开发工具"><nav class="project-tabs" aria-label="项目工具">
        ${[["terminal","终端"],["editor","代码"],["trace","追踪"],["checks","检测"]].map(([k,label])=>`<button data-action="project-tab" data-id="${k}" aria-pressed="${k===tab}">${label}</button>`).join("")}</nav>
        <div id="project-pty" ${tab==="terminal"?"":"hidden"}>${C.consoleView()}${commandShelf(current)}</div>
        <div id="project-tool-body" ${tab==="terminal"?"hidden":""}>${toolView(session,state)}</div>
        ${info.ops?.length?`<div class="operation-shelf control-row">${info.ops.map(key=>`<button class="btn soft" data-action="project-operation" data-id="${key}" data-project-busy>${operations[key][0]}</button>`).join("")}</div>`:""}
      </section></div></div>`;
  }
  function attach(state,save,updateCatalog){
    ctx={state,save,updateCatalog};
    C.attach(state,save,null,null,updateCatalog,false);
    control();
  }
  function control(){
    document.querySelectorAll("[data-project-busy]").forEach(el=>el.disabled=busy);
  }
  function refreshForm(){
    if($("project-api-form")){
      $("project-api-form").innerHTML=requestFields(getSession().form);
      control();
    }
  }
  function note(message,session=getSession()){
    session.message=message;
    if($("project-runtime")&&session===getSession())$("project-runtime").textContent=message;
  }
  function updatePanel(){
    if(!$("project-pty"))return;
    $("project-pty").hidden=tab!=="terminal";$("project-tool-body").hidden=tab==="terminal";
    $("project-tool-body").innerHTML=toolView(getSession(),ctx.state);
    document.querySelectorAll('[data-action="project-tab"]').forEach(el=>el.setAttribute("aria-pressed",el.dataset.id===tab));
    control();
  }
  function selectTab(id){
    tab=id;updatePanel();
    if(id==="terminal")requestAnimationFrame(()=>C.focus());
  }
  function openCode(){
    file=cases[current].file||"project_app.py";selectTab("editor");
    const field=$("project-source"),symbol=cases[current].symbol;
    if(!field)return;
    field.focus({preventScroll:true});
    if(matchMedia("(max-width:760px)").matches)field.scrollIntoView({block:"center"});
    if(!symbol)return;
    const offset=field.value.indexOf("def "+symbol+"(");
    if(offset>=0){
      field.setSelectionRange(offset,offset);
      field.scrollTop=Math.max(0,field.value.slice(0,offset).split("\n").length-2)*21;
    }
  }
  async function perform(label,action){
    if(busy||!ctx)return;
    const id=current,session=getSession();
    busy=true;control();note(label,session);
    if(!C.runtimeReady()&&matchMedia("(max-width:700px)").matches){
      tab="terminal";updatePanel();$("project-pty")?.scrollIntoView({block:"start"});
    }
    try{
      const engine=await C.runtime();
      await action(engine,session,id);
    }catch(error){note(error?.message||String(error),session);}
    finally{busy=false;control();}
  }
  async function send(engine,session,{target,route,body,fault,delay,budget,key}){
    const [method,path]=route.split(" ");
    const endpoint=path==="/draft"?path+"?key="+encodeURIComponent(key):path;
    const options={method};
    if(method==="POST"){
      const payload=JSON.parse(body);
      if(!payload||typeof payload!=="object"||Array.isArray(payload))throw new Error("请求体需要 JSON 对象。");
      options.body=JSON.stringify(payload);
      options.headers={"Content-Type":"application/json","X-Lab-Fault":fault,"X-Lab-Delay-Ms":String(delay),"X-Lab-Budget-Ms":String(budget)};
    }
    const result=await engine.projectRequest(target,endpoint,options);
    session.result={...result,target,method};session.trace=null;
    if(session===getSession()&&$("project-response"))$("project-response").innerHTML=responseView(session);
    if(session===getSession()&&tab==="trace")updatePanel();
    const build=result.headers["x-app-build"];
    note((target==="stage"?"预发布":"开发")+"服务 · HTTP "+result.status+(build?" · "+build:""),session);
  }
  function launch(){
    return perform("正在启动 Linux 和服务…",async(engine,session)=>{
      await send(engine,session,{...session.form,route:"GET /health"});
    });
  }
  function request(reproduce=false){
    const session=getSession();
    if(reproduce){session.form=freshRequest(current);refreshForm();}
    const request={...session.form};
    return perform("正在向 Linux 服务发送请求…",async(engine,s)=>send(engine,s,request));
  }
  function smoke(){
    const session=getSession();
    session.form={...freshRequest("version-rag"),target:"stage"};refreshForm();
    void perform("正在请求预发布服务…",async(engine,s)=>{
      await send(engine,s,s.form);
      if(s===getSession())$("project-response")?.scrollIntoView({block:"center"});
    });
  }
  function readTrace(){
    if(!getSession().result?.headers["x-request-id"])return;
    return perform("正在读取相同请求的各阶段日志…",async(engine,session,id)=>{
      const {headers,target}=session.result;
      const reply=await engine.projectRequest(target,"/trace?request_id="+encodeURIComponent(headers["x-request-id"]));
      if(reply.status!==200)throw new Error("未找到该请求的追踪。请重新发送 POST 请求。");
      session.trace=decodeResponse(reply);
      if(id===current)selectTab("trace");
      note("已定位请求 "+session.trace.request_id,session);
    });
  }
  function readLogs(){
    return perform("正在读取 Linux 服务日志…",async(engine,session,id)=>{
      const target=session.result?.target||session.form.target;
      session.logs=engine.projectLogs(target).split("\n").filter(Boolean).slice(-14).join("\n");
      if(current===id)selectTab("trace");
      note(session.logs?"已读取当前环境的服务日志。":"启动服务并发送请求后再读取日志。",session);
    });
  }
  function updateField(el,rerender=false){
    const form=getSession().form;
    if(!el.dataset.projectField)return;
    const key=el.dataset.projectField;
    form[key]=el.value;
    if(key==="route"&&rerender){
      let payload;
      try{payload=JSON.parse(form.body||"{}");}catch{/* Keep the edited body on other endpoints. */}
      if(el.value==="POST /drafts"&&!payload?.request_key){
        form.body=jsonText({question:"团队版导出例外需要确认",version:"v2",request_key:"ticket-"+Date.now().toString(36)});
      }
      refreshForm();$("project-endpoint")?.focus({preventScroll:true});
    }
  }
  function fileChanged(name){
    if(!fileNames.includes(name))return;
    file=name;updatePanel();$("project-file")?.focus({preventScroll:true});
  }
  function edit(value){
    if(!ctx||!M.validArtifact(file))return;
    ctx.state.drafts[file]=value;C.markDirty(file);
    if($("project-dirty"))$("project-dirty").textContent=ctx.save()?"草稿待写入":"草稿在此页面";
  }
  function write(){
    const name=file;
    if(!M.validArtifact(name))return;
    const value=codeValue(ctx.state,name);
    return perform("正在写入 "+name+"…",async(engine,session)=>{
      await engine.writeArtifact(name,value);
      const newer=codeValue(ctx.state,name)!==value;
      C.markDirty(name,newer);
      if(name===file&&$("project-dirty"))$("project-dirty").textContent=newer?"草稿待写入":"已写入 Linux";
      note("已写入 "+name+"。可以重发请求或核验本场景。",session);
    });
  }
  function read(){
    const name=file;
    if(!M.validArtifact(name))return;
    if(C.isDirty(name)&&!window.confirm("读取 Linux 文件将覆盖编辑器中尚未写入的改动。继续读取吗？"))return;
    const prior=codeValue(ctx.state,name);
    return perform("正在从 Linux 读取 "+name+"…",async(engine,session,id)=>{
      const value=await engine.readArtifact(name);
      if(codeValue(ctx.state,name)!==prior)return;
      ctx.state.drafts[name]=value;ctx.save();C.markDirty(name,false);
      if(id===current&&file===name)updatePanel();
      note("已读取 "+name,session);
    });
  }
  function verify(){
    if(["project_app.py","project_policy.json"].some(C.isDirty)){
      note("有待写入的文件。写入 Linux 后再核验。");return;
    }
    return perform("正在向当前服务重放验收用例…",async(engine,session,id)=>{
      const result=await engine.projectAction("verify",id);
      const receipt=M.projectReceipt({...result,date:new Date().toISOString()},id);
      if(!receipt)throw new Error("验收结果不完整");
      session.checks={...receipt,...(result.report?{report:result.report}:{})};
      session.operation=null;session.metrics=null;
      ctx.state.projectChecks[id]=receipt;ctx.save();ctx.updateCatalog();
      if(id===current)selectTab("checks");
      note(receipt.passed?"实战核验通过。":"请按检测结果中的实际响应修订。",session);
    });
  }
  function operation(key){
    const entry=operations[key];if(!entry)return;
    if(key==="deploy"&&["project_app.py","project_policy.json"].some(C.isDirty)){
      note("先将代码和策略写入开发环境，再检测发布。");return;
    }
    const [label,action,params]=entry;
    return perform("正在"+label+"…",async(engine,session,id)=>{
      const result=await engine.projectAction(action,params||"");
      session.metrics=action==="eval"||action==="load"?result:result.report||null;
      if(typeof result.published==="boolean")session.published=result.published;
      session.checks=result.checks?result:null;session.operation=["audit","inject","rollback"].includes(action)?result:null;
      if(["inject","rollback"].includes(action)){
        session.form.target="stage";
        if(current===id)refreshForm();
        await send(engine,session,{...session.form,target:"stage"});
      }
      if(id===current)selectTab("checks");
      note(result.published===false?"候选未切换。查看未通过的服务检查。":result.published?"预发布已切到 "+result.build+"，请发送冒烟请求。":label+"已完成。",session);
    });
  }
  function download(){
    if(!ctx)return;
    U.saveFile(codeValue(ctx.state,file),"text/plain;charset=utf-8",file.split("/").pop());
  }
  function exportProject(){
    if(["project_app.py","project_policy.json"].some(C.isDirty)){
      note("先写入正在编辑的文件，导出会使用 Linux 内的工程。");return;
    }
    return perform("正在打包当前工程…",async(engine,session)=>{
      const result=await engine.projectAction("export");
      const bytes=Uint8Array.from(atob(result.archive),c=>c.charCodeAt(0));
      U.saveFile(bytes,"application/zip",result.filename);
      note("已导出当前代码、策略和用于复现的样本。",session);
    });
  }
  function downloadMetrics(){
    const session=getSession(),report=session.metrics||session.checks?.report;
    if(report)U.saveFile(jsonText(report),"application/json",current+"-report.json");
  }
  function downloadEvidence(state){
    const record=state.projectChecks;
    if(!record)return;
    U.saveFile(jsonText({project:"版本化工单助手",reports:record}),"application/json","工单助手实战验收.json");
  }
  function command(){
    return perform("正在打开项目终端…",async(_engine,session,id)=>{
      if(current!==id)return;
      selectTab("terminal");await C.insertCommand(commandLine(id));note("命令已填入，按 Enter 执行。",session);
    });
  }
  window.WorkbenchProject={view,attach,catalog,launch,request,smoke,readTrace,readLogs,selectTab,openCode,updateField,fileChanged,edit,
    write,read,verify,operation,command,download,exportProject,downloadMetrics,downloadEvidence};
})();
