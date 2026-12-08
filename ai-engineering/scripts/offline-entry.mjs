import { checkSupport, createKernel } from "../web/runtime/unkernel-0.3.0-261207-8a09fc1/web.mjs";
import { configureEmbedded, openTerminal as openGuest, stop as stopGuest } from "../web/workspace-runner.mjs";

async function unpack(text, compressed) {
  const bytes = Uint8Array.from(atob(text), c => c.charCodeAt(0));
  if (!compressed) return bytes;
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
let ready;
let generation = 0;
export async function openTerminal(files, drafts, size, status) {
  const id = generation;
  if (!ready) {
    status("正在打开便携包中的离线运行时…");
    const {kernel, python} = window.AIEW_BUNDLED_FILES;
    ready = Promise.all([unpack(kernel,true),unpack(python,false)]).then(([kernel,python])=>{
      configureEmbedded({sdk:{checkSupport,createKernel},kernel,python});
      delete window.AIEW_BUNDLED_FILES;
    }).catch(error=>{ready=null;throw error;});
  }
  await ready;
  if (id !== generation) throw new DOMException("环境已停止", "AbortError");
  return openGuest(files,drafts,size,status);
}
export function stop() {
  generation++;
  stopGuest();
}

export {writeArtifact,readArtifact,readArtifacts,checkLesson,projectRequest,projectAction,projectLogs,studioRequest,studioAction} from "../web/workspace-runner.mjs";
export {Terminal} from "../web/runtime/xterm-6.0.0/xterm.mjs";
export {FitAddon} from "../web/runtime/addon-fit-0.11.0/addon-fit.mjs";
