const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const storage = new Map();
const window = {};
const context = vm.createContext({
  window, URL, localStorage: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key,value) => storage.set(key,value)
  }
});
for (const file of ["course-core.js","course-career.js","cases-core.js","cases-career.js","case-rules.js","lab-data.js","practicum-files.js","project-plan.js","model.js","ui.js","school.js","engineering.js","practical.js","coding.js","activities.js","project-workspace.js"]) {
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..","dist",file),"utf8"),context,{filename:file});
}
const M = window.Workbench;
const byJSON = value => JSON.parse(JSON.stringify(value));

test("curriculum has four distinct steps, an answer, an artifact and source references per lesson", () => {
  assert.equal(M.lessons.length,20);
  assert.equal(M.byId.size,20);
  assert.deepEqual(byJSON(M.groups.map(g=>M.lessons.filter(l=>l.group===g.id).length)),[2,4,4,4,3,3]);
  for (const l of M.lessons) {
    assert.equal(l.steps.length,4,l.id);
    assert.equal(new Set(l.steps.map(s=>s.label)).size,4,l.id);
    assert.ok(l.intro && l.artifact && l.quiz.explanation);
    assert.ok(l.quiz.correct >= 0 && l.quiz.correct < l.quiz.choices.length);
    for (const s of l.steps) assert.ok(s.body.length>=60 && s.title && s.value && s.field,l.id);
    for (const s of l.sources) assert.equal(new URL(s.url).protocol,"https:");
  }
});
test("jumping to the last step does not complete a lesson or pass its quiz", () => {
  const state=M.clean({}), lesson=M.byId.get("role-map");
  for(const step of [0,3,3,1]) M.noteVisit(state,lesson.id,step);
  assert.equal(M.visitedAll(state,lesson),false);
  M.noteVisit(state,lesson.id,2);
  assert.equal(M.visitedAll(state,lesson),true);
  assert.equal(state.passed.length,0);
  assert.deepEqual(byJSON(M.route(M.path(lesson.id,3))),{view:"lesson",id:"role-map",step:3});
});
test("search opens the exact matching step and rejects blank queries", () => {
  const lesson=M.byId.get("role-map"), target=lesson.steps[2];
  assert.ok(M.search(target.title).some(x=>x.lesson.id===lesson.id && x.index===2));
  assert.equal(M.search("  ").length,0);
});
test("two retrieval strategies and benchmark use the same local scorer", () => {
  const d=window.AIEW_RETRIEVAL, ids=new Set(d.docs.map(doc=>doc.id));
  for(const q of d.queries) for(const id of q.gold) assert.ok(ids.has(id));
  const literal=M.benchmark("literal",1), expanded=M.benchmark("expanded",1);
  assert.equal(literal.hits,9);assert.equal(expanded.hits,12);
  for(const result of [literal,expanded]){
    assert.equal(result.total,12);assert.equal(result.unknown,2);assert.equal(result.refusals,2);
  }
  const q=d.queries.find(q=>q.id==="q-deps-paraphrase");
  assert.equal(M.retrieve(q.text,"literal",1).length,0);
  assert.ok(q.gold.includes(M.retrieve(q.text,"expanded",1)[0].doc.id));
  assert.equal(M.retrieve("","expanded",3).length,0);
});
test("observed skill rates and exercise denominators stay separate", () => {
  const r=M.market.roles, line=M.market.skills.find(s=>s[0]==="RAG 与 Agent 同现");
  assert.equal(M.pct(line[2],r[1].n),"45.8%");assert.equal(M.pct(line[3],r[2].n),"4.2%");
  assert.deepEqual(byJSON(M.evaluate(20,10,17,0,10)),{retrieval:"85.0%",grounded:"0.0%",abstention:"100.0%",total:30});
});
test("a missing tool receipt is safe to retry; a reused key cannot silently change the draft", () => {
  const drafts=[];
  const request={key:"t-01",title:"first",fault:"before"};
  assert.equal(M.runTool(drafts,request).status,"写入前超时");
  assert.equal(drafts.length,0);
  assert.equal(M.runTool(drafts,{...request,fault:"after"}).status,"回执丢失");
  assert.equal(M.runTool(drafts,{...request,fault:"normal"}).id,drafts[0].id);
  assert.equal(M.runTool(drafts,{...request,title:"changed",fault:"normal"}).status,"参数冲突");
  assert.equal(M.runTool(drafts,{...request,key:" "}).status,"校验失败");
  assert.equal(drafts.length,1);
});
test("import preserves existing work, drops malformed records, and keeps a round-trippable backup", () => {
  const local=M.clean({notes:{"role-map":"本机笔记"},bookmarks:["role-map"],visited:{"role-map":[0,1]}});
  const incoming={notes:{"role-map":"导入内容","model-api":"另一课"},passed:["model-api","missing"],visited:{"role-map":[1,3,90]},jobs:[{company:"A",role:"AI"},{id:"j-1",company:"A",role:"AI",url:"javascript:alert(1)"}]};
  const result=window.WorkbenchUI.merge(local,incoming);
  assert.equal(result.jobs.length,1);assert.equal(result.jobs[0].url,"");
  assert.equal(result.notes["role-map"],"本机笔记");assert.equal(result.notes["model-api"],"另一课");
  assert.deepEqual(byJSON(result.visited["role-map"]),[0,1,3]);assert.deepEqual(byJSON(result.passed),["model-api"]);
  M.persist(result);assert.deepEqual(byJSON(M.load()),byJSON(result));
});

