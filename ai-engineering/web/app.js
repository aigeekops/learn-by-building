"use strict";
(() => {
  const M=window.Workbench,U=window.WorkbenchUI,A=window.WorkbenchActivities;
  const P=window.WorkbenchPractice, C=window.WorkbenchCoding, E=window.EngineeringLab, S=window.WorkbenchSchool, D=window.WorkbenchProject;
  const Studio=window.WorkbenchStudio;
  const {h,icon,source,choice}=U, $=id=>document.getElementById(id);
  let state=M.load(),current=M.route(location.hash,state.last), desk="quiz", dialogKind="", returnFocus=null;
  let role=0,paused=false,scene=null,largeScene=null,searchHits=[],searchPosition=0,toastTimer;
  let quizDraft={},quizFeedback={},caseAttempts={},predictions={},display="case";
  const initialQuery=window.AIEW_RETRIEVAL.queries.find(q=>q.id==="q-create").text;
  const memory={rank:{...E.rankDefault},capacity:{...E.capacityDefault},policy:{threshold:.6,locked:null,seen:false},queryText:initialQuery,ranText:initialQuery,mode:"literal",k:3,marketRole:1,eval:{hit:17,grounded:16,abstain:9},tool:{key:"ticket-01",title:"文档版本待确认",fault:"normal",drafts:[],history:[]}};
  function jumpLab(id){
    if(["role-map","next-role","offer-review","next-offer"].includes(id))return "market";
    if(["search-index","grounded-answers","retrieval-test"].includes(id))return "ranking";
    if(["model-api","system-design","release-ci"].includes(id))return "inference";
    if(["evaluate","day-60","day-90"].includes(id))return "evaluation";
    return id==="tool-loop"?"tool":"project";
  }
  const save=()=>M.persist(state);
  const getLesson=()=>M.byId.get(current.id);
  const groupOf=id=>M.groups.find(g=>g.id===id);
  const finished=lesson=>M.passedLab(state,lesson.id);
  const pad=n=>String(n).padStart(2,"0");
  document.querySelectorAll("i[data-icon]").forEach(el=>{el.outerHTML=icon(el.dataset.icon);});
  function toast(msg){$("toast").textContent=msg;$("toast").classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").classList.remove("show"),2700);}
  function saveMessage(msg){toast(save()?msg:"当前浏览器无法保存，请从学习记录导出备份。");}
  function theme(){
    document.documentElement.dataset.theme=state.theme;
    const dark=state.theme==="dark",txt=dark?"切换到浅色主题":"切换到深色主题";
    $("theme").innerHTML=icon(dark?"sun":"moon");$("theme").setAttribute("aria-label",txt);$("theme").title=txt;
    scene?.redraw();largeScene?.redraw();
  }
  function nav(){
    const links=[
      ["studio",Studio.path(),"compass","实战"],["lesson",S.routeState(state),"book","课程"],
      ["lab",S.labPath(state.last.id),"code","上机"],["journal","#/journal/progress","journal","记录"],
      ["30week","./30-week/index.html","layers","30 周原理"]
    ];
    const learningHome=document.querySelector('meta[name="lbb-home"]')?.content;
    if(learningHome)links.push(["learning",learningHome+"#learn/projects","left","动手学"]);
    $("home").href=Studio.path();
    $("topnav").innerHTML=links.map(([view,href,glyph,label])=>`<a href="${href}" ${(current.view===view||current.view==="project"&&view==="studio")?'aria-current="page"':""}>${icon(glyph)}<span>${label}</span></a>`).join("");
  }
  function catalog(){
    if(current.view==="studio")return Studio.catalog(current.project,current.tab);
    if(current.view==="project")return D.catalog(state,current.scenario);
    const count=M.lessons.filter(finished).length;
    const tree=M.groups.map((g,i)=>{
      const list=M.lessons.filter(l=>l.group===g.id),isOpen=state.groups.includes(g.id);
      return `<div class="group ${isOpen?"open":""}"><button class="group-toggle" data-action="group" data-id="${g.id}" aria-expanded="${isOpen}"><span class="group-symbol">${icon(g.icon,16)}</span><span>${h(g.title)}</span><small>${list.length}</small>${icon("down",13)}</button>
        ${isOpen?`<div class="lesson-list">${list.map(l=>`<a href="${M.path(l.id)}" class="lesson-link" ${current.view==="lesson"&&current.id===l.id?'aria-current="page"':""}><span class="lesson-dot ${finished(l)?"done":""}" aria-label="${finished(l)?"上机通过":"待上机"}">${finished(l)?icon("check",10):""}</span><span>${h(l.teaching.title)}</span></a>`).join("")}</div>`:""}</div>`;
    }).join("");
    return `<div class="side-intro"><span class="side-title">课程目录</span><span class="count">${M.lessons.length} 课</span></div><button class="start-btn" data-action="start">${icon("compass")}选择学习起点${icon("right",14)}</button><div class="group-tree">${tree}</div><div class="side-foot"><div><span>上机核验</span><b>${count} / ${M.lessons.length}</b></div><progress aria-label="上机核验通过数" value="${count}" max="${M.lessons.length}"></progress><a href="#/journal/progress">${icon("laptop",14)}本机学习记录</a></div>`;
  }
  function aside(){
    const el=$("sidebar"), y=el.scrollTop;el.innerHTML=catalog();el.scrollTop=y;
    if(dialogKind==="menu")$("menu-content").innerHTML=catalog();
  }
  function nextId(l){return M.lessons[M.lessons.indexOf(l)+1]?.id;}
  function stepControls(l,i,compact=false){
    const after=i===l.steps.length-1?nextId(l):null;
    const finish=i===l.steps.length-1, text=finish?(after?"进入下一课":"查看学习记录"):"下一步";
    return `<div class="step-actions ${compact?"compact":""}"><button class="btn soft" data-action="prev" ${i===0?"disabled":""}>上一步</button><button class="btn primary" data-action="next">${text}</button></div>`;
  }
  function sceneTitle(l){return l.id==="role-map"?"一条招聘记录，三种工作方向":l.steps.map(s=>s.label).join(" · ");}
  function figure(l,i,large=false){
    const id=large?"large-canvas":"stage-canvas",st=l.steps[i], special=l.id==="role-map", r=M.market.roles[role];
    const title=special?"岗位样本分布":(["onboard","move","hiring"].includes(l.group)?"交付过程":"工作流程");
    return `<div class="figure"><div class="figure-top"><span class="fig-title"><i class="tech-mark"></i>${title}</span><div class="figure-tools"><button class="icon-btn" data-action="replay" title="重播本步（R）" aria-label="重播本步">${icon("replay",16)}</button><button class="icon-btn" data-action="pause" title="${paused?"继续":"暂停"}动画（空格）" aria-label="${paused?"继续":"暂停"}动画">${icon(paused?"play":"pause",15)}</button>${large?"":`<button class="icon-btn" data-action="expand" title="放大图解" aria-label="放大图解">${icon("expand",16)}</button>`}</div></div>
      <canvas id="${id}" class="diagram-canvas" role="img" aria-label="${h(special?"9,760 条岗位中，AI-First 6,721 条，AI-Support 2,504 条，ML-First 442 条，未分类 93 条。":sceneTitle(l)+"。当前步骤 "+st.title)}"></canvas>
      ${special?`<div class="role-select" role="group" aria-label="选择数据口径">${M.market.roles.map((x,n)=>`<button data-action="role" data-id="${n}" aria-pressed="${role===n}">${h(x.short)}</button>`).join("")}</div><p class="figure-caption">${role?`<strong>${h(r.short)}</strong> · ${M.num(r.n)} 条，组内同时提到 RAG 与 Agent 的占比为 ${M.pct(M.market.skills[3][role+1],r.n)}。`:"10 批历史样本，含 93 条未分类岗位。点击图中节点查看组内比例。"}</p>`:`<p class="figure-caption"><strong>${h(st.field)}</strong> · ${h(st.value)}</p>`}
    </div>`;
  }
  function timeline(l,i){
    return `<div class="timeline"><div class="timeline-heading"><strong>本课步骤</strong><span class="mono">${pad(i+1)} / ${pad(l.steps.length)}</span></div><div class="stops">${l.steps.map((st,n)=>`<button class="stop ${n===i?"active":""} ${(state.visited[l.id]||[]).includes(n)?"visited":""}" data-action="step" data-id="${n}" ${i===n?'aria-current="step"':""}><span>${n+1}</span><b>${h(st.label)}</b></button>`).join("")}</div></div>`;
  }
  function workDesk(l){
    const names={quiz:["checkcircle","随堂练习"],notes:["edit","作品笔记"],sources:["link","原始资料"]};
    let panel="";
    if(desk==="quiz"){
      const q=l.quiz, f=quizFeedback[l.id],passed=state.passed.includes(l.id);
      panel=`<form id="quiz-form"><div class="result-title"><h3>${h(q.question)}</h3>${passed?'<span class="good">已通过</span>':""}</div><div class="quiz-choices">${q.choices.map((x,n)=>choice("answer",n,quizDraft[l.id]===n,x)).join("")}</div><button type="submit" class="btn soft">核对答案</button>${f!==undefined?`<p class="feedback ${f?"ok":"try"}" role="status">${f?"答对了。":"再试一次。"}${h(q.explanation)}</p>`:""}</form>`;
    }else if(desk==="notes"){
      panel=`<label class="field" for="lesson-note">本课作品笔记</label><p>${h(l.artifact)}</p><textarea id="lesson-note" class="note-area" rows="4" maxlength="6000" placeholder="记录你做了什么、观察到什么，以及证据在哪里。">${h(state.notes[l.id]||"")}</textarea><div class="note-meta"><small id="note-status" role="status">${state.notes[l.id]?"笔记已载入":"输入后自动保存在当前浏览器"}</small><a href="#/journal/notes">全部作品笔记</a></div>`;
    }else{
      panel=`<h3>课内一手资料</h3><div class="source-list">${l.sources.map(source).join("")}</div><a class="subtle-link" href="#/lab/${jumpLab(l.id)}">${icon("flask",16)}打开相关实验</a>`;
    }
    return `<div class="desk-tabs" role="group" aria-label="本课资料">${Object.entries(names).map(([k,[ic,name]])=>`<button data-action="desk" data-id="${k}" aria-pressed="${desk===k}">${icon(ic,16)}${name}</button>`).join("")}</div><div class="desk-panel">${panel}</div>`;
  }
  function lessonPage(l,i){
    const group=groupOf(l.group),st=l.steps[i],marked=state.bookmarks.includes(l.id);
    return `<header class="lesson-head"><div class="crumb"><span>${h(group.stage)}</span>${icon("right",12)}<span>${h(group.title)}</span></div><div class="head-line"><h1>${h(l.title)}</h1><button class="icon-btn bookmark" data-action="bookmark" aria-pressed="${marked}" aria-label="${marked?"移除收藏":"收藏本课"}" title="${marked?"移除收藏":"收藏本课"}">${icon("bookmark",20)}</button><button class="icon-btn share" data-action="share" aria-label="复制步骤地址" title="复制步骤地址">${icon("link",17)}</button></div><p>${h(l.intro)}</p><div class="lesson-meta"><span>${icon("clock",14)}${h(l.week)}</span><span>${icon("layers",14)}${l.steps.length} 个步骤</span><span>${icon("target",14)}1 道案例计算</span><a class="inline-project" href="${C.pathFor(l.id)}">${icon("code",15)}打开上机终端</a></div></header>
      <div class="work-grid"><section class="player" aria-label="案例与图解"><div class="case-switch"><button data-action="display" data-id="case" aria-pressed="${display==="case"}">${icon("database",16)}工程案例</button><button data-action="display" data-id="figure" aria-pressed="${display==="figure"}">${icon("layers",16)}步骤图解</button></div>${display==="case"&&l.practice?P.caseView(l,state.casePassed.includes(l.id),caseAttempts[l.id]):figure(l,i)}${timeline(l,i)}</section>
      <aside class="read-side"><section class="reading"><div class="read-top"><span><span class="live-dot"></span>步骤讲解</span><b class="mono">${pad(i+1)} <em>/</em> ${pad(l.steps.length)}</b></div><h2>${h(st.title)}</h2><p>${h(st.body)}</p><div class="field-readout"><span>${h(st.field)}</span><strong>${h(st.value)}</strong></div>${stepControls(l,i)}</section>
      <section class="delivery"><h3>${icon("flag",16)}本课交付</h3><p>${h(l.artifact)}</p><a class="subtle-link" href="#/lab/${jumpLab(l.id)}">${icon("flask",15)}${h(A.labNames[jumpLab(l.id)])}</a></section></aside></div>
      <section class="lesson-desk" id="lesson-desk">${workDesk(l)}</section>`;
  }
  function attachScene(large=false){
    const canvas=$(large?"large-canvas":"stage-canvas");if(!canvas||current.view!=="lesson")return null;
    return window.WorkbenchScene.attach(canvas,{lesson:getLesson(),step:current.step,role,paused,onPick:(kind,index)=>kind==="role"?chooseRole(index):goStep(index)});
  }
  function bigBody(){
    const l=getLesson(),i=current.step;
    return `<div class="modal-head"><h2 id="dlg-title">${h(l.title)}</h2><button class="icon-btn" data-action="close" aria-label="关闭图解">${icon("x")}</button></div>${figure(l,i,true)}${timeline(l,i)}<div class="big-read"><b>${h(l.steps[i].title)}</b><p>${h(l.steps[i].body)}</p></div>${stepControls(l,i,true)}`;
  }
  function render(opts={}){
    const focusKey=opts.restore?document.activeElement?.dataset?.action:null;
    scene?.destroy();largeScene?.destroy();scene=largeScene=null;nav();aside();
    document.body.dataset.view=current.view;
    if(current.view==="studio"){
      $("main").innerHTML=Studio.view(state,save,current.project,current.tab);
      document.title="实战项目 · AI Engineering 学习工作台";
      Studio.attach(state,save,current.project);
    }else if(current.view==="project"){
      $("main").innerHTML=D.view(state,current.scenario);
      document.title="项目实战 · AI Engineering";
      D.attach(state,save,aside);
    }else if(current.view==="start"){
      $("main").innerHTML=S.home(state);
      document.title="学习路线 · AI Engineering 学习工作台";
    }else if(current.view==="lesson"){
      const l=getLesson();
      const back=`<a class="step-back" href="${M.path(l.id,current.step)}">返回本课教学</a>`;
      $("main").innerHTML=current.extra?back+lessonPage(l,current.step):S.lesson(l,current.step,state,predictions[l.id]);
      document.title=l.teaching.title+" · AI Engineering 学习工作台";if(current.extra)scene=attachScene();
      if(dialogKind==="large"){$("dialog-body").innerHTML=bigBody();largeScene=attachScene(true);}
    }else{
      $("main").innerHTML=current.view==="lab"?A.labsView(current.tab,memory,state,current.task,current.activity):A.journalView(current.tab,state);
      document.title=M.sectionNames[current.view]+" · AI Engineering 学习工作台";
      if(current.view==="lab"&&current.tab==="project")C.attach(state,save,current.task,current.activity,aside);
    }
    if(focusKey){const target=(dialogKind?$("dialog-body"):$("main")).querySelector('[data-action="'+focusKey+'"]');target?.focus({preventScroll:true});}
  }
  function applyRoute(initial=false){
    const old=current;current=M.route(location.hash,state.last);
    const newLesson=current.view==="lesson"&&(initial||old.view!=="lesson"||old.id!==current.id);
    if(current.view==="project"&&state.lastProject!==current.scenario){
      state.lastProject=current.scenario;save();
    }
    if(current.view==="lesson"){
      if(newLesson){display="case";const grp=getLesson().group;if(!state.groups.includes(grp))state.groups.push(grp);if(!initial&&desk!=="notes")desk="quiz";}
      if(current.id==="role-map")role=[0,1,2,0][current.step]||0;
      M.noteVisit(state,current.id,current.step);save();
    }
    if(dialogKind && !(dialogKind==="large"&&current.view==="lesson"))closeDialog(false);
    render();
    if(!initial){
      if(current.view==="lesson")$("step-announcement").textContent=getLesson().teaching.title+"，"+M.phaseLabels[current.step];
      if(newLesson||old.view!==current.view||old.tab!==current.tab||old.step!==current.step||old.extra!==current.extra||old.scenario!==current.scenario||old.project!==current.project){
        window.scrollTo(0,0);$("main").focus({preventScroll:true});
      }
    }
  }
  function goStep(index){
    const l=getLesson();if(index<0||index>=l.steps.length)return;
    if(index===current.step)return;
    location.hash=M.path(l.id,index)+(current.extra?"/extra":"");
  }
  function goNext(){
    const l=getLesson();if(current.step<l.steps.length-1)return goStep(current.step+1);
    const id=nextId(l);if(dialogKind)closeDialog(false);location.hash=id?M.path(id):"#/journal/progress";
  }
  function chooseRole(n){
    role=M.clamp(Number(n)||0,0,3);
    const focused=document.activeElement?.dataset.action==="role";
    render();if(focused)(dialogKind?$("dialog-body"):$("main")).querySelector('[data-action="role"][aria-pressed="true"]')?.focus({preventScroll:true});
  }
  function showDialog(kind,body){
    const d=$("dialog");if(!d.open)returnFocus=document.activeElement;
    dialogKind=kind;d.dataset.kind=kind;$("dialog-body").innerHTML=body;
    if(!d.open)d.showModal();document.body.classList.add("modal-open");
  }
  function closeDialog(restore=true){
    const d=$("dialog");largeScene?.destroy();largeScene=null;dialogKind="";
    if(d.open)d.close();document.body.classList.remove("modal-open");
    if(restore&&returnFocus?.isConnected)returnFocus.focus({preventScroll:true});returnFocus=null;
  }
  function modalHead(title){return `<div class="modal-head"><h2 id="dlg-title">${title}</h2><button class="icon-btn" data-action="close" aria-label="关闭">${icon("x")}</button></div>`;}
  function showStart(){
    showDialog("start",modalHead("选择学习起点")+'<div class="start-list">'+M.starts.map(([name,id,why])=>`<button data-action="set-start" data-id="${id}"><span><strong>${h(name)}</strong><small>${h(why)}</small></span>${icon("right",16)}</button>`).join("")+"</div>");
  }
  async function copyStep(){
    const url=location.href;
    try{await navigator.clipboard.writeText(url);toast("已复制当前步骤的地址");}
    catch{showDialog("share",modalHead("当前步骤地址")+'<label class="field">复制地址<input readonly id="share-url" value="'+h(url)+'"></label>');$("share-url").select();}
  }
  async function copyCommand(command){
    try{await navigator.clipboard.writeText(command);toast("已复制命令");}
    catch{showDialog("share",modalHead("复制命令")+'<textarea readonly id="share-command" class="note-area" rows="3">'+h(command)+'</textarea>');$("share-command").select();}
  }
  function searchResults(term){
    const el=$("search-results");
    if(!term.trim()){searchHits=[];el.innerHTML='<p class="empty">输入课程、技术名词或步骤内容，例如 RAG、回滚、试用期。</p>';return;}
    searchHits=M.search(term);searchPosition=0;
    el.innerHTML=searchHits.length?searchHits.map((item,i)=>`<a href="${M.path(item.lesson.id,item.index)}${item.extra?"/extra":""}" class="search-hit" id="hit-${i}" data-hit="${i}" data-case-match="${item.caseMatch?"yes":"no"}"><strong>${h(item.match)}</strong><small>${h(item.lesson.week)} · ${h(item.lesson.title)} · ${item.extra?"补充材料":M.phaseLabels[item.index]}</small></a>`).join(""):'<p class="empty">没有找到匹配的步骤，试试更短的词。</p>';
    updateHit();
  }
  function updateHit(){document.querySelectorAll(".search-hit").forEach((el,i)=>el.classList.toggle("current",i===searchPosition));}
  function showSearch(){showDialog("search",modalHead("搜索课程与步骤")+'<label class="search-entry">'+icon("search")+'<input id="search-term" type="search" autocomplete="off" placeholder="输入课程或概念" aria-label="搜索文字"></label><div id="search-results"></div>');searchResults("");$("search-term").focus();}
  function syncEval(){
    const e=memory.eval,ground=document.querySelector('[data-eval="grounded"]');ground.max=e.hit;ground.value=e.grounded;
    for(const key of ["hit","grounded","abstain"])$("value-"+key).textContent=e[key]+" / "+(key==="abstain"?10:20);
    $("eval-results").innerHTML=A.evalResults(e);
  }
  function logLab(name){
    if(name==="retrieval"){const r=M.benchmark(memory.mode,memory.k);state.labs[name]=`${memory.mode==="literal"?"关键词":"同义词扩展"}，Hit@${memory.k} 为 ${r.hits}/${r.total}，资料不足且返回空集 ${r.refusals}/${r.unknown}。`;}
    if(name==="market"){const i=memory.marketRole,r=M.market.roles[i];state.labs[name]=`${r.short} 共 ${M.num(r.n)} 条，RAG 与 Agent 同现 ${M.market.skills[3][i+1]}/${M.num(r.n)}。`;}
    if(name==="evaluation"){const e=memory.eval;state.labs[name]=`教学样例，检索命中 ${e.hit}/20，有依据的正确回答 ${e.grounded}/20，正确拒答 ${e.abstain}/10。`;}
    if(name==="tool"){const t=memory.tool;state.labs[name]=`本地工具共调用 ${t.history.length} 次，留下 ${t.drafts.length} 份草稿，末次状态为${t.history.at(-1)?.status||"尚未运行"}。`;}
    if(name==="ranking"){const r=E.rankRun(memory.rank);state.labs[name]=r.q.text+" · "+memory.rank.method+"，"+(memory.rank.versioned?"启用":"关闭")+"版本过滤，Top "+memory.rank.k+"，预算 "+memory.rank.budget+"。输出 "+(r.value||"资料不足")+"，引用 "+(r.citation?.id||"无")+"。";}
    if(name==="inference"){const v=E.capacity(memory.capacity);state.labs[name]=memory.capacity.heads+" 个 KV 头，每序列 "+v.sequence+" tokens，专供 KV 的显存 "+memory.capacity.available+" GiB，理论上限 "+v.limit+" 条。";}
    saveMessage("已加入学习记录");
  }
  function jobDate(){const now=new Date();return [now.getFullYear(),pad(now.getMonth()+1),pad(now.getDate())].join("-");}
  function onAction(el){
    const action=el.dataset.action,id=el.dataset.id;
    if(action.startsWith("studio-")){void Studio.action(action.slice(7),el);return;}
    switch(action){
      case "skip":$("main").focus();break;
      case "menu":showDialog("menu",modalHead("学习目录")+'<div id="menu-content">'+catalog()+"</div>");break;
      case "search":showSearch();break;case "close":closeDialog();break;case "start":showStart();break;
      case "set-start":state.start=id;save();closeDialog(false);location.hash=M.path(id);toast("已选择学习起点");break;
      case "group":{
        const open=state.groups.includes(id);state.groups=open?state.groups.filter(x=>x!==id):[...state.groups,id];save();aside();
        (dialogKind?$("dialog-body"):$("sidebar")).querySelector('[data-action="group"][data-id="'+id+'"]')?.focus({preventScroll:true});break;
      }
      case "theme":state.theme=state.theme==="dark"?"light":"dark";save();theme();break;
      case "step":goStep(Number(id));break;case "next":goNext();break;case "prev":goStep(current.step-1);break;
      case "role":chooseRole(Number(id));break;
      case "replay":scene?.reset();largeScene?.reset();toast("已重播本步图解");break;
      case "pause":paused=!paused;scene?.pause(paused);largeScene?.pause(paused);document.querySelectorAll('[data-action="pause"]').forEach(b=>{const txt=paused?"继续动画":"暂停动画";b.innerHTML=icon(paused?"play":"pause",15);b.setAttribute("aria-label",txt);b.title=txt+"（空格）";});break;
      case "expand":showDialog("large",bigBody());largeScene=attachScene(true);break;
      case "share":copyStep();break;
      case "display":display=id==="figure"?"figure":"case";render();document.querySelector('[data-action="display"][aria-pressed="true"]')?.focus({preventScroll:true});break;
      case "write-evidence":desk="notes";$("lesson-desk").innerHTML=workDesk(getLesson());$("lesson-note")?.focus();break;
      case "project-launch":void D.launch();break;
      case "project-reproduce":void D.request(true);break;
      case "project-trace":void D.readTrace();break;
      case "project-smoke":D.smoke();break;
      case "project-logs":void D.readLogs();break;
      case "project-tab":D.selectTab(id);break;
      case "project-open-code":D.openCode();break;
      case "project-write":void D.write();break;
      case "project-read":void D.read();break;
      case "project-verify":void D.verify();break;
      case "project-operation":void D.operation(id);break;
      case "project-command":void D.command();break;
      case "project-download-file":D.download();break;
      case "project-export":void D.exportProject();break;
      case "project-evidence":D.downloadEvidence(state);break;
      case "project-metrics-export":D.downloadMetrics();break;
      case "terminal-panel":C.switchPanel(id);break;
      case "terminal-insert":void C.insert();break;
      case "terminal-key":C.sendKey(id);break;
      case "terminal-connect":void C.connect();break;
      case "terminal-stop":void C.stop();break;
      case "terminal-write":void C.applyDraft();break;
      case "terminal-read":void C.readDraft();break;
      case "terminal-open-file":C.openFile();break;
      case "terminal-check":void C.verify();break;
      case "course-copy":void copyCommand(el.dataset.command);break;
      case "export-evidence":U.saveFile(S.receiptMarkdown(state),"text/markdown;charset=utf-8","AI-Engineering-上机评审.md");break;
      case "terminal-log":C.log();break;
      case "terminal-full":void C.full();break;
      case "download-code":C.download();break;
      case "policy-freeze":memory.policy.locked=memory.policy.threshold;memory.policy.seen=true;render();document.querySelector('[data-action="policy-reopen"]')?.focus({preventScroll:true});break;
      case "policy-reopen":memory.policy.locked=null;render();document.querySelector("[data-policy]")?.focus({preventScroll:true});break;
      case "bookmark":{const id=current.id,has=state.bookmarks.includes(id);state.bookmarks=has?state.bookmarks.filter(x=>x!==id):[...state.bookmarks,id];saveMessage(has?"已移除收藏":"已收藏本课");render({restore:true});break;}
      case "desk":desk=id;$("lesson-desk").innerHTML=workDesk(getLesson());$("lesson-desk").querySelector('[data-id="'+id+'"]')?.focus({preventScroll:true});break;
      case "edit-note":desk="notes";location.hash=M.path(id,M.byId.get(id).id===state.last.id?state.last.step:0)+"/extra";requestAnimationFrame(()=>requestAnimationFrame(()=>$("lesson-note")?.focus()));break;
      case "preset-query":{const q=window.AIEW_RETRIEVAL.queries.find(q=>q.id===id);if(q){memory.queryText=memory.ranText=q.text;render();}break;}
      case "eval-preset":memory.eval={...({balanced:{hit:17,grounded:16,abstain:9},refuse:{hit:17,grounded:0,abstain:10},guess:{hit:17,grounded:15,abstain:0}}[id])};render();break;
      case "log-lab":logLab(el.dataset.lab);break;
      case "reset-tool":memory.tool={key:"ticket-01",title:"文档版本待确认",fault:"normal",drafts:[],history:[]};render();break;
      case "export":U.saveFile(JSON.stringify(state,null,2),"application/json","AI-Engineering-学习备份.json");break;
      case "export-notes":U.saveFile(["# AI Engineering 作品笔记",...M.lessons.filter(l=>state.notes[l.id]).map(l=>"## "+l.title+"\n\n"+state.notes[l.id])].join("\n\n"),"text/markdown;charset=utf-8","AI-Engineering-作品笔记.md");break;
      case "import":showDialog("import",modalHead("导入学习备份")+'<p>将备份中的阅读进度、练习、收藏和记录并入本机。相同课程的笔记或相同岗位保留本机版本。</p><button class="btn primary" data-action="pick-file">选择 JSON 文件</button><p id="import-report" role="status"></p>');break;
      case "pick-file":$("import-file").click();break;
      case "delete-job":{const job=state.jobs.find(j=>j.id===id);if(job)showDialog("confirm",modalHead("删除这条岗位记录？")+`<p>${h(job.company)} · ${h(job.role)}</p><div class="control-row"><button class="btn soft" data-action="close">保留</button><button class="btn danger" data-action="confirm-delete" data-id="${h(id)}">删除记录</button></div>`);break;}
      case "confirm-delete":state.jobs=state.jobs.filter(j=>j.id!==id);saveMessage("已删除这条记录");closeDialog(false);render();break;
    }
  }
  document.addEventListener("click",e=>{
    const el=e.target.closest("[data-action]");if(el){e.preventDefault();onAction(el);return;}
    const a=e.target.closest('a[href^="#/"]');if(a?.dataset.caseMatch==="yes"){display="case";if(a.hash===location.hash)render();}if(a&&dialogKind){if(dialogKind!=="large")closeDialog(false);if(a.hash===location.hash&&current.view==="lesson"){$("main").focus();}}
    if(e.target===$("dialog")){const b=e.target.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closeDialog();}
  });
  $("dialog").addEventListener("cancel",e=>{e.preventDefault();closeDialog();});
  document.addEventListener("submit",e=>{
    if(e.target.id==="studio-model-form"){
      e.preventDefault();void Studio.model(e.target);
    }else if(e.target.id==="project-api-form"){
      e.preventDefault();void D.request();
    }else if(e.target.id==="course-prediction"){
      e.preventDefault();const l=getLesson(),answer=Number(new FormData(e.target).get("prediction"));
      predictions[l.id]=answer;$("course-prediction-area").innerHTML=S.prediction(l,answer);
      $("course-prediction").querySelector("button").focus({preventScroll:true});
    }else if(e.target.id==="case-check"){
      e.preventDefault();const lesson=getLesson(),raw=String(new FormData(e.target).get("value")||"");
      const ok=P.numericCheck(raw,lesson.practice.check);caseAttempts[lesson.id]={raw,ok};
      if(ok&&!state.casePassed.includes(lesson.id)){state.casePassed.push(lesson.id);save();}
      const previous=e.target.parentElement;previous.outerHTML=P.caseView(lesson,state.casePassed.includes(lesson.id),caseAttempts[lesson.id]);
      $("case-number")?.focus({preventScroll:true});

    }else if(e.target.id==="quiz-form"){
      e.preventDefault();const value=new FormData(e.target).get("answer");if(value===null)return;
      const l=getLesson(),n=Number(value),ok=n===l.quiz.correct;quizDraft[l.id]=n;quizFeedback[l.id]=ok;
      if(ok&&!state.passed.includes(l.id)){state.passed.push(l.id);save();aside();}
      $("lesson-desk").innerHTML=workDesk(l);$("lesson-desk").querySelector('button[type="submit"]')?.focus({preventScroll:true});
    }else if(e.target.id==="query-form"){
      e.preventDefault();const q=$("query-input").value.trim();if(!q)return;memory.queryText=memory.ranText=q;render();
    }else if(e.target.id==="tool-form"){
      e.preventDefault();const t=memory.tool,form=new FormData(e.target);t.key=String(form.get("key"));t.title=String(form.get("title"));t.fault=String(form.get("fault"));
      const receipt=M.runTool(t.drafts,t);t.history.push({...receipt,key:t.key.trim()||"空标识"});render();
    }else if(e.target.id==="job-form"){
      e.preventDefault();const data=new FormData(e.target),v=k=>String(data.get(k)||"").trim();
      if(!v("company")||!v("role")){toast("请填写公司和职位名称");return;}
      if(v("url")&&!M.validUrl(v("url"))){toast("请使用 http 或 https 招聘链接");return;}
      if(state.jobs.length>=2000){toast("已达到 2,000 条记录上限");return;}
      const id=typeof crypto.randomUUID==="function"?crypto.randomUUID():Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);
      state.jobs.unshift({id,company:v("company"),role:v("role"),stage:v("stage"),url:M.validUrl(v("url")),evidence:v("evidence"),date:jobDate()});saveMessage("岗位已保存");render();
    }
  });
  document.addEventListener("input",e=>{
    const el=e.target;
    if(el.id.startsWith("studio-"))Studio.input(el);
    if(el.id==="search-term")searchResults(el.value);
    if(el.id==="lesson-note"){if(el.value.trim())state.notes[current.id]=el.value;else delete state.notes[current.id];$("note-status").textContent=save()?"已保存在本机":"当前浏览器无法保存，请从学习记录导出备份。";}
    if(el.id==="coding-source")C.edit(el.value,state,save);
    if(el.id==="project-source")D.edit(el.value);
    if(el.dataset.projectField&&!el.matches("select"))D.updateField(el);
    if(el.id==="course-review"){
      if(el.value.trim())state.review[current.id]=el.value;else delete state.review[current.id];
      $("review-saved").textContent=save()?"复盘已保存在本机":"本机存储不可用，可导出记录。";
    }
    if(el.id==="query-input")memory.queryText=el.value;
    if(el.dataset.eval){const key=el.dataset.eval;memory.eval[key]=Number(el.value);memory.eval.grounded=Math.min(memory.eval.grounded,memory.eval.hit);syncEval();}
  });
  document.addEventListener("change",async e=>{
    const el=e.target;
    if(el.id.startsWith("studio-"))Studio.change(el);
    if(el.id==="code-file")C.select(el.value);
    if(el.id==="project-file")D.fileChanged(el.value);
    if(el.dataset.projectField)D.updateField(el,true);
    if(el.id==="terminal-task")location.hash="#/lab/project/"+el.value;
    if(el.dataset.rank||el.dataset.capacity||el.dataset.policy){
      const type=el.dataset.rank?"rank":el.dataset.capacity?"capacity":"policy",key=el.dataset[type];
      const value=key==="versioned"?el.value==="true":key==="query"||key==="method"?el.value:Number(el.value);
      memory[type][key]=value;render();document.querySelector('[data-'+type+'="'+key+'"]')?.focus({preventScroll:true});
    }
    if(el.name==="answer"&&current.view==="lesson")quizDraft[current.id]=Number(el.value);
    if(el.id==="query-mode"||el.id==="query-k"){memory.mode=$("query-mode").value;memory.k=Number($("query-k").value);if(memory.queryText.trim())memory.ranText=memory.queryText.trim();render();$(el.id)?.focus({preventScroll:true});}
    if(el.id==="market-role"){memory.marketRole=Number(el.value);render();$("market-role").focus({preventScroll:true});}
    if(el.dataset.jobStage){const j=state.jobs.find(j=>j.id===el.dataset.jobStage);if(j){j.stage=el.value;saveMessage("已更新岗位阶段");}}
    if(el.id==="import-file"&&el.files[0]){
      try{
        const file=el.files[0];if(file.size>12*1024*1024)throw Error();
        const raw=JSON.parse(await file.text());if(raw.version!==1||!raw.visited||!Array.isArray(raw.passed)||!Array.isArray(raw.jobs))throw Error();
        state=U.merge(state,raw);closeDialog(false);saveMessage("已并入备份记录");render();
      }catch{const message="无法导入，请选择工作台导出的 JSON 备份。";if($("import-report"))$("import-report").textContent=message;else toast(message);}finally{el.value="";}
    }
  });
  document.addEventListener("keydown",e=>{
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();if(dialogKind==="search")closeDialog();else showSearch();return;}
    if(dialogKind==="search"&&e.target.id==="search-term"&&searchHits.length){
      if(["ArrowDown","ArrowUp"].includes(e.key)){e.preventDefault();searchPosition=(searchPosition+(e.key==="ArrowDown"?1:-1)+searchHits.length)%searchHits.length;updateHit();$("hit-"+searchPosition)?.scrollIntoView({block:"nearest"});}
      if(e.key==="Enter"){e.preventDefault();$("hit-"+searchPosition)?.click();}return;
    }
    if((dialogKind&&dialogKind!=="large")||current.view!=="lesson"||e.altKey||e.ctrlKey||e.metaKey||e.target.closest('input,textarea,select,[contenteditable="true"]'))return;
    if(e.key==="ArrowRight"&&current.step<getLesson().steps.length-1){e.preventDefault();goStep(current.step+1);}
    if(e.key==="ArrowLeft"&&current.step>0){e.preventDefault();goStep(current.step-1);}
    if(!current.extra)return;
    if(e.key.toLowerCase()==="r"){e.preventDefault();onAction({dataset:{action:"replay"}});}
    if(e.code==="Space"&&!e.target.closest("button,a,summary")){e.preventDefault();onAction({dataset:{action:"pause"}});}
  });
  window.addEventListener("hashchange",()=>applyRoute());
  window.addEventListener("storage",e=>{if(e.key!==M.key||!e.newValue)return;try{state=M.clean(JSON.parse(e.newValue));theme();if(!document.activeElement?.matches("input,textarea,select"))render();else aside();}catch{/* Ignore malformed data from another tab. */}});
  if(!location.hash){try{history.replaceState(null,"",M.projectPath(state.lastProject));}catch{/* Local URL policies can restrict history writes. */}}
  theme();applyRoute(true);
})();
