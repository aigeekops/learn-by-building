"use strict";
(() => {
  const M=window.Workbench,U=window.WorkbenchUI,S=window.WorkbenchSchool;
  const {h,icon}=U;
  const files=window.AIEW_PROJECT_FILES;
  const scenarios=JSON.parse(files["data/scenarios.json"]);
  const aliases={version:"foundations-code",inspect:"foundations-data",rank:"search-index",evidence:"grounded-answers",retry:"tool-loop",dev:"evaluate",holdout:"evaluate",all:"release-ci",reference:"portfolio"};
  const tasks=Object.fromEntries(M.lessons.map(l=>[l.id,l.teaching]));
  const $=id=>document.getElementById(id);
  const functions={"foundations-code":"rank_titles","foundations-data":"import_revision","model-api":"classify_with_budget",
    "search-index":"retrieve","grounded-answers":"answer","retrieval-test":"retrieval_metrics","tool-loop":"create_draft","release-ci":"release_decision"};
  const pathFor=id=>S.labPath(id);
  const taskId=id=>Object.hasOwn(tasks,id)?id:aliases[id]||"foundations-code";

  let context,task=taskId(),activity="work",file=tasks[task].file,panel="task";
  let screen,fit,observer,surface,shell,engine,loadingOffline;
  let mode="idle",generation=0,message="准备 Linux…",notice="",atPrompt=false;
  let pendingWrite,checking;
  const dirty=new Set();
  const waiters=new Set();

  function draftValue(state,name){
    if(Object.hasOwn(state.drafts,name))return state.drafts[name];
    if(name==="starter.py"&&state.code!==null)return state.code;
    if(Object.hasOwn(files,name))return files[name];
    const id=name.split("/").pop().replace(/\.json$/,"");
    const sample=scenarios[id];
    if(!sample)return "";
    return JSON.stringify({case:sample.work.case,answers:Object.fromEntries(Object.keys(tasks[id].fields).map(key=>[key,null]))},null,2)+"\n";
  }
  function saveDraft(name,value,state){
    state.drafts[name]=value;
    if(name==="starter.py")state.code=value===files[name]?null:value;
  }
  function offlineEngine(){
    if(window.AIEWOfflineEngine)return Promise.resolve(window.AIEWOfflineEngine);
    if(!loadingOffline)loadingOffline=new Promise((resolve,reject)=>{
      const tag=document.createElement("script");tag.src="./offline-engine.js";
      tag.onload=()=>resolve(window.AIEWOfflineEngine);
      tag.onerror=()=>{loadingOffline=null;reject(new Error("请解压完整便携包，或在此目录运行 python3 -m http.server 8000 后在 localhost:8000 打开。"));};
      document.head.append(tag);
    });
    return loadingOffline;
  }
  function syncTask(id,nextActivity){
    const next=taskId(id);
    const lessonChanged=next!==task;
    task=next;activity=nextActivity==="demo"?"demo":"work";
    if(lessonChanged){file=tasks[task].file;panel="task";}
  }
  function sideView(state){
    const info=tasks[task];
    const tabs=`<nav class="practice-switch" aria-label="上机侧栏"><button data-action="terminal-panel" data-id="task" aria-pressed="${panel==="task"}">本课任务</button><button data-action="terminal-panel" data-id="editor" aria-pressed="${panel==="editor"}">文件编辑器</button></nav>`;
    if(panel==="editor"){
      const fileNames=[...new Set([info.file,"starter.py","learner.py","data/policies.json","data/dev.json","test_workbench.py","reference.py","solutions_engine.py"])];
      const names=fileNames.map(f=>`<option ${f===file?"selected":""}>${h(f)}</option>`).join("");
      const editable=M.validArtifact(file);
      return tabs+`<div class="terminal-side-body"><label for="code-file">工程文件</label><select id="code-file">${names}</select>
       <label class="sr-only" for="coding-source">当前文件</label><textarea id="coding-source" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off" maxlength="${file.endsWith(".py")?250000:18000}" ${editable?"":"readonly"}>${h(draftValue(state,file))}</textarea>
       <small id="code-mode">${editable?(dirty.has(file)?"草稿待写入 Linux":"可编辑文件"):"参考资料"}</small>
       ${editable?`<div class="guest-commands"><button class="btn primary" data-action="terminal-write">写入 Linux</button><button class="btn soft" data-action="terminal-read">从 Linux 读取</button><button class="btn text-btn" data-action="download-code">下载文件</button></div>`:""}<p>终端也可使用 <code>vi ${h(info.file)}</code> 编辑。核验会读取 Linux 中的文件。</p></div>`;
    }
    const options=Object.entries(tasks).map(([id,item])=>`<option value="${id}" ${id===task?"selected":""}>${h(item.title)}</option>`).join("");
    const command=activity==="demo"?S.exec("demo",task):S.exec("brief",task);
    return tabs+`<div class="terminal-side-body"><label for="terminal-task">当前课程</label><select id="terminal-task">${options}</select>
     <div class="terminal-activity"><a href="${S.labPath(task,"demo")}" ${activity==="demo"?'aria-current="page"':""}>跟做示范</a><a href="${S.labPath(task)}" ${activity==="work"?'aria-current="page"':""}>独立任务</a></div>
     <p>${h(activity==="demo"?info.demo:info.task)}</p><pre class="task-command"><code>${h(command)}</code></pre>
     <button class="btn soft" data-action="terminal-insert" data-id="prompt">填入命令</button>
     ${activity==="work"?`<div class="terminal-actions"><button class="btn soft" data-action="terminal-open-file">编辑 ${h(info.file.split("/").pop())}</button></div><a href="${M.path(task,2)}">查看交付标准和提示</a>`:`<p>填入后按 Enter。读完输出，回课文逐项核对过程。</p><a href="${M.path(task,1)}">回示范讲解</a>`}</div>`;
  }
  function consoleView(){
    return `<section class="console-box" id="console-box" aria-label="交互式 Linux 终端">
      <div class="console-tool"><strong>${icon("code",16)} Linux shell</strong><span id="guest-status" role="status">${h(message)}</span><button data-action="terminal-full" title="全屏终端" aria-label="全屏终端">${icon("expand",16)}</button></div>
      <div id="terminal-host" aria-label="Linux 终端显示区域"></div>
      <div class="term-keys" aria-label="终端按键">${[["interrupt","Ctrl C"],["tab","Tab"],["up","↑"],["down","↓"],["esc","Esc"],["enter","Enter"]].map(([key,label])=>`<button data-action="terminal-key" data-id="${key}">${label}</button>`).join("")}<button class="session-btn" data-action="terminal-connect">启动终端</button><button class="session-btn" data-action="terminal-stop">停止</button></div>
      </section>`;
  }
  function view(state,id,nextActivity){
    syncTask(id,nextActivity);
    return `<header class="terminal-page-head"><h2>上机终端</h2><a href="${M.path(task,activity==="demo"?1:2)}">${h(tasks[task].title)}</a></header>
      <div class="terminal-layout">${consoleView()}<aside class="terminal-side" id="terminal-side">${sideView(state)}</aside></div>
      <div class="session-foot"><span id="terminal-notice" role="status">${h(notice||"在同一个 shell 中运行命令、编辑文件和重试。")}</span><div class="control-row">${activity==="work"?'<button class="btn primary" data-action="terminal-check">核验产物</button>':""}<button class="btn text-btn" data-action="terminal-log">导出终端记录</button></div></div>
      <div id="terminal-report" aria-live="polite">${state.assessment[task]?S.report(state,task):""}</div>`;
  }
  function note(text){notice=text;if($("terminal-notice"))$("terminal-notice").textContent=text;}
  function controls(){
    if($("guest-status"))$("guest-status").textContent=message;
    document.querySelectorAll('[data-action="terminal-key"],[data-action="terminal-write"],[data-action="terminal-read"]').forEach(el=>el.disabled=mode!=="ready");
    const query=action=>document.querySelector('[data-action="'+action+'"]');
    const command=query("terminal-insert");if(command)command.disabled=mode!=="ready"||!atPrompt;
    const check=query("terminal-check");if(check)check.disabled=mode!=="ready"||!!checking;
    const start=query("terminal-connect");if(start)start.hidden=["loading","ready","stopping"].includes(mode);
    const stop=query("terminal-stop");if(stop)stop.hidden=mode!=="ready"&&mode!=="loading";
  }
  function status(value){message=value;controls();}
  function showSide(){
    if($("terminal-side")&&context)$("terminal-side").innerHTML=sideView(context.state);
    controls();
  }
  function resize(){if(fit&&surface?.isConnected&&surface.clientWidth>0)fit.fit();}
  function attach(state,save,id,nextActivity,onAssessment,autoStart=true){
    context={state,save,onAssessment};syncTask(id,nextActivity);
    const host=$("terminal-host");if(!host)return;
    if(surface)host.append(surface);
    controls();requestAnimationFrame(resize);
    if(autoStart&&mode==="idle")void connect();
  }
  function settleRuntime(error){
    for(const waiter of waiters){
      if(error)waiter.reject(error);else waiter.resolve(engine);
    }
    waiters.clear();
  }
  function runtime(){
    if(mode==="ready")return Promise.resolve(engine);
    if(mode==="stopping")return Promise.reject(new Error("Linux 正在结束会话，请稍后重试。"));
    const promise=new Promise((resolve,reject)=>waiters.add({resolve,reject}));
    if(mode!=="loading")void connect();
    return promise;
  }
  function markDirty(name,isDirty=true){
    if(isDirty)dirty.add(name);else dirty.delete(name);
  }
  function focus(){
    resize();
    screen?.focus();
  }
  async function insertCommand(command){
    await runtime();
    if(!shell||!atPrompt)throw new Error("请在 shell 的命令提示符处再填入命令。");
    await shell.write("\x15"+command);
    focus();
  }
  async function connect(){
    if(["loading","ready","stopping"].includes(mode))return;
    const id=++generation;mode="loading";atPrompt=false;notice="";status("正在载入终端…");
    try{
      const sdk=await (location.protocol==="file:"?offlineEngine():import("./terminal-runtime.mjs"));
      if(id!==generation)return;
      engine=sdk;screen?.dispose();observer?.disconnect();
      surface=document.createElement("div");surface.className="pty-surface";$("terminal-host")?.replaceChildren(surface);
      screen=new sdk.Terminal({fontSize:14,lineHeight:1.18,fontFamily:"Menlo, Consolas, monospace",cursorBlink:true,scrollback:1800,screenReaderMode:true,allowProposedApi:true,theme:{background:"#142237",foreground:"#e3ecfa",cursor:"#9dc3ff",selectionBackground:"#425c82"}});
      fit=new sdk.FitAddon();screen.loadAddon(fit);screen.open(surface);resize();observer=new ResizeObserver(resize);observer.observe(surface);
      screen.textarea?.setAttribute("aria-label","Linux 命令行");screen.writeln("正在启动课程 Linux…");
      screen.onResize(({cols,rows})=>{if(mode==="ready")shell?.resize(cols,rows);});
      screen.parser.registerOscHandler(133,data=>{if(data==="A"){atPrompt=true;controls();}return true;});
      screen.onData(data=>{if(!shell)return;if(/[\r\n]/.test(data)){atPrompt=false;controls();}void shell.write(data).catch(()=>{});});
      const drafts={...context.state.drafts};
      if(context.state.code!==null&&!Object.hasOwn(drafts,"starter.py"))drafts["starter.py"]=context.state.code;
      const ready=await sdk.openTerminal(files,drafts,{cols:screen.cols,rows:screen.rows},msg=>{if(id===generation)status(msg);});
      if(id!==generation){await ready.shell.close();return;}
      for(const name of dirty)if(draftValue(context.state,name)===drafts[name])dirty.delete(name);
      shell=ready.shell;status("正在等待 Shell 提示符…");
      const tty=shell,display=screen,decoder=new TextDecoder();
      let preview="",promptReady;
      const started=new Promise(resolve=>{promptReady=resolve;});
      const drain=tty.output.pipeTo(new WritableStream({
        write(bytes){
          if(id!==generation)return;
          if(mode==="loading"){
            preview=(preview+decoder.decode(bytes,{stream:true})).slice(-1000);
            if(preview.includes("\x1b]133;A\x07"))promptReady();
          }
          // Keep the PTY drained even when xterm is below the viewport.
          display.write(bytes);
        }
      })).catch(()=>{});
      let startupTimer;
      try{
        await Promise.race([
          started,tty.ended.then(()=>{throw new Error("Shell 在显示提示符前退出。");}),
          new Promise((_,reject)=>{startupTimer=setTimeout(()=>reject(new Error("Linux 已启动，但 Shell 未返回提示符。可重新启动终端。")),38000);})
        ]);
      }finally{clearTimeout(startupTimer);}
      if(id!==generation)return;
      mode="ready";atPrompt=true;status("已连接 · /dev/pts/"+shell.pts);resize();settleRuntime();
      if(matchMedia("(min-width:741px)").matches&&surface.isConnected&&[document.body,$("main")].includes(document.activeElement))display.focus();
      try{await tty.ended;}finally{await drain;}
      if(id===generation){shell=null;await preserve();mode="closed";atPrompt=false;engine.stop();status("Shell 已退出，可重新启动。");}
    }catch(error){
      if(id!==generation)return;
      shell=null;mode="closed";atPrompt=false;engine?.stop();
      settleRuntime(error);
      status("终端未能启动");note(error?.message||String(error));screen?.writeln("\r\n"+(error?.message||String(error)));
    }
  }
  async function preserve(){
    if(!engine||!context)return;
    const names=[...new Set([...Object.values(tasks).map(l=>l.file),"project_app.py","project_policy.json",...M.studioFiles])].filter(name=>!dirty.has(name));
    let snapshot;
    try{snapshot=await engine.readArtifacts(names);}
    catch{note("无法从已退出的 Linux 读取新文件。浏览器里的草稿仍可使用。");return;}
    for(const [name,text] of Object.entries(snapshot)){
      if(dirty.has(name)||!M.validArtifact(name))continue;
      if(text!==files[name])saveDraft(name,text,context.state);
      else {
        delete context.state.drafts[name];
        if(name==="starter.py")context.state.code=null;
      }
    }
    context.save();
  }
  async function stop(){
    if(mode==="stopping")return;
    settleRuntime(new Error("Linux 已停止"));
    const wasReady=mode==="ready";generation++;mode="stopping";atPrompt=false;status("正在保存文件并结束会话…");
    try{await pendingWrite;if(wasReady)await preserve();await shell?.close();}catch{/* The shell may already have exited. */}
    shell=null;engine?.stop();mode="closed";screen?.writeln("\r\n[Linux 已停止]");status("已停止，可重新启动。");showSide();
  }
  async function applyDraft(){
    if(mode!=="ready"||!engine||pendingWrite||!M.validArtifact(file))return;
    const name=file,value=draftValue(context.state,name);
    const operation=engine.writeArtifact(name,value);pendingWrite=operation;
    try{
      await operation;
      if(draftValue(context.state,name)===value)dirty.delete(name);
      note(dirty.has(name)?"较新的草稿还在编辑器。":"已写入 /workbench/"+name+"。");
      if(file===name&&$("code-mode"))$("code-mode").textContent=dirty.has(name)?"草稿待写入 Linux":"已写入 Linux";
    }catch(err){note(err.message);}finally{if(pendingWrite===operation)pendingWrite=null;}
  }
  async function readDraft(){
    const name=file;
    if(mode!=="ready"||!M.validArtifact(name))return;
    if(dirty.has(name)&&!window.confirm("使用 Linux 文件覆盖编辑器中尚未写入的改动？"))return;
    const old=draftValue(context.state,name);
    try{
      const data=await engine.readArtifact(name);
      if(draftValue(context.state,name)===old){
        dirty.delete(name);saveDraft(name,data,context.state);context.save();showSide();note("已从 Linux 读回 "+name+"。");
      }
    }catch(err){note(err.message);}
  }
  function edit(value,state,save){
    if(!M.validArtifact(file))return;
    saveDraft(file,value,state);dirty.add(file);
    if($("code-mode"))$("code-mode").textContent=save()?"草稿待写入 Linux":"草稿在本次会话，可导出备份";
  }
  function select(name){file=name;showSide();$("code-file")?.focus({preventScroll:true});}
  function switchPanel(id){panel=id==="editor"?"editor":"task";showSide();}
  function openFile(){
    file=tasks[task].file;switchPanel("editor");
    const editor=$("coding-source");if(!editor)return;
    const target=functions[task],offset=target?editor.value.indexOf("def "+target+"("):0;
    editor.focus({preventScroll:true});
    if(offset>=0){
      editor.setSelectionRange(offset,offset);
      editor.scrollTop=Math.max(0,editor.value.slice(0,offset).split("\n").length-2)*22;
    }
    if(matchMedia("(max-width:740px)").matches)editor.scrollIntoView({block:"nearest"});
  }
  function download(){
    if(!context||!M.validArtifact(file))return;
    U.saveFile(draftValue(context.state,file),"text/plain;charset=utf-8",file.split("/").pop());
  }
  async function insert(){
    if(!shell||!atPrompt)return;
    const command=S.exec(activity==="demo"?"demo":"brief",task);
    try{await shell.write("\x15"+command);screen.focus();note("命令已填入，按 Enter 运行。");}catch(err){note(err.message);}
  }
  async function verify(){
    if(mode!=="ready"||checking||!context)return;
    const id=task,name=tasks[id].file,session=generation;
    if(dirty.has(name)){note("先把编辑器里的 "+name+" 写入 Linux，再核验。");return;}
    checking=engine.checkLesson(id,name);note("正在用课程原始数据重新核验 "+name+"…");controls();
    try{
      const raw=await checking;
      if(generation!==session)return;
      const result=M.receipt({...raw,date:new Date().toISOString()},id);
      if(!result)throw new Error("核验结果的版本或课程 ID 不匹配。");
      if(result.digest&&!dirty.has(name)){
        try{
          const snapshot=await engine.readArtifact(name);
          if(!dirty.has(name)&&snapshot.length<=(name.endsWith(".py")?250000:18000)){
            saveDraft(name,snapshot,context.state);
          }
        }catch{/* The check receipt still identifies its exact artifact. */}
      }
      if(generation!==session)return;
      context.state.assessment[id]=result;
      const saved=context.save();context.onAssessment?.();
      if(task===id&&$("terminal-report"))$("terminal-report").innerHTML=S.report(context.state,id);
      note((result.status==="passed"?"核验通过。回课程复盘，说明哪条证据支持你的判断。":"请按下方未通过的检查修订，再在同一环境重跑。")+(saved?"":" 当前浏览器存储不可用，可导出备份。"));
    }catch(err){if(generation===session)note("核验未完成。"+err.message);}
    finally{checking=null;controls();}
  }
  const keys={interrupt:"\x03",tab:"\t",up:"\x1b[A",down:"\x1b[B",esc:"\x1b",enter:"\r"};
  function sendKey(key){
    if(!shell||!Object.hasOwn(keys,key))return;
    if(key==="enter"){atPrompt=false;controls();}void shell.write(keys[key]).catch(()=>{});screen.focus();
  }
  function log(){
    if(!screen||!context)return;
    const buffer=screen.buffer.active,rows=[];
    for(let i=0;i<buffer.length;i++)rows.push(buffer.getLine(i)?.translateToString(true)||"");
    const output=rows.join("\n").trim();if(!output)return;
    context.state.labs.project=output.split("\n").filter(Boolean).slice(-5).join(" · ").slice(-440);context.save();
    U.saveFile(output+"\n","text/plain;charset=utf-8","AI-Engineering-终端记录.txt");note("终端记录已导出。");
  }
  async function full(){
    const box=$("console-box");if(!box)return;
    try{if(document.fullscreenElement)await document.exitFullscreen();else if(box.requestFullscreen)await box.requestFullscreen();else box.classList.toggle("term-expanded");}
    catch{box.classList.toggle("term-expanded");}requestAnimationFrame(resize);screen?.focus();
  }
  window.WorkbenchCoding={view,attach,connect,stop,select,edit,consoleView,runtime,runtimeReady:()=>mode==="ready",markDirty,isDirty:name=>dirty.has(name),focus,insertCommand,switchPanel,openFile,applyDraft,readDraft,download,insert,verify,sendKey,log,full,pathFor,tasks};
})();
