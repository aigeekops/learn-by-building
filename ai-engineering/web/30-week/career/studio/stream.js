"use strict";

// The API emits UTF-8 records, terminated by a blank line. Byte chunks can split a character.
async function receiveEvents(stream, cursor, onEvent) {
  const reader = stream.getReader(), decoder = new TextDecoder();
  let pending = "";
  try {
    for (;;) {
      const {done, value} = await reader.read();
      pending += decoder.decode(value, {stream: !done});
      const frames = pending.split(/\r?\n\r?\n/);
      pending = frames.pop();
      for (const frame of frames) {
        const lines = frame.split(/\r?\n/);
        const data = lines.filter(s => s.startsWith("data:")).map(s => s.slice(5)).join("\n");
        if (!data) continue;
        const event = JSON.parse(data);
        if (event.error) throw new Error(event.error);
        if (!Number.isSafeInteger(event.seq) || event.seq < 1) throw new Error("无效事件编号");
        if (event.seq <= cursor) continue;
        if (event.seq !== cursor + 1) throw new Error("事件缺失，请按编号恢复");
        onEvent(event);
        cursor = event.seq;
      }
      if (done) break;
    }
    if (pending.trim()) throw new Error("事件不完整，请按编号恢复");
    return cursor;
  } finally {
    reader.releaseLock();
  }
}

if (typeof module === "object") module.exports = {receiveEvents};
