"use strict";
(() => {
  const M=window.Workbench, {h,icon,source}=window.WorkbenchUI, data=window.AIEW_RETRIEVAL;
  const labNames={project:"在线终端",ranking:"混合检索",inference:"推理容量",evaluation:"模型评估",tool:"工具调用",retrieval:"检索入门",market:"岗位数据"};
  const journalNames={progress:"学习进度",notes:"作品笔记",jobs:"岗位跟踪"};
  const tabNav=(view,active,names)=>`<nav class="section-tabs" aria-label="选择内容">${Object.entries(names).map(([id,name])=>`<a href="#/${view}/${id}" ${id===active?'aria-current="page"':""}>${name}</a>`).join("")}</nav>`;
  function pageHead(title,intro,actions=""){
    return `<header class="page-head"><div><h1>${title}</h1><p>${intro}</p></div>${actions}</header>`;
  }
  function measure(label,value,detail){
    return `<div class="measure"><span>${label}</span><strong>${value}</strong><small>${detail}</small></div>`;
  }
  function marketView(mem){
    const idx=mem.marketRole, r=M.market.roles[idx];
    const rows=M.market.skills.map(([name,...ns])=>`<tr><th scope="row">${h(name)}</th><td>${M.num(ns[0])}</td><td>${M.pct(ns[0],9760)}</td><td><span class="table-meter"><i style="width:${100*ns[idx]/r.n}%"></i></span> ${M.pct(ns[idx],r.n)}</td><td>${M.num(ns[idx])}</td></tr>`).join("");
    const raw="https://github.com/alexeygrigorev/ai-engineering-field-guide/blob/ef9e0b85e6a73e149879cc1994407401d51e7842/job-market/data_raw/2026-02-04/";
    return `<section class="paper"><div class="panel-heading"><div><h2>不同岗位要求什么技能？</h2><p>选择一组岗位，对照同一标签在全样本与组内出现的比例。</p></div></div>
      <div class="control-row"><label class="select-label">岗位组 <select id="market-role">${M.market.roles.slice(1).map((v,i)=>`<option value="${i+1}" ${idx===i+1?"selected":""}>${v.label} · ${v.short}</option>`).join("")}</select></label><span class="muted">组内分母 <b class="mono">${M.num(r.n)}</b></span></div>
      <div class="table-scroll"><table class="data-table"><caption class="sr-only">技能出现次数和占比</caption><thead><tr><th>技能或组合</th><th>全部条数</th><th>全部占比</th><th>组内占比</th><th>组内条数</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="method">2026 年 2–11 月，Built In 六个搜索入口，10 批、9,760 条不同岗位 ID。全样本含 93 条未分类记录。Agent 取三个标签的并集，同一招聘每行最多计一次。当地岗位需求需另行核实。</p>
      <div class="sources">${source({label:"固定版本岗位 YAML",url:M.market.source})}${source({label:"采样方法",url:M.market.method})}</div>
      <button class="btn soft" data-action="log-lab" data-lab="market">${icon("journal")}记录本次对照</button></section>
      <section class="paper"><h2>同样写着 Junior</h2><div class="case-pair"><div><h3>Nelly Solutions</h3><p>欢迎应届生做用户访谈、构建 RAG 和 Agent 系统，另列英语和德语要求。</p>${source({label:"招聘原文",url:raw+"8057435_Nelly_Solutions_Junior_AI_Engineer.yaml"})}</div><div><h3>Supernal</h3><p>标题写 Junior，正文列出四年以上经验，并要求负责客户交付和技术决策。</p>${source({label:"招聘原文",url:raw+"7957789_Infinity_Constellation_Junior_AI_Platform_Engineer_-_Supernal.yaml"})}</div></div></section>`;
  }
  function retrievalView(mem){
    const run=M.retrieve(mem.ranText,mem.mode,mem.k), bench=M.benchmark(mem.mode,mem.k);
    const presets=[["q-create","字面匹配"],["q-deps-paraphrase","换一种问法"],["q-private","资料不足"]];
    const presetButtons=presets.map(([key,label])=>`<button class="chip" data-action="preset-query" data-id="${key}">${label}</button>`).join("");
    return `<section class="paper"><div class="panel-heading"><div><h2>让同一个问题跑两种检索</h2><p>在 ${data.docs.length} 张公开 Python 文档卡中搜索，检查命中的词和可引用原文。</p></div></div>
      <form id="query-form"><label class="field">查询问题<textarea id="query-input" rows="2" maxlength="450" required>${h(mem.queryText)}</textarea></label><div class="chips">${presetButtons}</div>
      <div class="control-row"><label class="select-label">策略 <select id="query-mode"><option value="literal" ${mem.mode==="literal"?"selected":""}>字面关键词</option><option value="expanded" ${mem.mode==="expanded"?"selected":""}>同义词扩展</option></select></label><label class="select-label">返回条数 <select id="query-k">${[1,3,5].map(k=>`<option value="${k}" ${mem.k===k?"selected":""}>Top ${k}</option>`).join("")}</select></label><button class="btn primary" type="submit">${icon("play",15)}运行检索</button></div></form>
      <section class="result-box" aria-label="本次检索结果"><div class="result-title"><h3>检索结果</h3><span class="count">${run.length} 条</span></div><p class="query-readback">${h(mem.ranText)}</p>
      ${run.length?run.map(({doc,score,direct,expanded},i)=>`<article class="hit"><span class="rank">${i+1}</span><div><h4>${h(doc.title)}</h4><p>${h(doc.text)}</p><small>得分 ${score}　${direct.length?"字面命中 "+h(direct.join("、")):""} ${expanded.length?"扩展命中 "+h(expanded.join("、")):""}</small> ${source({label:"官方出处",url:doc.url})}</div></article>`).join(""):`<p class="empty">语料没有命中依据。可以换个问法或补充新资料，再决定是否回答。</p>`}</section></section>
      <section class="paper"><h2>整组题目跑得怎样？</h2><p>对同一组 ${data.queries.length} 道标注题现场重算。分数只描述这里的小样本。</p>
      <div class="measure-grid">${measure("可答题 Hit@"+mem.k,bench.hits+" / "+bench.total,"前 K 条包含任一正确文档")}${measure("资料不足时返回空集",bench.refusals+" / "+bench.unknown,"避免把无关文档当作依据")}</div>
      <details class="detail"><summary>逐题检查命中与漏检</summary><div class="table-scroll"><table class="data-table"><thead><tr><th>题目</th><th>人工标注</th><th>本次检索</th></tr></thead><tbody>${bench.rows.map(row=>`<tr><td>${h(row.q.text)}</td><td>${row.q.gold.length?h(row.q.gold.join(", ")):"资料不足"}</td><td>${row.q.gold.length?(row.hit?"命中":"漏检"):(row.silent?"正确返回空集":"返回了无关文档")}</td></tr>`).join("")}</tbody></table></div></details>
      <p class="method">字面命中每个词记 3 分，同义扩展命中每个词记 1 分，零分文档不返回。这个实验仅执行本地检索。</p><button class="btn soft" data-action="log-lab" data-lab="retrieval">${icon("journal")}记录本次结果</button></section>`;
  }
  function evalResults(e){
    const v=M.evaluate(20,10,e.hit,e.grounded,e.abstain);
    return measure("检索命中 Hit@5",v.retrieval,e.hit+" / 20 道可答题")+measure("有依据的正确回答",v.grounded,e.grounded+" / 20 道可答题")+measure("正确识别资料不足",v.abstention,e.abstain+" / 10 道资料不足题");
  }
  function evaluationView(mem){
    const e=mem.eval;
    const range=(key,title,max)=>`<label class="slider-field"><span>${title}<output id="value-${key}">${e[key]} / ${max}</output></span><input type="range" data-eval="${key}" min="0" max="${key==="grounded"?e.hit:max}" value="${e[key]}"></label>`;
    return `<section class="paper"><h2>一个总分会隐藏什么？</h2><p>教学样本固定为 20 道可答题、10 道资料不足题。改变一次实验的计数，观察三种判断各自使用的分母。</p>
      <div class="chips"><button class="chip" data-action="eval-preset" data-id="balanced">均衡示例</button><button class="chip" data-action="eval-preset" data-id="refuse">全部拒答</button><button class="chip" data-action="eval-preset" data-id="guess">倾向作答</button></div>
      <div class="eval-sliders">${range("hit","前五段含正确依据",20)}${range("grounded","回答正确且有引用支持",20)}${range("abstain","资料不足时正确拒答",10)}</div>
      <div class="measure-grid three" id="eval-results">${evalResults(e)}</div><p class="method">示例要求正确回答能引用前五段中的依据，因此该计数最多等于检索命中数。可答题上的误拒仍计失败。</p><button class="btn soft" data-action="log-lab" data-lab="evaluation">${icon("journal")}记录本次结果</button></section>`;
  }
  function toolView(mem){
    const t=mem.tool,last=t.history.at(-1);
    const faults=[["normal","正常返回"],["before","写入前超时"],["after","写入后丢失回执"]];
    return `<section class="paper"><h2>重试会不会产生第二份草稿？</h2><p>先选择“写入后丢失回执”并执行，再保留请求标识、改为“正常返回”重试。对照调用次数与草稿数。所有操作都在本机的教学样例中执行。</p>
      <form class="form-grid" id="tool-form"><label class="field">请求标识<input name="key" maxlength="70" value="${h(t.key)}"></label><label class="field">草稿标题<input name="title" maxlength="100" value="${h(t.title)}"></label><label class="field">本次执行场景<select name="fault">${faults.map(([v,n])=>`<option value="${v}" ${t.fault===v?"selected":""}>${n}</option>`).join("")}</select></label><div class="control-row"><button class="btn primary" type="submit">执行工具</button><button class="btn soft" type="button" data-action="reset-tool">重置实验</button></div></form>
      ${last?`<div class="result-box" role="status"><h3>${h(last.status)}</h3><p>${h(last.detail)}</p></div>`:""}
      <div class="measure-grid">${measure("工具调用",t.history.length,"含重试和校验失败")}${measure("已写入草稿",t.drafts.length,"按请求标识去重")}</div>
      ${t.history.length?`<div class="table-scroll"><table class="data-table"><thead><tr><th>调用</th><th>请求标识</th><th>回执</th></tr></thead><tbody>${t.history.map((r,i)=>`<tr><td>${i+1}</td><td>${h(r.key)}</td><td>${h(r.status)}</td></tr>`).join("")}</tbody></table></div><p class="method">草稿存储中有 ${t.drafts.length} 份。${t.drafts.map(d=>h(d.id)+" · "+h(d.title)).join("，")}</p><button class="btn soft" data-action="log-lab" data-lab="tool">${icon("journal")}记录本次结果</button>`:""}</section>`;
  }
  function labsView(tab,mem,state,task,activity){
    const P=window.WorkbenchPractice;
    const views={project:()=>'<section class="paper practical-lab" id="coding-workspace">'+window.WorkbenchCoding.view(state,task,activity)+'</section>'+P.project(),ranking:P.ranking,inference:P.inference,retrieval:retrievalView,market:marketView,evaluation:m=>P.calibration(m)+evaluationView(m),tool:toolView};
    return (tab==="project"?"":pageHead("实验室","从一条失败的测试或一份原始数据开始。改变一个条件，再检查哪些结论还成立。"))+tabNav("lab",tab,labNames)+views[tab](mem);
  }
  function progressView(state){
    const S=window.WorkbenchSchool, verified=M.lessons.filter(l=>M.passedLab(state,l.id)).length;
    const tiles=M.groups.map(g=>{
      const lessons=M.lessons.filter(l=>l.group===g.id);
      const count=lessons.filter(l=>M.passedLab(state,l.id)).length;
      const next=lessons.find(l=>!M.passedLab(state,l.id))||lessons[0];
      return `<a class="progress-row" href="${M.path(next.id,2)}"><span class="group-icon">${icon(g.icon)}</span><span><strong>${h(g.title)}</strong><small>上机核验 ${count}/${lessons.length}</small></span><progress value="${count}" max="${lessons.length}" aria-label="${h(g.title)}的上机核验数"></progress>${icon("right",16)}</a>`;
    }).join("");
    const reports=M.lessons.filter(l=>state.assessment[l.id]);
    const projectRecords=Object.entries(state.projectChecks);
    const live=`<section class="paper"><div class="panel-heading"><div><h2>项目实战验收</h2><p>记录来自当前工作区的 HTTP 响应与核验，用源码摘要定位提交。</p></div>${projectRecords.length?'<button class="btn soft" data-action="project-evidence">'+icon("download",16)+'导出实战验收</button>':""}</div>
      ${projectRecords.length?projectRecords.map(([id,receipt])=>`<a class="record-link" href="${M.projectPath(id)}">${icon("code",16)}<span><b>${h(window.WorkbenchProjectPlan.cases[id].title)}</b><small>${receipt.passed?"通过":"待修订"} · ${receipt.checks.filter(r=>r.ok).length}/${receipt.checks.length} 项</small></span></a>`).join(""):'<a class="btn soft" href="#/project/api">进入第一个实战</a>'}</section>`;
    return live+`<section class="paper"><div class="panel-heading"><div><h2>上机与评审记录</h2><p>上机核验读取实际产物。复盘记录可用于同伴评审。</p></div>${reports.length||Object.keys(state.review).length?'<button class="btn soft" data-action="export-evidence">'+icon("download",16)+'导出验收单</button>':""}</div>
      <div class="measure-grid three">${measure("上机通过",verified+" / "+M.lessons.length,"最近一次产物核验")}${measure("已记录复盘",Object.keys(state.review).length,"带证据与迁移说明")}${measure("补充案例自测",state.casePassed.length,"用于巩固概念")}</div>${tiles}</section>
      <section class="paper"><h2>阶段交付</h2>${S.gateList(state)}</section>
      ${reports.length?`<section class="paper"><h2>逐课核验</h2>${reports.map(l=>`<a class="record-link" href="${M.path(l.id,2)}">${icon("checkcircle",16)}<span>${h(l.teaching.title)}<small>${S.status(state,l.id).text} · ${h(state.assessment[l.id].artifact)}</small></span>${icon("right",15)}</a>`).join("")}</section>`:""}
      <section class="paper"><h2>我的收藏</h2>${state.bookmarks.length?state.bookmarks.map(id=>`<a class="record-link" href="${M.path(id)}">${icon("bookmark")}${h(M.byId.get(id).teaching.title)}${icon("right",15)}</a>`).join(""):'<p class="empty">可从课内补充材料收藏课程。</p>'}</section>
      <section class="paper"><h2>补充实验记录</h2>${Object.keys(state.labs).length?Object.entries(state.labs).map(([k,v])=>`<a class="record-link" href="#/lab/${k}">${icon("flask")}<span><b>${labNames[k]}</b><small>${h(v)}</small></span>${icon("right",15)}</a>`).join(""):'<p class="empty">运行补充实验并保存后会在这里显示。</p>'}</section>`;
  }
  function jobsView(state){
    return `<section class="paper"><h2>添加目标岗位</h2><form id="job-form" class="form-grid"><label class="field">公司<input name="company" maxlength="100" required></label><label class="field">职位名称<input name="role" maxlength="120" required></label><label class="field">雇主招聘链接（选填）<input name="url" type="url" placeholder="https://" maxlength="1000"></label><label class="field">阶段<select name="stage">${M.stages.map(v=>`<option>${v}</option>`).join("")}</select></label><label class="field span-all">职责原句与对应作品（选填）<textarea name="evidence" rows="2" maxlength="600"></textarea></label><div><button class="btn primary" type="submit">保存岗位</button></div></form></section>
      <section class="paper"><div class="result-title"><h2>我的岗位</h2><span class="count">${state.jobs.length} 个</span></div>${state.jobs.length?state.jobs.map(j=>`<article class="job-row"><div><h3>${h(j.role)} <small>${h(j.company)}</small></h3><p>${h(j.evidence)||(j.date?"记录于 "+h(j.date):"")}</p>${j.url?source({url:j.url,label:"招聘原文"}):""}</div><div class="job-actions"><label class="sr-only" for="stage-${h(j.id)}">${h(j.role)}的阶段</label><select id="stage-${h(j.id)}" data-job-stage="${h(j.id)}">${M.stages.map(v=>`<option ${v===j.stage?"selected":""}>${v}</option>`).join("")}</select><button class="icon-btn" data-action="delete-job" data-id="${h(j.id)}" aria-label="删除${h(j.role)}">${icon("trash",16)}</button></div></article>`).join(""):'<p class="empty">先录入一条真实招聘，记下它要求的工作和能证明能力的作品。</p>'}</section>`;
  }
  function notesView(state){
    const notes=M.lessons.filter(l=>state.notes[l.id]);
    return `<section class="paper"><div class="panel-heading"><div><h2>作品笔记</h2><p>保留自己的交付物、测试结果、失败原因和证据链接。</p></div>${notes.length?'<button class="btn soft" data-action="export-notes">'+icon("download")+'导出 Markdown</button>':""}</div>
      ${notes.length?notes.map(l=>`<article class="note-record"><div class="result-title"><h3>${h(l.title)}</h3><button class="btn text-btn" data-action="edit-note" data-id="${l.id}">编辑</button></div><p>${h(state.notes[l.id])}</p></article>`).join(""):`<p class="empty">打开任一课的“作品笔记”，开始记录本课产物。</p><button class="btn soft" data-action="edit-note" data-id="${h(state.last.id)}">记当前课的笔记</button>`}</section>`;
  }
  function journalView(tab,state){
    const buttons='<div class="head-actions"><button class="btn soft" data-action="export">'+icon("download")+'导出备份</button><button class="btn soft" data-action="import">'+icon("upload")+'导入备份</button></div>';
    return pageHead("学习记录",M.storageOK()?"保存在当前浏览器。换设备时可导出备份，在新设备导入。":"当前浏览器无法写入本地存储，可以导出备份保留这次学习记录。",buttons)+tabNav("journal",tab,journalNames)+({progress:progressView,jobs:jobsView,notes:notesView}[tab])(state);
  }
  window.WorkbenchActivities={labsView,journalView,evalResults,labNames,journalNames};
})();
