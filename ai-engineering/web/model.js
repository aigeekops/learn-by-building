"use strict";
(() => {
  const lessons = [...window.AIEW_CORE, ...window.AIEW_CAREER];
  const cases = {...window.AIEW_CASES_CORE,...window.AIEW_CASES_CAREER};
  const course = JSON.parse(window.AIEW_PROJECT_FILES["course.json"]);
  for(const lesson of lessons){
    lesson.practice=cases[lesson.id];
    lesson.teaching=course[lesson.id];
  }
  const byId = new Map(lessons.map(lesson => [lesson.id, lesson]));
  const groups = [
    {id:"start", title:"先修基础", stage:"入门", icon:"sprout"},
    {id:"prototype", title:"目标与原型", stage:"求职", icon:"compass"},
    {id:"engineering", title:"工程与评估", stage:"求职", icon:"layers"},
    {id:"hiring", title:"作品与面试", stage:"求职", icon:"briefcase"},
    {id:"onboard", title:"试用期交付", stage:"在岗", icon:"flag"},
    {id:"move", title:"下一份工作", stage:"跳槽", icon:"route"}
  ];
  const starts = [
    ["零编程基础","foundations-code","从读一份文件、写一个测试开始。"],
    ["前端或全栈","model-api","沿用熟悉的界面，跑通一次服务端调用。"],
    ["后端或数据工程","search-index","把数据接入和接口经验用于检索。"],
    ["数据科学或 ML","release-ci","将已有实验变成可发布、可恢复的服务。"],
    ["正在找工作","role-map","用目标市场的招聘原文选择作品方向。"],
    ["已拿到 offer","day-30","先约定试用期的验收人和交付目标。"],
    ["正在考虑跳槽","next-role","用下一份岗位的职责找出证据缺口。"]
  ];
  const rev="ef9e0b85e6a73e149879cc1994407401d51e7842";
  const upstream="https://github.com/alexeygrigorev/ai-engineering-field-guide";
  const market = {
    roles:[{id:"all",label:"全部岗位",short:"全部",n:9760},{id:"first",label:"AI 系统构建",short:"AI-First",n:6721},{id:"support",label:"AI 支持",short:"AI-Support",n:2504},{id:"ml",label:"传统机器学习",short:"ML-First",n:442}],
    skills:[
      ["Python",6991,5100,1505,370],["Agent 任一项",5482,4976,483,20],["RAG",3916,3711,190,15],
      ["RAG 与 Agent 同现",3183,3076,106,1],["CI/CD",3603,2466,1019,113],["Docker",2366,1692,581,88],
      ["Kubernetes",2307,1521,701,80],["LangChain",2057,1955,98,4],["可观测性",2018,1565,435,18],
      ["PyTorch",1664,1261,137,263],["MCP",1518,1368,148,2]
    ],
    source:upstream+"/tree/"+rev+"/job-market/data_structured",
    method:upstream+"/blob/"+rev+"/role/08-trends-appendix.md"
  };
  const stages=["待投递","已投递","面试中","已获 offer","已结束"];
  const labs=["project","ranking","inference","evaluation","tool","retrieval","market"];
  const journals=["progress","jobs","notes"];
  const sectionNames={start:"学习路线",lesson:"课程",lab:"实验室",journal:"学习记录"};
  const key="ai-engineering-workbench.v1";
  const num = n => n.toLocaleString("en-US");
  const pct = (n,d) => d ? (100*n/d).toFixed(1)+"%" : "—";
  const clamp = (v,low,high) => Math.min(high,Math.max(low,v));
  const str = (s,max=4000) => typeof s === "string" ? s.slice(0,max) : "";
  const plainObject = v => !!v && typeof v==="object" && !Array.isArray(v);
  const validJobId = id => typeof id === "string" && /^[a-z0-9-]{1,75}$/i.test(id);
  const validUrl = value => {
    try { const u=new URL(value); return ["https:","http:"].includes(u.protocol)?u.href:""; } catch { return ""; }
  };
  const validLesson = id => byId.has(id);
  const path = (id,step=0) => "#/lesson/"+id+"/"+(step+1);
  const phaseLabels=["先看任务","跟做示范","独立完成","复盘与迁移"];
  const reportRevision="workbench-2026-12-08-course";
  const projects=window.WorkbenchProjectPlan?.cases||{};
  const validProject=id=>Object.hasOwn(projects,id);
  const projectPath=id=>"#/project/"+(validProject(id)?id:"api");
  const studioFiles=["studio_rag.py","studio_agent.py","studio_extract.py","data/studio-catalog.json"];
  const validArtifact = name => ["starter.py","learner.py","project_app.py","project_policy.json",...studioFiles].includes(name)||
    (typeof name==="string"&&lessons.some(lesson=>lesson.teaching.file===name));
  function receipt(value,id){
    if(!plainObject(value)||!validLesson(id)||value.lesson!==id||value.revision!==reportRevision||
       value.artifact!==course[id].file||!Array.isArray(value.checks))return null;
    const checks=value.checks.slice(0,10).filter(row=>plainObject(row)&&typeof row.rule==="string")
      .map(row=>({rule:str(row.rule,440),ok:row.ok===true,detail:str(row.detail,600)}));
    const digest=typeof value.digest==="string"&&/^[0-9a-f]{64}$/.test(value.digest)?value.digest:null;
    const passed=!!(digest&&checks.length&&checks.every(row=>row.ok)&&value.status==="passed");
    return {lesson:id,revision:reportRevision,artifact:course[id].file,checks,digest,
      status:passed?"passed":value.status==="missing"?"missing":"failed",date:str(value.date,40)};
  }
  const passedLab = (state,id) => state.assessment?.[id]?.status==="passed";
  function projectReceipt(value,id){
    if(!validProject(id)||!plainObject(value)||value.scenario!==id||value.revision!=="support-project-v1"||!Array.isArray(value.checks))return null;
    const checks=value.checks.slice(0,32).filter(row=>plainObject(row)&&typeof row.name==="string")
      .map(row=>({name:str(row.name,220),ok:row.ok===true,evidence:str(row.evidence,600)}));
    const digest=typeof value.digest==="string"&&/^[0-9a-f]{64}$/.test(value.digest)?value.digest:null;
    return {scenario:id,revision:"support-project-v1",checks,digest,date:str(value.date,40),
      passed:!!(digest&&checks.length&&checks.every(row=>row.ok))};
  }
  function route(hash,last) {
    const a=String(hash||"").replace(/^#\/?/,"").split("/");
    if(!a[0]||a[0]==="start"||a[0]==="studio"){
      const project=["rag","agent","extract","fsdl"].includes(a[1])?a[1]:null;
      const tab=["build","eval","deploy","debug"].includes(a[2])?a[2]:"build";
      return {view:"studio",project,tab};
    }
    if(a[0]==="project")return {view:"project",scenario:validProject(a[1])?a[1]:"api"};
    if(a[0]==="route")return {view:"start"};
    if(a[0]==="lab"){
      const tab=labs.includes(a[1])?a[1]:labs[0];
      if(tab==="project"&&/^[a-z0-9-]{1,32}$/.test(a[2]||"")){
        return {view:"lab",tab,task:a[2],...(a[3]==="demo"?{activity:"demo"}:{})};
      }
      return {view:"lab",tab};
    }
    if(a[0]==="journal") return {view:"journal",tab:journals.includes(a[1])?a[1]:journals[0]};
    let id=a[0]==="lesson" && validLesson(a[1]) ? a[1] : "";
    id=id||"role-map";
    return {view:"lesson",id,step:clamp((parseInt(a[2],10)||1)-1,0,byId.get(id).steps.length-1),
      ...(a[3]==="extra"?{extra:true}:{})};
  }
  function clean(data) {
    const v=plainObject(data)?data:{};
    const state={version:1,last:{id:"foundations-code",step:0},theme:v.theme==="dark"?"dark":"light",visited:{},passed:[],casePassed:[],bookmarks:[],notes:{},jobs:[],start:str(v.start,40),labs:{},groups:[],code:typeof v.code==="string"?str(v.code,250000):null,drafts:{},assessment:{},review:{},projectChecks:{},lastProject:validProject(v.lastProject)?v.lastProject:"api"};
    if(v.last && validLesson(v.last.id)) state.last={id:v.last.id,step:clamp(Math.trunc(Number(v.last.step))||0,0,byId.get(v.last.id).steps.length-1)};
    for(const lesson of lessons){
      const id=lesson.id;
      if(Array.isArray(v.visited?.[id])) state.visited[id]=[...new Set(v.visited[id].filter(s=>Number.isInteger(s)&&s>=0&&s<lesson.steps.length))];
      if(typeof v.notes?.[id]==="string" && v.notes[id].trim()) state.notes[id]=str(v.notes[id],6000);
      const saved=receipt(v.assessment?.[id],id);if(saved)state.assessment[id]=saved;
      if(typeof v.review?.[id]==="string"&&v.review[id].trim())state.review[id]=str(v.review[id],6000);
    }
    for(const field of ["passed","casePassed","bookmarks"]) if(Array.isArray(v[field])) state[field]=[...new Set(v[field].filter(validLesson))];
    if(Array.isArray(v.groups)) state.groups=[...new Set(v.groups.filter(id=>groups.some(g=>g.id===id)))];
    const ids=new Set();
    if(Array.isArray(v.jobs)) for(const job of v.jobs.slice(0,2000)){
      if(!plainObject(job)||!validJobId(job.id)||ids.has(job.id)||!str(job.company,100).trim()||!str(job.role,120).trim()) continue;
      ids.add(job.id); state.jobs.push({id:job.id,company:str(job.company,100),role:str(job.role,120),stage:stages.includes(job.stage)?job.stage:stages[0],url:validUrl(str(job.url,1000)),evidence:str(job.evidence,600),date:str(job.date,10)});
    }
    if(plainObject(v.labs)) for(const name of labs) if(typeof v.labs[name]==="string") state.labs[name]=str(v.labs[name],450);
    if(plainObject(v.drafts))for(const [name,value] of Object.entries(v.drafts)){
      if(validArtifact(name)&&typeof value==="string")state.drafts[name]=str(value,name.endsWith(".py")?250000:18000);
    }
    if(plainObject(v.projectChecks))for(const [id,value] of Object.entries(v.projectChecks)){
      const record=projectReceipt(value,id);if(record)state.projectChecks[id]=record;
    }
    return state;
  }
  let storageOK=true;
  function load(){ try{return clean(JSON.parse(localStorage.getItem(key)||"{}"));}catch{storageOK=false;return clean({});} }
  function persist(state){try{localStorage.setItem(key,JSON.stringify(state));storageOK=true;}catch{storageOK=false;}return storageOK;}
  function visitedAll(state,lesson){return (state.visited[lesson.id]||[]).length===lesson.steps.length;}
  function noteVisit(state,id,step){const steps=state.visited[id]||(state.visited[id]=[]);if(!steps.includes(step))steps.push(step);state.last={id,step};}
  function search(term){
    const q=term.trim().toLocaleLowerCase();
    if(!q) return [];
    const hits=[];
    for(const l of lessons){
      const teaching=l.teaching;
      if((teaching.title+" "+teaching.goal+" "+teaching.task).toLocaleLowerCase().includes(q)){
        hits.push({lesson:l,index:teaching.title.toLocaleLowerCase().includes(q)?0:2,match:teaching.title,rank:0});
      }
      const intro=(l.title+" "+l.week+" "+l.intro).toLocaleLowerCase();
      if(intro.includes(q)) hits.push({lesson:l,index:0,match:l.title,rank:l.title.toLocaleLowerCase().includes(q)?0:2});
      const c=l.practice;
      if(c && [c.title,c.brief,c.check.prompt,c.transfer.task,...c.analysis.map(a=>a.title+" "+a.text)].join(" ").toLocaleLowerCase().includes(q)){
        hits.push({lesson:l,index:0,match:c.title,caseMatch:true,extra:true,rank:c.title.toLocaleLowerCase().includes(q)?0:3});
      }
      for(const [i,s] of l.steps.entries()){
        const header=(s.title+" "+s.label).toLocaleLowerCase();
        if(header.includes(q)||[s.body,s.field,s.value].join(" ").toLocaleLowerCase().includes(q)) hits.push({lesson:l,index:i,match:s.title,extra:true,rank:header.includes(q)?1:3});
      }
    }
    const seen=new Set();
    return hits.sort((a,b)=>a.rank-b.rank).filter(hit=>{const id=hit.lesson.id+"."+hit.index+"."+Boolean(hit.extra);if(seen.has(id))return false;seen.add(id);return true;}).slice(0,35);
  }
  function retrieve(query,mode,k){
    const norm=s=>s.normalize("NFKC").trim().toLowerCase();
    const q=norm(query), data=window.AIEW_RETRIEVAL;
    if(!q) return [];
    const groups=data.synonyms.map(g=>g.map(norm));
    const expansions=mode==="expanded"?groups.filter(g=>g.some(word=>q.includes(word))).flat():[];
    return data.docs.map(doc=>{
      const direct=[],expanded=[];
      for(const term of doc.terms){const t=norm(term);if(q.includes(t))direct.push(term);else if(expansions.includes(t))expanded.push(term);}
      const score=direct.length*3+expanded.length;
      return {doc,score,direct,expanded};
    }).filter(item=>item.score>0).sort((a,b)=>b.score-a.score||a.doc.id.localeCompare(b.doc.id)).slice(0,k);
  }
  function benchmark(mode,k){
    const rows=window.AIEW_RETRIEVAL.queries.map(q=>{const results=retrieve(q.text,mode,k);return {q,results,hit:results.some(x=>q.gold.includes(x.doc.id)),silent:!results.length};});
    const known=rows.filter(r=>r.q.gold.length), unknown=rows.filter(r=>!r.q.gold.length);
    return {rows,hits:known.filter(r=>r.hit).length,total:known.length,refusals:unknown.filter(r=>r.silent).length,unknown:unknown.length};
  }
  function evaluate(known,unknown,hit,grounded,abstain){
    return {retrieval:pct(hit,known),grounded:pct(grounded,known),abstention:pct(abstain,unknown),total:known+unknown};
  }
  function runTool(drafts,request){
    const key=request.key.trim(),title=request.title.trim();
    if(!key||!title) return {status:"校验失败",detail:"请求标识和草稿标题都需要填写。"};
    const old=drafts.find(d=>d.key===key);
    if(old && old.title!==title) return {status:"参数冲突",detail:"同一标识已用于不同的草稿内容。改回原参数，或为新任务换一个标识。"};
    if(request.fault==="before") return {status:"写入前超时",detail:"本次没有写入。保留标识，切换到正常返回后重试。"};
    const doc=old||{key,title,id:"D-"+String(drafts.length+1).padStart(3,"0")};
    if(!old) drafts.push(doc);
    if(request.fault==="after") return {status:"回执丢失",detail:"草稿 "+doc.id+" 已在存储里。用相同标识和参数重试，可以取回原回执。"};
    return {status:old?"复用现有草稿":"创建成功",detail:(old?"找到之前的草稿 ":"已写入草稿 ")+doc.id+"。",id:doc.id};
  }
  window.Workbench={lessons,byId,groups,starts,market,stages,labs,journals,sectionNames,key,num,pct,clamp,path,route,clean,load,persist,visitedAll,noteVisit,search,retrieve,benchmark,evaluate,runTool,validUrl,phaseLabels,receipt,passedLab,validArtifact,studioFiles,projectPath,projectReceipt,storageOK:()=>storageOK};
})();
