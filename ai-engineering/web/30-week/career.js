"use strict";

// Project and concept routes share the same code editor, lecture renderer and history.
function mountProjects(course) {
  const $ = id => document.getElementById(id);
  const data = window.LBB_CAREER;
  const ranges = {all:[[1,30]],app:[[1,18],[28,30]],train:[[19,25],[28,30]],infra:[[12,14],[21,22],[26,30]]};
  const list = mode => mode === "agent" ? data.agent :
    data.weeks.filter(w => ranges[mode].some(([a,b])=>w.number >= a && w.number <= b));
  const storageKey = "lbb-career-v1";
  const read = () => {
    try { return JSON.parse(localStorage.getItem(storageKey)) || {}; } catch { return {}; }
  };
  const pad = n => String(n).padStart(2,"0");
  function tag(name, text, cls) {
    const element = document.createElement(name);
    if (text != null) element.textContent = text;
    if (cls) element.className = cls;
    return element;
  }
  function button(title, fn, cls="button") {
    const el=tag("button",title,cls);
    el.type="button";
    el.onclick=fn;
    return el;
  }
  const field = (mode,n) => mode === "agent" ? "a"+n : String(n);
  const safeNote = row => ({
    text:typeof row?.text==="string" ? row.text : "",
    done:row?.done===true,
    days:Array.from({length:5},(_,i)=>row?.days?.[i]===true)
  });
  const marks = new Map(), traces = new Map();
  let mode, row, weeks, saved = read(), section, lessonOpen=false;
  const note = (item=row) => {
    const key = field(mode,item.number);
    if (!marks.has(key)) marks.set(key,safeNote(saved.notes?.[key]));
    return marks.get(key);
  };
  const mobile = matchMedia("(max-width: 1000px)");
  const weekHash = ()=>"#"+mode+"-"+row.number;
  const active = ()=>!!mode;
  const panels = [...document.querySelectorAll(".mobile-nav button")];
  function save() {
    const key=field(mode,row.number);
    const old=read();
    const update=mode==="agent"?{agentWeek:row.number}:{track:mode,current:row.number};
    saved={...old,...update,notes:{...old.notes,[key]:note()},
      positions:{...old.positions,[mode]:row.number}};
    try {
      localStorage.setItem(storageKey,JSON.stringify(saved));
      $("storage").textContent="保存在当前浏览器。导出前请检查隐私。";
    } catch { $("storage").textContent="无法写入浏览器，离开前请导出记录。"; }
  }
  function jump(hash) {
    if (location.hash===hash) route();
    else location.hash=hash;
  }
  function refresh() {
    if (!mode) return;
    const done=weeks.filter(w=>note(w).done).length;
    $("overall").max=weeks.length;
    $("overall").value=done;
    $("overall-text").textContent="已验收 "+done+" / "+weeks.length+" 周";
    $("previous-week").disabled=row===weeks[0];
    $("next-week").disabled=false;
    $("next-week").textContent=row===weeks.at(-1)?"答辩清单":"下一周 →";
    for (const b of $("project-list").querySelectorAll("[data-task]")) {
      const w=weeks.find(item=>item.number===Number(b.dataset.task));
      b.querySelector(".done").textContent=note(w).done?"✓":"";
      b.setAttribute("aria-current",String(w===row));
    }
  }
  function directory() {
    const menu=$("project-list");
    menu.replaceChildren();
    let stage;
    for(const w of weeks) {
      if(stage!==w.stage) {
        stage=w.stage;
        menu.append(tag("h3",stage));
      }
      const b=button("",()=>jump("#"+mode+"-"+w.number),"week");
      b.dataset.task=w.number;
      b.append(tag("span",pad(w.number),"number"),tag("span",w.title),tag("span",null,"done"));
      menu.append(b);
    }
    refresh();
    const current=menu.querySelector('[aria-current="true"]');
    if (!mobile.matches && current && current.offsetTop>menu.parentElement.clientHeight-30)
      current.scrollIntoView({block:"nearest"});
  }
  function move(n) {
    if (!mode) return false;
    const next=weeks[weeks.indexOf(row)+n];
    if (next) jump("#"+mode+"-"+next.number);
    else if (n>0) jump(weekHash()+"-portfolio");
    return true;
  }
  const isAgent = ()=>mode==="agent";
  const isRag = ()=>isAgent()?row.number===3:row.number>=4&&row.number<=7;
  const instruction = ()=>isAgent()?"research":"projects";
  const tabs = ()=>[
    ["plan",isAgent()?"本周安排":"任务"],
    ["study","原理与代码"],
    ["lab",isAgent()||isRag()?"对照实验":"动手实践"],
    [instruction(),isAgent()?"运行指南":"项目指南"]
  ];
  const content=$("project-content");
  const openTab = tab=>jump(weekHash()+(tab==="plan"?"":"-"+tab));
  function manual(key) {
    const body=tag("div",null,"lecture-body");
    // Local Markdown rendered with HTML escaping during the build.
    body.innerHTML=data[key];
    for (const a of body.querySelectorAll('a[href^="#"]')) {
      const target=a.getAttribute("href").slice(1);
      a.href=weekHash()+(target==="current"?"":"-"+target);
    }
    content.append(body);
  }
  function follow(title,fn,backLabel="本周安排",back=()=>openTab("plan")) {
    const bar=tag("div",null,"advance");
    bar.append(button(backLabel,back,"button ghost"),button(title,fn,"button primary"));
    content.append(bar);
  }
  function checkPanel() {
    course.coursePanel("guide");
    $("project-interview").open=true;
    $("project-evidence").scrollTop=0;
    $("project-interview").querySelector("summary").focus({preventScroll:true});
    if (mobile.matches) scrollTo(0,0);
  }
  function plan() {
    if (isAgent()) {
      content.append(tag("h2","先试一下"),tag("p",row.entry));
      const detail=tag("details",null,"study-details");
      detail.append(tag("summary","学习节奏与投递安排"));
      const intro=tag("div",null,"lecture-body");
      intro.innerHTML=data.intro;
      for(const a of intro.querySelectorAll('a[href^="#"]')) a.href=weekHash()+"-"+(a.hash==="#research"?"research":"plan");
      detail.append(intro);
      content.append(detail);
      const heading=tag("h3");
      function count() { heading.textContent="五天安排　"+note().days.filter(Boolean).length+" / 5"; }
      count();
      content.append(heading);
      row.days.forEach((day,i)=>{
        const label=tag("label",null,"mission-day"), box=tag("input");
        box.type="checkbox";
        box.checked=note().days[i];
        box.onchange=()=>{note().days[i]=box.checked;count();save()};
        label.append(box,tag("strong","第 "+(i+1)+" 天"),tag("span",day));
        content.append(label);
      });
    } else {
      content.append(tag("h2","把原理用到项目里"),tag("p",row.check),
        tag("p","先看关联原课，改一次输入，把本次输出带回项目。独立改动和示例结果分开记录。","context"));
      lessons();
    }
    follow("学原理与改代码 →",()=>openTab("study"),"启动本地项目",()=>openTab(instruction()));
  }
  function lessons() {
    const box=tag("div",null,"lessons");
    for (const n of row.lessons) {
      const el=tag("div",null,"lesson-row");
      el.append(tag("span",(course.completed.has(n)?"✓ ":"")+"原课 "+n+"　"+course.lectures[n].theory.title));
      for(const [part,name] of [["theory","原理"],["demo","演示"],["practice","改代码"]])
        el.append(button(name,()=>jump(weekHash()+"-lesson-"+n+"-"+part),""));
      box.append(el);
    }
    content.append(box);
  }
  function study() {
    content.append(tag("h2","从原课到这次交付"),
      tag("p",row.teaching||row.task),
      tag("p","在同一工作台打开原课。练习后可把终端输出带回记录。读完讲义和独立验收分别标记。","context"));
    lessons();
    follow(isAgent()||isRag()?"做对照实验 →":"开始实践 →",()=>openTab("lab"));
  }
  function addRecord(line) {
    const text=note().text;
    if (!text.includes(line)) note().text=(text.trimEnd()+"\n"+line).trim();
    $("evidence").value=note().text;
    save();
  }
  function saveButton(label,text) {
    const b=button(label,()=>{addRecord(text);b.textContent="已记入本周 ✓"});
    return b;
  }
  function ragLab() {
    const experiments=data.reports;
    const toggle=tag("div",null,"proof-options"), output=tag("div",null,"proof-run");
    output.setAttribute("aria-live","polite");
    content.append(tag("h2","检索满分，真的找对了吗？"),
      tag("p","先用售后手册验证指标，再把同样的检查用于选题研究。前两组完全忽略问题，第三组只换排序方法。","context"),toggle,output);
    const choices=["原始资料","加入 6 段干扰","按问题检索"];
    const key=weekHash();
    function run(i) {
      traces.set(key,i);
      Array.from(toggle.children).forEach((b,j)=>b.setAttribute("aria-pressed",String(i===j)));
      const e=experiments[i],summary=e.method+" · "+e.size+" 段　首位 "+e.first+"/"+e.rows.length+"　前三 "+e.top3+"/"+e.rows.length;
      const table=tag("table",null,"proof-table"), head=table.createTHead().insertRow();
      for (const s of ["咨询","目标","取回前三","命中"]) head.append(tag("th",s));
      const body=table.createTBody();
      for(const r of e.rows) {
        const tr=body.insertRow(), ids=r.refs.slice(0,3);
        for(const s of [r.question,r.want,ids.join(" ")||"空",ids.includes(r.want)?"是":"否"]) tr.insertCell().textContent=s;
      }
      output.replaceChildren(tag("h3",summary),table,tag("p",[
        "普通用户只有三条可见资料。检查第一名就能暴露问题。",
        "按编号倒序时，新增的材料占据了前三个位置。",
        "同义问法仍有两题漏掉。先保留失败，再设计改进。"
      ][i]+" 这里只统计六道有答案题。","context"),
        saveButton("记入对照","课程回放 · "+summary));
      if(i<2) output.append(button(choices[i+1]+" →",()=>run(i+1),"button ghost"));
    }
    choices.forEach((s,i)=>toggle.append(button(s,()=>run(i))));
    run(traces.get(key)??0);
  }
  function agentLab() {
    const index=[0,0,0,2,1,0,2,2][row.number];
    const key=weekHash();
    const switcher=tag("div",null,"proof-options"), box=tag("div",null,"proof-run");
    box.setAttribute("aria-live","polite");
    content.append(tag("h2","引用完整，足以通过审核吗？"),
      tag("p","离线规则的真实运行记录。切换选题，检查原文，再决定是否可以把它交给编辑。","context"),switcher,box);
    function run(i) {
      traces.set(key,i);
      Array.from(switcher.children).forEach((b,n)=>b.setAttribute("aria-pressed",String(i===n)));
      const {events,topic,want}=data.traces[i], last=events.at(-1);
      box.replaceChildren(tag("h3",topic));
      for(const event of events) {
        const line=tag("div",null,"proof-row");
        const info=event.tool==="search"?event.hits.map(h=>h.title+" ("+h.score+")").join("、")||"无候选":
          event.tool==="read"?event.text+"　"+event.source:event.tool==="draft"?event.angle:event.reason;
        const name={search:"检索",read:"查原文",draft:"拟选题",abstain:"补证"}[event.tool];
        line.append(tag("span",pad(event.seq)+"　"+name),tag("span",info));
        box.append(line);
      }
      const options=tag("div",null,"proof-options"), result=tag("div");
      box.append(options,result);
      for (const [value,title] of [[true,"有直接依据"],[false,"退回补证"]]) {
        const b=button(title,()=>{
          Array.from(options.children).forEach(option=>option.setAttribute("aria-pressed",String(option===b)));
          const correct=value===Boolean(want && want===last.ref);
          const why=["公告给出了离线转写与语言限制。","没有检索结果，不能生成销量数字。",
            "原句讨论排名，没有给市场份额。规则版拟单有误。"][i];
          result.replaceChildren(tag("p",(correct?"判断正确。":"再检查一次。")+why,"proof-prompt"));
          if (correct) result.append(saveButton("记入实验记录","教学样例 · "+topic+"　"+title+"。"+why));
        });
        options.append(b);
      }
    }
    ["产品公告","缺少材料","相关却答错"].forEach((s,i)=>switcher.append(button(s,()=>run(i))));
    run(traces.get(key)??index);
    if (row.number===6) {
      const mismatches=data.traces.filter(r=>(r.events.at(-1).ref||null)!==r.want);
      content.append(tag("h3","固定样例评测"),tag("p","不符合预期 "+mismatches.length+" / "+data.traces.length+"。"+
        mismatches.map(r=>r.topic).join("　")));
    }
  }
  function lab() {
    if (isRag()) ragLab();
    else if (isAgent()) agentLab();
    else {
      const anchor=row.number<=14?"lab-service":row.number<=18?"lab-coding":row.number<=27?"lab-training":"portfolio";
      content.append(tag("h2","动手实践"),tag("p",row.check),
        button("定位到实验步骤",()=>openTab(anchor),"button ghost"));
    }
    if (isAgent()) {
      const test=[
        "test_snapshot_and_duplicate_request","test_resume_after_interruption","test_no_query_control_and_bm25",
        "test_tool_boundary_and_budget","test_evidence_support_still_requires_review",
        "test_model_timeout_and_bad_quote"
      ][row.number-1];
      const cmd=test?"python -m unittest test_editorial.ResearchTests."+test:"python field_test.py --dataset /path/to/holdout.json";
      content.append(tag("h3","本机独立验证"),tag("p","在装好依赖的 career 目录运行。"+(test?"先读测试中的断言，换一个输入再试。":"用评审提供的文件替换路径。"),"context"),
        tag("pre",cmd,"project-command"));
    }
    follow("本地运行指南 →",()=>openTab(instruction()),"回到原理",()=>openTab("study"));
  }
  function renderSection() {
    const activeTab=section.startsWith("lab-")?"projects":section;
    const links=tabs();
    if (!links.some(t=>t[0]===activeTab)) links.push([activeTab,activeTab==="portfolio"?"答辩":"指南"]);
    $("project-tabs").replaceChildren(...links.map(([id,name])=>{
      const b=button(name,()=>openTab(id),"");
      b.setAttribute("aria-pressed",String(activeTab===id));
      return b;
    }));
    content.replaceChildren();
    if (activeTab==="study") study();
    else if (activeTab==="lab") lab();
    else if (["research","projects","portfolio"].includes(activeTab)) {
      follow("验收与面试 →",checkPanel,"回到本周",()=>openTab("plan"));
      manual(activeTab);
      follow("验收与面试 →",checkPanel);
    } else plan();
    $("project-main").scrollTop=0;
    $("project-evidence").scrollTop=0;
    if(section.startsWith("lab-")) $(section)?.scrollIntoView({block:"start"});
  }

  function scene(type) {
    if (type) document.body.dataset.project=type;
    else delete document.body.dataset.project;
    const task=type==="task";
    $("project-main").hidden=$("project-evidence").hidden=!task;
    $("project-list").hidden=!type;
    $("project-return").hidden=type!=="lesson";
    $("study-mode").value=mode||"system";
    panels[1].textContent=task?"本周任务":"课件";
    panels[2].textContent=task?"验收记录":"讲解";
    course.coursePanel("stage");
  }

  function route() {
    const match=/^#(agent|career|all|app|train|infra)(?:-(\d+))?(?:-(study|plan|lab|projects|research|portfolio|lab-[a-z]+|lesson-(\d+)-(theory|practice|demo)))?$/.exec(location.hash);
    if (!match) {
      if (mode) {
        mode=null;
        scene(null);
        $("overall").max=30;
        $("next-week").textContent="下一周 →";
        const number=Number(/^#week-(\d+)/.exec(location.hash)?.[1])||course.courseWeek();
        course.openLesson(course.lectures[number]?number:1, "theory");
      }
      return false;
    }
    course.pause();
    if (!mode) course.openDirectory();
    const previous=mode;
    mode=match[1]==="career" ? (Object.hasOwn(ranges,saved.track)?saved.track:"all") : match[1];
    weeks=list(mode);
    const target=Number(match[2])||saved.positions?.[mode]||(isAgent()?saved.agentWeek:saved.track===mode?saved.current:null);
    if (!isAgent() && match[2] && data.weeks[target-1] && !weeks.includes(data.weeks[target-1])) {
      mode="all";
      weeks=data.weeks;
    }
    const prior=row;
    row=weeks.find(item=>item.number===target)||weeks[0];
    section=match[3]||"plan";
    if (!match[2]||match[1]!==mode) history.replaceState(null,"",weekHash()+(section==="plan"?"":"-"+section));
    const n=Number(match[4]);
    lessonOpen=!!course.lectures[n];
    scene(lessonOpen?"lesson":"task");
    directory();
    if (lessonOpen) {
      $("resume-project").textContent="← 返回任务 "+pad(row.number)+" · "+row.title;
      $("keep-output").textContent="带回运行结果";
      course.openLesson(n,match[5]==="demo"?"explain":match[5]);
      refresh();
    } else {
      $("project-no").textContent="第 "+pad(row.number)+" 周　/　"+row.stage;
      $("project-title").textContent=row.title;
      for (const key of ["task","check","question","hint"]) $("project-"+key).textContent=row[key];
      $("evidence").value=note().text;
      $("finished").checked=note().done;
      if (prior!==row || previous!==mode)
        $("project-interview").querySelectorAll("details").forEach(d=>d.open=false);
      if (prior!==row || previous!==mode) $("project-interview").open=false;
      renderSection();
    }
    save();
    return true;
  }
  $("study-mode").onchange=e=>{
    const selected=e.target.value;
    jump(selected==="system"?"#week-"+course.courseWeek(): "#"+selected);
  };
  $("resume-project").onclick=()=>openTab("study");
  $("keep-output").onclick=()=>{
    if (!$("practice-code").hidden && $("practice-output").dataset.tone==="success") {
      addRecord("原课 "+course.courseWeek()+" 的本机练习输出\n"+$("practice-output").textContent.trim().slice(0,1600));
      openTab("lab");
    } else $("keep-output").textContent="请先运行 Python 练习";
  };
  $("lecture-reading").addEventListener("click",event=>{
    const hash=event.target.closest("a")?.getAttribute("href");
    const hit=/^#week-(\d+)-(theory|practice|demo)$/.exec(hash||"");
    if(!mode || !lessonOpen || !hit) return;
    event.preventDefault();
    jump(weekHash()+"-lesson-"+hit[1]+"-"+hit[2]);
  });
  $("evidence").oninput=()=>{note().text=$("evidence").value;save()};
  $("finished").onchange=()=>{
    note().done=$("finished").checked;
    refresh();
    save();
  };
  $("rubric").onclick=()=>openTab("portfolio");
  $("export").onclick=()=>{
    const parts=["# AI 工程项目记录","进度为个人自评。请核对独立改动、实测条件和材料授权。"];
    for (const [label,items,type] of [["Agent 全栈",data.agent,"agent"],["求职实战",data.weeks,"all"]]) {
      for (const item of items) {
        const key=field(type,item.number);
        const r=marks.get(key)||safeNote(saved.notes?.[key]);
        if (!r.done && !r.text.trim() && !r.days.some(Boolean) && row!==item) continue;
        parts.push("## "+label+" "+pad(item.number)+"　"+item.title+(r.done?"（已自评）":"（进行中）"),
          "对应原课 "+item.lessons.join("、"),item.check);
        if(item.days) parts.push(item.days.map((day,i)=>"- ["+(r.days[i]?"x":" ")+"] "+day).join("\n"));
        parts.push(r.text.trim()||"待补个人证据。","面试追问　"+item.question);
      }
    }
    const url=URL.createObjectURL(new Blob([parts.join("\n\n")+"\n"],{type:"text/markdown;charset=utf-8"}));
    const link=tag("a");
    link.href=url;
    link.download="Learn-by-Building-项目记录.md";
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  return {route,refresh,move,active};
}