test("every case presents original evidence, solvable rules, numerical feedback and an independent assignment", () => {
  const P=window.WorkbenchPractice;
  for(const lesson of M.lessons){
    const c=lesson.practice;
    assert.ok(c.title && c.brief && window.AIEW_CASE_RULES[lesson.id]?.length,lesson.id);
    assert.ok(c.analysis.length>=2 && c.transfer.criteria.length>=2 && c.transfer.failure,lesson.id);
    assert.ok(c.exhibit.rows.length>=2 && c.exhibit.rows.every(row=>row.length===c.exhibit.columns.length),lesson.id);
    assert.ok(c.sources.every(s=>new URL(s.url).protocol==="https:"));
    assert.ok(P.numericCheck(c.check.answer,c.check),lesson.id);
    for(const wrong of ["",null,"0x10","1e2",c.check.answer+c.check.tolerance+1])assert.equal(P.numericCheck(wrong,c.check),false);
    const view=P.caseView(lesson,false);
    assert.ok(view.indexOf("计算约定")<view.indexOf("用这份数据作答"));
  }
  assert.ok(P.numericCheck("８２．９",M.byId.get("role-map").practice.check));
  assert.ok(M.search("BM25").some(result=>result.caseMatch));
});
test("hybrid retrieval reproduces stale citations, version repair and loss during packing", ()=>{
  const E=window.EngineeringLab,raw=E.rankRun(E.rankDefault);
  assert.equal(raw.citation.id,"A1");assert.equal(raw.value,"7 天");assert.equal(raw.correct,false);
  const filtered={...E.rankDefault,versioned:true}, fixed=E.rankRun(filtered);
  assert.equal(fixed.citation.id,"A2");assert.equal(fixed.value,"30 天");assert.ok(fixed.correct);
  const starved=E.rankRun({...filtered,budget:55});
  assert.equal(starved.citation,undefined);assert.ok(starved.used<=55);assert.equal(starved.correct,false);
  const unknown=E.rankRun({...filtered,query:"restore"});
  assert.equal(unknown.correct,true);assert.ok(unknown.packed.length>0);assert.equal(unknown.citation,undefined);
  for(const method of ["bm25","cosine","rrf"]){
    const row=E.rankRun({...filtered,method}).ordered[0];
    assert.ok(row.terms.every(w=>w.weight>=0));
    assert.ok(Math.abs(row.fused-((row.lrank?1/(60+row.lrank):0)+(row.drank?1/(60+row.drank):0)))<1e-12);
  }
});
test("KV sizing, token intervals and a frozen classification threshold can be reproduced from inputs", ()=>{
  const E=window.EngineeringLab,gqa=E.capacity(E.capacityDefault),mha=E.capacity({...E.capacityDefault,heads:32});
  assert.equal(gqa.perToken,131072);assert.equal(gqa.reserved,4*2**30);assert.equal(gqa.limit,12);
  assert.equal(mha.limit,3);assert.equal(mha.fits,false);
  assert.equal(E.latency(E.traces[1]).queue,580);assert.equal(E.latency(E.traces[2]).tpot,30);
  assert.equal(E.latency({...E.traces[0],tokens:1}).tpot,null);
  assert.equal(E.triage("dev",.5).cost,2);assert.equal(E.triage("holdout",.5).cost,8);
  assert.deepEqual(byJSON(E.triage("holdout",.5).counts),{TP:2,FP:3,FN:1,TN:2});
});
test("browser editor and lab downloads share source, and version-one backups keep learner code with independent case results", ()=>{
  const files=window.AIEW_PROJECT_FILES;
  assert.ok(files["course.json"]&&files["study.py"]&&files["data/scenarios.json"]);
  for(const [name,contents] of Object.entries(files))assert.equal(contents,fs.readFileSync(path.join(__dirname,"../web/practicum",name),"utf8"));
  const legacy=M.clean({version:1,passed:["model-api"]});
  assert.equal(legacy.code,null);assert.equal(legacy.casePassed.length,0);
  const fresh=window.WorkbenchUI.merge(legacy,{code:"print(3)",casePassed:["role-map","fake"]});
  assert.equal(fresh.code,"print(3)");assert.deepEqual(byJSON(fresh.casePassed),["role-map"]);
  assert.equal(window.WorkbenchUI.merge(fresh,{code:"print(4)"}).code,"print(3)");
  assert.equal(window.WorkbenchUI.merge({...fresh,code:""},{code:"print(4)"}).code,"");
});

