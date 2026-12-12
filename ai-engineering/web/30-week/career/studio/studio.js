"use strict";

const $ = id => document.getElementById(id);
const titles = {search:"检索",read:"读取原文",draft:"待审核",abstain:"需补证",blocked:"已拦截",
  rejected:"已退回",approved:"已通过",pending:"处理中"};
let task, controller, ready=false, live=false;

async function request(url, method="GET", data, token) {
  const headers = {"Content-Type":"application/json"};
  if (token) headers.Authorization = "Bearer " + token;
  const response = await fetch(url, {method, headers, signal:controller?.signal, body:JSON.stringify(data)});
  if (!response.ok) {
    const info = await response.json();
    throw new Error(typeof info.detail === "string" ? info.detail : "请检查问题、材料结构和任务编号");
  }
  return response;
}

function append(event) {
  const li = document.createElement("li"), small = document.createElement("small");
  li.textContent = event.seq + "　" + titles[event.tool];
  if (event.ms != null) small.textContent = event.ms + " ms";
  if ("tokens" in event) small.textContent += " · " + (event.tokens ?? "未知") + " tokens";
  const text = document.createElement("p");
  text.textContent = event.tool === "search" ? [event.query, ...event.hits.map(h=>h.ref+"  "+h.title+"  "+h.score)].join("\n")
    : event.tool === "read" ? event.text + "\n" + event.source + " · " + event.ref
    : event.tool === "draft" ? event.angle + "\n「" + event.quote + "」\n" + event.source + " · " + event.ref
    : event.reason || "审核决定已保存在本机。";
  li.append(small, text);
  $("trace").append(li);
}

function render(value) {
  task = value;
  $("current").textContent = task ? task.id+" · "+task.topic : "每次工具调用保留序号、耗时与结果。";
  $("state").textContent = task ? titles[task.state] : "等待任务";
  $("trace").replaceChildren();
  task?.events.forEach(append);
  $("verdict").hidden = task?.state !== "draft";
  $("export").hidden = !task || task.state === "pending";
}

async function busy(action) {
  if (controller) return;
  controller = new AbortController();
  $("status").textContent = "正在处理…";
  const controls = document.querySelectorAll("button:not(#stop), textarea, input");
  controls.forEach(b=>b.disabled=true);
  try {
    await action();
    $("status").textContent = "已保存到本地数据库。";
  } catch (e) {
    $("status").textContent = e.name === "AbortError" ? "已停止接收，可按编号恢复。" : e.message;
  } finally {
    controller=null;
    $("stop").hidden=true;
    controls.forEach(b=>b.disabled=false);
    $("start").disabled = !ready;
  }
}

async function run(resume) {
  const key = $("key").value;
  if (!$("key").reportValidity()) return;
  if (live && !confirm("模型模式会将问题和检索到的材料传给所配置的模型，可能产生费用。确认继续？")) return;
  render(null);
  const url = "/research/" + encodeURIComponent(key);
  const response = resume ? await request(url)
    : await request("/research","POST",{request_id:key,topic:$("topic").value,sources:JSON.parse($("docs").value)});
  render(await response.json());
  if (task.state !== "pending") return;
  $("stop").hidden=false;
  const stream = await request(url+"/run?after="+task.events.length,"POST");
  await receiveEvents(stream.body, task.events.length, event=>{task.events.push(event);append(event)});
  render(await (await request(url)).json());
  if (task.state === "pending") throw new Error("任务尚未完成，按编号恢复。");
}

$("brief").onsubmit=e=>{e.preventDefault();busy(()=>run(false))};
$("resume").onclick=()=>busy(()=>run(true));
$("stop").onclick=()=>controller?.abort();
$("fresh").onclick=()=>{
  $("key").value="topic-"+crypto.randomUUID().slice(0,12);
  render(null);
  $("status").textContent="";
};
$("examples").onclick=e=>{
  if (e.target.tagName==="BUTTON") {
    $("topic").value=e.target.textContent;
    $("fresh").click();
  }
};
for (const id of ["accept","reject"]) {
  $(id).onclick=()=>busy(async()=>{
    const key=$("staff").value;
    $("staff").value="";
    const response=await request("/research/"+task.id+"/review","POST",{approve:id==="accept"},key);
    render(await response.json());
  });
}
$("export").onclick=()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(task,null,2)],{type:"application/json"}));
  const a=document.createElement("a");
  a.href=url;a.download=task.id+".json";a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$("fresh").click();
request("/samples").then(r=>r.json()).then(data=>{
  live=data.mode==="live";
  $("mode").textContent=live?"模型模式 · 仅使用允许外发的资料":"离线规则 · 不调用模型";
  $("docs").value=JSON.stringify(data.sources,null,2);
  $("source-title").textContent="查看或替换材料 · 默认 "+data.sources.length+" 段";
  ready=true;$("start").disabled=false;
}).catch(()=>{$("status").textContent="载入材料失败，请检查本地服务并刷新。"});
