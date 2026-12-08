"use strict";
(() => {
  const M=window.Workbench,U=window.WorkbenchUI;
  const {h,icon,source,choice}=U;
  const scenarios=JSON.parse(window.AIEW_PROJECT_FILES["data/scenarios.json"]);
  const labPath=(id,activity)=>"#/lab/project/"+id+(activity==="demo"?"/demo":"");
  const exec=(action,id)=>"python3 -B study.py "+action+" "+id;
  const prerequisites={
    "foundations-data":"foundations-code","model-api":"foundations-code","search-index":"foundations-data",
    "grounded-answers":"search-index","retrieval-test":"search-index","tool-loop":"foundations-data",
    "release-ci":"tool-loop","evaluate":"grounded-answers","portfolio":"evaluate",
    "system-design":"model-api","take-home":"portfolio","offer-review":"portfolio",
    "day-60":"day-30","day-90":"day-60","case-stories":"day-60","next-offer":"next-role"
  };
  const gates=[
    {title:"求职作品评审", id:"offer-review",required:["search-index","grounded-answers","tool-loop","evaluate","portfolio","take-home","offer-review"],
      outcome:"交一份能在空目录运行的项目，并让同行复现一道正确回答和一道失败题。用阶段记录调整下一批投递。"},
    {title:"试用期交付评审",id:"day-90",required:["release-ci","day-30","day-60","day-90"],
      outcome:"交约定的 SLO、灰度决策和回滚链。让另一位同事依据交接稿完成一次恢复验证。"},
    {title:"跳槽案例答辩",id:"next-offer",required:["next-role","case-stories","next-offer"],
      outcome:"用一份可复算案例答辩个人责任和技术取舍，写出会改变职位选择的关键证据。"}
  ];
  const paths=[
    ["需要补 Python 和 SQL","foundations-code","从三行输入练习复算和排错，预留两节先修。"],
    ["写过可测试的服务","role-map","先定目标岗位，进入原型、工程和面试。检索课仍可重新做先修。"],
    ["正在交试用期项目","day-30","从请求日志和成功标准开始，依次练灰度与交接。"],
    ["准备下一次求职","next-role","用现有作品映射目标职责，再练贡献陈述和决策。"]
  ];
  const list=(items,ordered=false)=>"<"+(ordered?"ol":"ul")+">"+items.map(x=>"<li>"+h(x)+"</li>").join("")+"</"+(ordered?"ol":"ul")+">";
  const title=id=>M.byId.get(id).teaching.title;
  function routeState(state){
    if(Object.hasOwn(state.visited,state.last.id)||M.passedLab(state,state.last.id))return M.path(state.last.id,state.last.step);
    return M.path(state.start&&M.byId.has(state.start)?state.start:"foundations-code");
  }
  function home(state){
    const continuePath=routeState(state);
    return `<div class="training-home"><header class="course-intro"><h1>做出一个能交付的 AI 工单助手</h1>
      <p>历史政策仍可搜到。请求必须引用正确版本，缺少依据时要拒答，网络重试也只能产生一份草稿。你会从失败日志起步，一路做到项目答辩、试用期灰度和交接。</p>
      <div class="control-row"><a class="btn primary" href="${continuePath}">${Object.keys(state.visited).length?"继续上次课程":"开始第一课"}</a><a class="btn soft" href="#/project/api">${icon("code",16)}开发一个真实 API</a></div></header>
      <section class="course-block"><h2>从你能独立完成的任务开始</h2><p>如果你还不会从终端运行 Python 并解释一条断言，从先修开始。其他学习者可在合适的阶段进入，按需要回补先修。</p>
      <div class="path-options">${paths.map(([name,id,note])=>`<a href="${M.path(id)}"><strong>${h(name)}</strong><span>${h(note)}</span></a>`).join("")}</div></section>
      <section class="course-block"><h2>三个阶段的交付</h2>${gateList(state)}</section>
      <section class="course-block"><h2>一次学习怎样进行</h2><ol class="course-sequence"><li><strong>先看任务</strong><span>预测结果，明确学完要能做什么。</span></li><li><strong>跟做示范</strong><span>用一份完整样本复现结果，解释关键中间值。</span></li><li><strong>独立完成</strong><span>给不同输入写实现或交报告，拿到逐项反馈。</span></li><li><strong>复盘与迁移</strong><span>记录证据，再用改条件的任务检查能否迁移。</span></li></ol><p>20 课按常规练习约需 ${Math.round(M.lessons.reduce((sum,l)=>sum+l.teaching.minutes,0)/60)} 小时。真实项目、投递与同伴复核可另行安排。</p><div class="sources">${source({label:"CMU Eberly Center · 目标、教学与评量对齐",url:"https://www.cmu.edu/teaching/assessment/basics/alignment.html"})}</div></section></div>`;
  }
  function gateList(state){
    return `<div class="gate-list">${gates.map(g=>{
      const n=g.required.filter(id=>M.passedLab(state,id)).length;
      return `<article><div><h3>${h(g.title)}</h3><p>${h(g.outcome)}</p><p class="stage-count">${n} / ${g.required.length} 项上机核验通过 · ${state.review[g.id]?"已有评审笔记":"待写评审笔记"}</p></div><a class="btn soft" href="${M.path(g.id,3)}">查看评审</a></article>`;
    }).join("")}</div>`;
  }
  function status(state,id){
    const r=state.assessment[id];
    if(!r)return {text:"待上机",tone:""};
    if(r.status==="passed")return {text:"上机通过",tone:"pass"};
    return {text:r.status==="missing"?"待提交产物":"待修订",tone:"retry"};
  }
  function report(state,id,heading="最近一次上机核验"){
    const r=state.assessment[id];
    if(!r)return '<p class="report-empty">尚无记录。打开本课终端，提交产物后运行上机核验。</p>';
    return `<section class="training-report"><h3>${h(heading)}</h3><ul>${r.checks.map(row=>`<li><span class="${row.ok?"ok":"retry"}">${row.ok?"通过":"重做"}</span><span class="report-description">${h(row.rule)}${row.detail?`<small>${h(row.detail)}</small>`:""}</span></li>`).join("")}</ul>${r.digest?`<small>产物摘要 <code>${h(r.digest.slice(0,12))}</code> · ${h(r.artifact)}</small>`:""}</section>`;
  }
  function commandBox(command){
    return `<div class="lesson-command"><pre><code>${h(command)}</code></pre><button class="btn soft" data-action="course-copy" data-command="${h(command)}" aria-label="复制命令">${icon("code",14)}复制</button></div>`;
  }
  function prediction(l,value){
    const d=l.teaching.prediction, attempted=Number.isInteger(value);
    return `<form id="course-prediction" class="predict-card"><fieldset><legend>${h(d.prompt)}</legend>${d.choices.map((label,i)=>choice("prediction",i,value===i,label)).join("")}</fieldset><button class="btn soft" type="submit">核对预测</button>${attempted?`<p role="status" class="feedback ${value===d.correct?"ok":"try"}">${h(d.feedback)}</p>`:""}</form>`;
  }
  function entryPractice(){
    const list=`python3 -c 'row={"id":"A","title":"pip cache"}; print(row["title"])'`;
    const sort=`python3 -c 'print(sorted([(-3,"C"),(-6,"A"),(-3,"B")]))'`;
    return `<section class="practice-warmup"><h3>第一次用终端</h3><p>打开下方示范终端，依次键入 <code>pwd</code>、<code>ls</code>、<code>python3 -V</code>，每行按一次 Enter。你会看到工程目录 <code>/workbench</code>、可编辑的 <code>learner.py</code> 和 Python 版本。</p>
      <p>这里的 row 是一条记录。用方括号取 title，输出为 <code>pip cache</code>。</p>${commandBox(list)}
      <p>比较元组先看第一项，相等时看第二项。运行后逐项核对 A、B、C 的顺序，再把第一个分数从负改成正。</p>${commandBox(sort)}</section>`;
  }
  function phaseBody(l,i,state,answer){
    const info=l.teaching;
    switch(i){
      case 0:return `<h2>你接到的任务</h2><p class="course-lead">${h(info.scene)}</p><div class="learning-target"><strong>本课验收目标</strong><p>${h(info.goal)}</p></div><h3>运行前先作判断</h3><div id="course-prediction-area">${prediction(l,answer)}</div>`;
      case 1:return `<h2>跟着示范走一遍</h2><p class="course-lead">${h(info.demo)}</p>${commandBox(exec("demo",l.id))}<ol class="worked-steps">${info.walkthrough.map(([heading,body])=>`<li><h3>${h(heading)}</h3><p>${h(body)}</p></li>`).join("")}</ol>${l.id==="foundations-code"?entryPractice():""}<a class="btn soft" href="${labPath(l.id,"demo")}">${icon("code",16)}打开本课示范终端</a>`;
      case 2:return `<h2>独立任务</h2><p class="course-lead">${h(info.task)}</p><h3>交付要求</h3>${list(info.contract)}${scenarios[l.id]?`<details class="reasoning"><summary>查看独立任务的原始记录</summary><pre class="code-block"><code>${h(JSON.stringify(scenarios[l.id].work,null,2))}</code></pre></details>`:""}<p>产物 <code>${h(info.file)}</code></p>${l.id==="portfolio"?`<h3>复跑同一个完整助手</h3><p>用自己的 starter.py 运行留出集和 SQLite 重放。保存同一批题的基线与候选、实际出处和代码摘要，再决定挑哪条失败题给同伴。</p>${commandBox("python3 -B study.py project")}`:""}${commandBox(exec("brief",l.id))}<a class="btn primary" href="${labPath(l.id)}">${icon("code",16)}打开上机与核验</a><details class="reasoning"><summary>卡住时看两条提示</summary>${list(info.hints,true)}</details>${report(state,l.id)}`;
      default:{
        const gate=gates.find(g=>g.id===l.id);
        return `<h2>拿着产物解释你的决定</h2>${report(state,l.id)}<h3>同伴怎么审</h3>${list(info.rubric,true)}<h3>换一个条件</h3><p>${h(info.transfer)}</p>
          <label class="field" for="course-review">写下判断、可复跑的证据、换条件后结果</label><textarea id="course-review" rows="5" maxlength="6000" placeholder="结论 · 命令或记录 ID · 局限与下次验证">${h(state.review[l.id]||"")}</textarea><small id="review-saved" role="status">${state.review[l.id]?"复盘已保存在本机":"复盘笔记供自己或同伴评审"}</small>
          ${gate?`<section class="checkpoint"><h3>${h(gate.title)}</h3><p>${h(gate.outcome)}</p><ul>${gate.required.map(id=>`<li><a href="${M.path(id,2)}">${h(title(id))}</a><span class="${status(state,id).tone}">${status(state,id).text}</span></li>`).join("")}</ul></section>`:""}`;
      }
    }
  }
  function lesson(l,i,state,answer){
    const info=l.teaching,group=M.groups.find(g=>g.id===l.group),pre=prerequisites[l.id],currentStatus=status(state,l.id);
    const next=M.lessons[M.lessons.indexOf(l)+1];
    const dest=i<3?M.path(l.id,i+1):next?M.path(next.id):"#/journal/progress";
    const label=i<3?M.phaseLabels[i+1]:next?"进入下一课":"查看学习记录";
    const tabs=M.phaseLabels.map((name,n)=>`<a href="${M.path(l.id,n)}" ${n===i?'aria-current="step"':""}><span>${n+1}</span>${name}</a>`).join("");
    return `<div class="training-page"><header class="course-intro"><a class="course-stage" href="#/route">${h(group.title)}</a><h1>${h(info.title)}</h1><p>${h(info.goal)}</p><span class="course-time">约 ${info.minutes} 分钟</span></header>
      <nav class="lesson-phases" aria-label="本课教学步骤">${tabs}</nav>
      <div class="training-grid"><article class="training-content">${phaseBody(l,i,state,answer)}<div class="lesson-flow">${i?'<a class="btn soft" href="'+M.path(l.id,i-1)+'">上一步</a>':""}<a class="btn primary" href="${dest}">${label}</a></div></article>
      <aside class="task-index"><h2>本课交付</h2><code>${h(info.file)}</code><p class="task-state ${currentStatus.tone}">${currentStatus.text}</p><a class="btn soft" href="${labPath(l.id,i===1?"demo":"work")}">${icon("code",16)}${i===1?"打开示范终端":"打开本课终端"}</a>
       ${pre?`<h3>建议先修</h3><a href="${M.path(pre)}">${h(title(pre))}</a>`:""}
       <h3>真实开发项目</h3><a href="${M.projectPath(Object.keys(window.WorkbenchProjectPlan.cases).find(id=>window.WorkbenchProjectPlan.cases[id].lesson===l.id)||"api")}">在服务里练习</a>
       <h3>补充材料</h3><a href="${M.path(l.id,i)}/extra">算例、术语与资料出处</a><div class="sources">${l.sources.slice(0,2).map(source).join("")}</div></aside></div></div>`;
  }
  function receiptMarkdown(state){
    const lines=["# AI Engineering 工程练习记录"];
    for(const lesson of M.lessons){
      const id=lesson.id,r=state.assessment[id],review=state.review[id];
      if(!r&&!review)continue;
      lines.push("", "## "+lesson.teaching.title, "", lesson.teaching.goal);
      if(r){
        lines.push("", "产物 `"+r.artifact+"`", "产物 SHA-256 "+(r.digest||"待提交"), "核验时间 "+r.date, "");
        for(const check of r.checks)lines.push("- ["+(check.ok?"x":" ")+"] "+check.rule+(check.detail?" · "+check.detail:""));
      }
      if(review)lines.push("","### 复盘与评审笔记","",review);
    }
    return lines.join("\n")+"\n";
  }
  window.WorkbenchSchool={home,lesson,prediction,labPath,exec,commandBox,report,routeState,status,gateList,receiptMarkdown};
})();
