const sdkUrl = new URL("./runtime/sdk.mjs", import.meta.url);
const pythonUrl = new URL("./runtime/python-root.tar.gz", import.meta.url);
const encoder = new TextEncoder();
let session = 0;
let machine;
let starting;
let controller;
let embedded;
let studioTool;
let studioCommandId=0;
const projectProcesses=new Map();
const ACTIVE_PORT=8765;
const STAGE_PORT=8766;
const STUDIO_DEV=8865;
const STUDIO_STAGE=8866;
const studioProjects=new Set(["rag","agent","extract"]);

export function configureEmbedded(resources) {
  embedded = resources;
}

function assertActive(id) {
  if (id !== session) throw new DOMException("环境已停止", "AbortError");
}
export function stop() {
  session++;
  controller?.abort();
  controller = null;
  starting = null;
  const vm = machine;
  projectProcesses.clear();
  studioTool=null;
  machine = null;
  vm?.stop();
}
async function archive(url, signal) {
  const response = await fetch(url, {signal});
  if (!response.ok) throw new Error("无法载入 Python 运行时，HTTP " + response.status);
  if (typeof DecompressionStream === "function" && response.body) {
    const bytes = await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    return {"python.tar":new Uint8Array(bytes)};
  }
  return {"python.tar.gz":new Uint8Array(await response.arrayBuffer())};
}
async function boot(files, status, id) {
  const sdk = embedded?.sdk || await import(sdkUrl.href);
  assertActive(id);
  const support = await sdk.checkSupport();
  if (!support.ok) throw new Error("当前浏览器缺少这版 Unkernel 所需的 WebAssembly 功能。"+support.problems.join(" "));
  assertActive(id);
  controller = new AbortController();
  const signal = controller.signal;
  status("正在载入本课程的 Linux 和 Python…");
  const runtime = embedded ? {"python.tar.gz":embedded.python} : await archive(pythonUrl,signal);
  assertActive(id);
  const commands=files["studio_model.py"]?{"aiew-model":ctx=>
    globalThis.WorkbenchModels?.bridge(ctx.args,ctx.signal)??'{"error":"model_unconfigured"}'}:{};
  const vm = await sdk.createKernel({cpus:1,memoryMiB:256,worker:false,signal,commands,...(embedded?{kernel:embedded.kernel}:{})});
  if (id!==session) {vm.stop();assertActive(id);}
  machine=vm;
  vm.exited.then(()=>{if(machine===vm)stop();});
  try {
    status("正在准备 Python、SQLite 和练习文件…");
    const packed=await vm.mount("/mnt/course-runtime",runtime,{readOnly:true});
    // A read-only template is also the source of the independent verifier.
    const entries=Object.keys(files);
    const install=entries.map(name=>{
      if(!/^(?:data\/)?[A-Za-z0-9_.-]+$/.test(name)||name.includes(".."))throw new Error("Invalid course file name");
      return 'cp "/mnt/course-input/'+name.replaceAll("/","--")+'" "$1/'+name+'"';
    });
    const source=Object.fromEntries(entries.map(name=>[name.replaceAll("/","--"),encoder.encode(files[name])]));
    await vm.mount("/mnt/course-input",source,{readOnly:true});
    try {
      const unpack=Object.hasOwn(runtime,"python.tar")?"tar -xf /mnt/course-runtime/python.tar -C /":"tar -xzf /mnt/course-runtime/python.tar.gz -C /";
      const setup=["set -eu",unpack,'mkdir -p "$1/data" "$1/submission"',...install,
        'cd "$1"','python3 -B -c "import sys, sqlite3; print(sys.version.split()[0], sqlite3.sqlite_version)"'].join("\n");
      const result=await vm.exec("sh",["-c",setup,"course","/workbench"],{timeout:180000});
      if(result.exitCode!==0)throw new Error((result.stderr||result.stdout||"Python 初始化失败").slice(-1500));
      assertActive(id);
      return {vm,versions:result.stdout.trim(),install};
    } finally {if(id===session)await packed.unmount();}
  } catch(err) {
    if(id===session)stop();
    throw err;
  }
}
async function workspace(files, status) {
  const id=session;
  if (!starting) starting=boot(files,status,id).catch(error=>{if(id===session)starting=null;throw error;});
  const ready=await starting;
  assertActive(id);
  return ready;
}
function artifactPath(name) {
  if(!/^(?:starter\.py|learner\.py|project_app\.py|project_policy\.json|studio_(?:rag|agent|extract)\.py|data\/studio-catalog\.json|submission\/[a-z0-9-]+\.json)$/.test(name))throw new Error("无法编辑此课程文件。");
  return "/workbench/"+name;
}
function readableArtifactPath(name) {
  if(/^fsdl-results\/(?:early|trained)\/receipt\.json$/.test(name))return "/workbench/"+name;
  return artifactPath(name);
}
export async function writeArtifact(name,text) {
  const target=artifactPath(name),id=session,vm=machine;
  if(!vm)throw new Error("Linux 尚未启动");
  const mount=await vm.mount("/mnt/course-editor",{"draft":encoder.encode(text)},{readOnly:true});
  try{
    assertActive(id);
    const result=await vm.exec("/bin/sh",["-c",'cp /mnt/course-editor/draft "$1.editor" && mv "$1.editor" "$1"',"course",target],{timeout:12000});
    if(result.exitCode!==0)throw new Error(result.stderr||"写入失败");
  }finally{if(id===session)await mount.unmount();}
}
export async function readArtifact(name) {
  const vm=machine;
  if(!vm)throw new Error("Linux 尚未启动");
  const result=await vm.exec("cat",[readableArtifactPath(name)],{timeout:12000,maxBuffer:1100000});
  if(result.exitCode!==0)throw new Error(result.stderr||"找不到提交文件");
  return result.stdout;
}
export async function readArtifacts(names) {
  const vm=machine;
  if(!vm)throw new Error("Linux 尚未启动");
  const program=[
    "import json, sys",
    "from pathlib import Path",
    "root = Path('/workbench')",
    "files = {}",
    "for arg in sys.argv[1:]:",
    "    path = Path(arg)",
    "    limit = 250000 if path.suffix == '.py' else 18000",
    "    try:",
    "        if not path.is_file() or path.stat().st_size > limit * 4:",
    "            continue",
    "        text = path.read_text(encoding='utf-8')",
    "        if len(text) <= limit:",
    "            files[str(path.relative_to(root))] = text",
    "    except (OSError, ValueError):",
    "        pass",
    "print(json.dumps(files, ensure_ascii=False))"
  ].join("\n");
  const result=await vm.exec("python3",["-B","-c",program,...names.map(readableArtifactPath)],{timeout:14000,maxBuffer:3400000});
  if(result.exitCode!==0)throw new Error(result.stderr||"无法保存本次产物");
  return JSON.parse(result.stdout);
}
export async function checkLesson(name,artifact) {
  if(!/^[a-z0-9-]+$/.test(name))throw new Error("未知课名");
  const id=session, ready=await starting;
  assertActive(id);
  const script=[
    "set -eu", 'lab="$(mktemp -d)"', "trap 'rm -rf \"$lab\"' EXIT",
    'set -- "$lab" "$1" "$2"', 'mkdir -p "$1/data" "$1/submission"',
    ...ready.install, 'destination="$1/${3#/workbench/}"',
    'rm -f "$destination"', 'if [ -f "$3" ]; then cp "$3" "$destination"; fi',
    'cd "$1"', 'python3 -B study.py check "$2" --json'
  ].join("\n");
  const result=await ready.vm.exec("/bin/sh",["-c",script,"course",name,artifactPath(artifact)],{timeout:35000,maxBuffer:120000});
  assertActive(id);
  const line=result.stdout.split("\n").filter(row=>row.startsWith("AIEW_RECEIPT ")).at(-1);
  if(!line)throw new Error((result.stderr||result.stdout||"核验未返回结果").slice(-1700));
  return JSON.parse(line.slice("AIEW_RECEIPT ".length));
}
async function runProjectTool(args,timeout=90000) {
  const id=session,vm=machine;
  if(!vm)throw new Error("Linux 尚未启动");
  const result=await vm.exec("/usr/bin/python3",["-B","project_tools.py",...args,"--json"],{
    cwd:"/workbench",env:{PYTHONUTF8:"1"},timeout,maxBuffer:350000
  });
  assertActive(id);
  const line=result.stdout.split("\n").filter(row=>row.startsWith("PROJECT_RESULT ")).at(-1);
  if(!line)throw new Error((result.stderr||result.stdout||"工程命令没有结果").slice(-1500));
  const data=JSON.parse(line.slice("PROJECT_RESULT ".length));
  if(data.error)throw new Error(data.error);
  return data;
}
function collect(stream,record) {
  const decoder=new TextDecoder();
  return stream.pipeTo(new WritableStream({
    write(bytes){record(decoder.decode(bytes,{stream:true}));},
    close(){record(decoder.decode());}
  })).catch(()=>{});
}
async function readHTTP(vm,port,path,options,timeout=9500){
  const time=performance.now();
  const response=await vm.fetch("http://127.0.0.1:"+port+path,{...options,signal:AbortSignal.timeout(timeout)});
  const body=await response.text();
  return {status:response.status,headers:Object.fromEntries(response.headers),body,
    elapsed:Math.round((performance.now()-time)*10)/10};
}
function startService(port) {
  if(projectProcesses.has(port))return projectProcesses.get(port).ready;
  const vm=machine,id=session;
  if(!vm)return Promise.reject(new Error("Linux 尚未启动"));
  const service={log:"",process:null,ready:null};
  projectProcesses.set(port,service);
  service.ready=(async ()=>{
    if(port===STAGE_PORT)await runProjectTool(["prepare-stage"],25000);
    assertActive(id);
    const isStudio=port===STUDIO_DEV||port===STUDIO_STAGE;
    const args=["-B",isStudio?"studio_server.py":"ticketserver.py","--port",String(port),"--mode",
      port===STAGE_PORT||port===STUDIO_STAGE?"stage":"dev"];
    const subprocess=await vm.spawn("/usr/bin/python3",args,{cwd:"/workbench",cols:100,rows:24,term:"dumb",
      env:{LANG:"C.UTF-8",PYTHONUTF8:"1",PYTHONDONTWRITEBYTECODE:"1"}});
    if(id!==session){await subprocess.close();assertActive(id);}
    service.process=subprocess;
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error(service.log.trim().slice(-1600)||"等待 HTTP 服务启动超时")),48000);
      function record(text){
        service.log=(service.log+text).slice(-24000);
        if(service.log.includes("READY 127.0.0.1:"+port)){
          clearTimeout(timer);resolve();
        }
      }
      void collect(subprocess.output,record);
      void subprocess.ended.catch(()=>{}).finally(()=>{
        clearTimeout(timer);
        if(projectProcesses.get(port)===service)projectProcesses.delete(port);
        reject(new Error(service.log.trim().slice(-1600)||"HTTP 服务提前退出"));
      });
    });
    try{await readHTTP(vm,port,"/health",{},2400);service.useGuestClient=false;}
    catch{assertActive(id);service.useGuestClient=true;}
    return service;
  })().catch(async error=>{
    if(id===session&&/address already in use/i.test(error.message)){
      const existing=await readHTTP(vm,port,"/health",{},1800);
      if(existing.headers["x-request-id"]){
        service.log="Loopback service already running on port "+port+"\n";
        projectProcesses.set(port,service);
        return service;
      }
    }
    if(projectProcesses.get(port)===service)projectProcesses.delete(port);
    void service.process?.close().catch(()=>{});
    throw error;
  });
  return service.ready;
}
function portFor(target){return target==="stage"?STAGE_PORT:ACTIVE_PORT;}
export async function projectRequest(target,path,options={}){
  const vm=machine,id=session,port=portFor(target);
  // Only the two private loopback listeners are exposed to the browser client.
  if(!/^\/(?:health|ask|drafts|trace|draft|metrics)(?:\?[^#]*)?$/.test(path))throw new Error("未知工程接口");
  const service=await startService(port);
  assertActive(id);
  if(!service.useGuestClient)return readHTTP(vm,port,path,options);
  const faults={};
  for(const [key, name] of [["fault","X-Lab-Fault"],["delay_ms","X-Lab-Delay-Ms"],["budget_ms","X-Lab-Budget-Ms"]]){
    if(options.headers?.[name]!==undefined)faults[key]=options.headers[name];
  }
  const payload=options.method==="POST"?JSON.parse(options.body):undefined;
  return runProjectTool(["request","--port",String(port),"--request",JSON.stringify({path,payload,faults})],18000);
}
export async function projectAction(action,params=""){
  const normal=["verify","eval","load","deploy","inject","rollback","audit","export"];
  if(!normal.includes(action))throw new Error("未知工程命令");
  if(action==="export")return runProjectTool(["export"],20000);
  await startService(ACTIVE_PORT);
  if(["deploy","inject","rollback","audit"].includes(action)||["release","incident"].includes(params)){
    await startService(STAGE_PORT);
  }
  const args=[action];
  if(action==="verify")args.push(params);
  if(action==="eval")args.push("--split",params==="dev"?"dev":"holdout");
  return runProjectTool(args);
}
export function projectLogs(target){return projectProcesses.get(portFor(target))?.log||"";}

function studioWorker(vm,id){
  if(studioTool)return studioTool.ready;
  const worker={pending:new Map()};
  studioTool=worker;
  worker.ready=(async ()=>{
    const process=await vm.spawn("/usr/bin/python3",["-B","studio_tools.py","--stdio"],{
      cwd:"/workbench",env:{PYTHONUTF8:"1"},cols:120,rows:24,term:"dumb",timeout:30000
    });
    if(id!==session){await process.close();assertActive(id);}
    worker.process=process;
    let buffer="",startup;
    await new Promise((resolve,reject)=>{
      startup=setTimeout(()=>reject(new Error("评测进程未就绪，请重试。")),65000);
      void collect(process.output,text=>{
        buffer=(buffer+text).slice(-500000);
        let end;
        while((end=buffer.indexOf("\n"))!==-1){
          const line=buffer.slice(0,end).trimEnd();
          buffer=buffer.slice(end+1);
          if(line==="STUDIO_READY")resolve();
          if(line.startsWith("STUDIO_RESULT ")){
            try{
              const result=JSON.parse(line.slice("STUDIO_RESULT ".length));
              worker.pending.get(result.id)?.resolve(result.value);
            }catch{/* A partial receipt is handled by the operation timeout. */}
          }
        }
      });
      void process.ended.catch(()=>{}).finally(()=>{
        const error=new Error("项目命令进程已结束，请重试。");
        if(studioTool===worker)studioTool=null;
        reject(error);
        for(const pending of worker.pending.values())pending.reject(error);
      });
    }).finally(()=>clearTimeout(startup));
    return worker;
  })().catch(error=>{
    if(studioTool===worker)studioTool=null;
    void worker.process?.close().catch(()=>{});
    throw error;
  });
  return worker.ready;
}
async function runStudioTool(project,action,options,timeout){
  const id=session,vm=machine;
  if(!vm||!studioProjects.has(project))throw new Error("项目环境尚未启动");
  const worker=await studioWorker(vm,id);
  assertActive(id);
  const job=++studioCommandId;
  let timer;
  const data=await new Promise((resolve,reject)=>{
    worker.pending.set(job,{resolve,reject});
    timer=setTimeout(()=>reject(new Error("项目命令超时。请查看终端并重试。")),timeout);
    const request={id:job,project,action,model:"fixture",split:"public",...options};
    void worker.process.write(JSON.stringify(request)+"\n").catch(reject);
  }).finally(()=>{
    clearTimeout(timer);
    worker.pending.delete(job);
  });
  assertActive(id);
  if(data.error)throw new Error(data.error);
  return data;
}
const studioPort=target=>target==="stage"?STUDIO_STAGE:STUDIO_DEV;
export async function studioRequest(project,target,path,options={}){
  const vm=machine,id=session,port=studioPort(target);
  if(!studioProjects.has(project)||!/^\/(?:run|health|draft|trace|metrics|approve|cancel)(?:\?[^#]*)?$/.test(path))throw new Error("未知项目接口");
  const full="/"+project+path, service=await startService(port);
  assertActive(id);
  if(!service.useGuestClient)return readHTTP(vm,port,full,options,45000);
  return runStudioTool(project,"request",{port,request:{
    path:full,headers:options.headers,payload:options.method==="POST"?JSON.parse(options.body):undefined
  }},70000);
}
export async function studioAction(project,action,{target="dev",split="public",binding="fixture"}={}){
  if(!["eval","deploy","incident","rollback","receipt","export","smoke"].includes(action))throw new Error("未知项目命令");
  const port=studioPort(action==="eval"?"dev":target);
  if(action==="eval"||action==="smoke")await startService(port);
  if(["deploy","incident","rollback"].includes(action))await startService(STUDIO_STAGE);
  return runStudioTool(project,action,{port,split,model:binding},
    action==="eval"?560000:75000);
}
export async function openTerminal(files, drafts, size, status) {
  const id=session, {vm,versions}=await workspace(files,status);
  for(const [name,text] of Object.entries(drafts))await writeArtifact(name,text);
  assertActive(id);
  const env={HOME:"/workbench",PATH:"/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin",LANG:"C.UTF-8",PYTHONUTF8:"1",PYTHONDONTWRITEBYTECODE:"1",PS1:"\x1b]133;A\x07lab:\\w $ "};
  const greeting='printf "%s\\n" "AI Engineering / ARM64 Linux" "Python '+versions.split(" ")[0]+'  |  SQLite '+versions.split(" ")[1]+'" "输入 ls 查看工程文件。" ""; exec /bin/sh -i';
  const shell=await vm.spawn("/bin/sh",["-c",greeting],{cwd:"/workbench",env,cols:size.cols,rows:size.rows,term:"xterm-256color"});
  if(id!==session){await shell.close();assertActive(id);}
  return {shell,versions};
}