test("lesson programming links select their own terminal task and open to a shell before the editor", ()=>{
  const coding=window.WorkbenchCoding;
  for(const lesson of M.lessons){
    const destination=M.route(coding.pathFor(lesson.id));
    assert.equal(destination.tab,"project");
    assert.ok(coding.tasks[destination.task],lesson.id);
  }
  assert.equal(M.route(coding.pathFor("grounded-answers")).task,"grounded-answers");
  const side=coding.view(M.clean({}),"tool-loop");
  assert.ok(side.includes("terminal-host")&&side.indexOf("terminal-host")<side.indexOf("terminal-side"));
  assert.ok(side.includes("brief tool-loop")&&!side.includes('id="coding-source"'));
  const home=fs.readFileSync(path.join(__dirname,"../dist/terminal.html"),"utf8");
  assert.ok(home.includes("./index.html#/lab/project"));
});

test("the curriculum evidence view distinguishes URL visits, old quizzes and real artifact receipts", ()=>{
  const S=window.WorkbenchSchool;
  const l=M.byId.get("foundations-code"), state=M.clean({visited:{[l.id]:[0,1,2,3]},passed:[l.id],casePassed:[l.id]});
  assert.equal(M.route("").view,"studio");
  assert.equal(M.route("#/studio/agent/debug").project,"agent");
  assert.equal(M.route("#/studio/rag/eval").tab,"eval");
  assert.equal(M.route("#/studio/fsdl").project,"fsdl");
  assert.equal(M.route("#/route").view,"start");
  assert.equal(M.passedLab(state,l.id),false);
  assert.equal(M.route(S.labPath(l.id,"demo")).activity,"demo");
  assert.equal(M.route(M.path(l.id,2)+"/extra").extra,true);
  const result={lesson:l.id,revision:"workbench-2026-12-08-course",artifact:l.teaching.file,digest:"e".repeat(64),checks:[{rule:"deterministic",ok:true}],status:"passed"};
  assert.equal(M.receipt({...result,revision:"expired"},l.id),null);
  assert.equal(M.receipt({...result,checks:[{rule:"deterministic",ok:false}]},l.id).status,"failed");
  state.assessment[l.id]=M.receipt(result,l.id);
  state.review[l.id]="Review evidence";
  assert.match(S.receiptMarkdown(state),/Review evidence/);
  assert.ok(M.passedLab(M.clean(state),l.id));
  assert.match(S.lesson(l,2,state),/上机通过/);
  assert.match(S.lesson(l,3,state),/同伴怎么审/);
  for(const lesson of M.lessons){
    assert.equal(lesson.teaching.walkthrough.length,3);
    assert.equal(lesson.teaching.rubric.length,3);
    for(let step=0;step<4;step++)assert.ok(S.lesson(lesson,step,state).includes(lesson.teaching.title));
  }
});

test("project-first navigation preserves the curriculum and stores live receipts with exact code digests",()=>{
  const plan=window.WorkbenchProjectPlan;
  assert.deepEqual(byJSON(plan.phases.flatMap(phase=>phase.cases)),Object.keys(plan.cases));
  for(const [id,scenario] of Object.entries(plan.cases)){
    assert.equal(M.route(M.projectPath(id)).scenario,id);
    assert.ok(M.byId.has(scenario.lesson));
    assert.ok(scenario.steps.length>=3&&scenario.request.path&&scenario.check);
    assert.match(window.WorkbenchProject.view(M.clean({}),id),/启动服务/);
  }
  const report={scenario:"api",revision:"support-project-v1",checks:[{name:"HTTP",ok:true,evidence:"200"}],digest:"a".repeat(64)};
  assert.ok(M.projectReceipt(report,"api").passed);
  assert.ok(!M.projectReceipt({...report,digest:"bad"},"api").passed);
  assert.equal(M.projectReceipt({...report,scenario:"unknown"},"api"),null);
  const result=M.clean({projectChecks:{api:report},drafts:{"project_app.py":"print(1)","project_policy.json":"{}","../try":""}});
  assert.ok(result.projectChecks.api.passed);
  assert.equal(Object.keys(result.drafts).length,2);
  assert.match(window.WorkbenchProject.catalog(result,"api"),/1 \/ 8/);
});
