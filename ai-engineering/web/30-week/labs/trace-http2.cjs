// Run with Node.js: node design/learning-workbench/labs/trace-http2.cjs
const assert = require("node:assert/strict");
const {once} = require("node:events");
const {readFile} = require("node:fs/promises");
const http2 = require("node:http2");
const path = require("node:path");

const file = "lectures/w24-theory.md";
const firstTurn = {input: "查第24周的「从你敲的命令」", tools: ["查讲义"]};

async function serve(stream, headers) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of stream) {
    bytes += chunk.length;
    assert.ok(bytes <= 8192, "request larger than this experiment allows");
    chunks.push(chunk);
  }
  assert.equal(headers[":method"], "POST");
  assert.equal(headers[":path"], "/v1/turns");
  const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  let event, data;
  if (Object.hasOwn(body, "input")) {
    assert.deepEqual(body, firstTurn);
    assert.equal(bytes, 72);
    event = "tool.complete";
    data = {id: "c1", tool: "查讲义", week: 24, query: "从你敲的命令"};
  } else {
    assert.equal(body.tool_result.id, "c1");
    const {filename, line} = body.tool_result;
    assert.equal(filename, file);
    assert.ok(Number.isInteger(line) && line >= 1);
    event = "answer.complete";
    data = {citation: filename + ":" + line};
  }
  console.log("服务端收到流 %d · POST /v1/turns · 正文 %d 字节", stream.id, bytes);
  stream.respond({":status": 200, "content-type": "text/event-stream; charset=utf-8"});
  stream.end("event: " + event + "\ndata: " + JSON.stringify(data) + "\n\n");
}

async function post(session, body, expectedStream, event) {
  const req = session.request({":method": "POST", ":path": "/v1/turns", "content-type": "application/json"});
  const response = once(req, "response");
  req.end(JSON.stringify(body));
  const [headers] = await response;
  assert.equal(req.id, expectedStream);
  assert.equal(headers[":status"], 200);
  assert.match(headers["content-type"], /^text\/event-stream/);

  // This teaching protocol returns one complete SSE event with one data line.
  const decoder = new TextDecoder("utf-8", {fatal: true});
  let text = "";
  for await (const chunk of req) text += decoder.decode(chunk, {stream: true});
  text += decoder.decode();
  const lines = text.split("\n");
  assert.equal(lines.length, 4);
  assert.equal(lines[0], "event: " + event);
  assert.ok(lines[1].startsWith("data: "));
  assert.deepEqual(lines.slice(2), ["", ""]);
  console.log("客户端收到流 %d · HTTP %d · %s", req.id, headers[":status"], event);
  return JSON.parse(lines[1].slice(6));
}

async function main() {
  const server = http2.createServer();
  const peers = new Set();
  let client;
  let fail;
  const failure = new Promise((_, reject) => { fail = reject; });
  const deadline = setTimeout(() => fail(new Error("HTTP/2 experiment timed out")), 8000);
  server.on("error", fail);
  server.on("session", peer => {
    peers.add(peer);
    peer.on("error", fail);
    peer.once("close", () => peers.delete(peer));
  });
  server.on("stream", (stream, headers) => {
    stream.on("error", fail);
    serve(stream, headers).catch(fail);
  });

  async function exchange() {
    const listening = once(server, "listening");
    server.listen(0, "127.0.0.1");
    await listening;
    const endpoint = "http://127.0.0.1:" + server.address().port;
    console.log("本机 h2c · %s · 明文 HTTP/2", endpoint);
    client = http2.connect(endpoint);
    client.on("error", fail);
    await once(client, "connect");

    const call = await post(client, firstTurn, 1, "tool.complete");
    assert.deepEqual(call, {id: "c1", tool: "查讲义", week: 24, query: "从你敲的命令"});
    const contents = await readFile(path.resolve(__dirname, "../../..", file), "utf8");
    const lines = contents.split(/\r?\n/);
    const line = lines.findIndex(text => text.startsWith("## ") && text.includes(call.query)) + 1;
    assert.ok(line, "requested heading missing from " + file);
    console.log("本地执行 %s · %s:%d\n%s", call.id, file, line, lines[line - 1]);
    const result = {id: call.id, filename: file, line, text: lines[line - 1]};
    const answer = await post(client, {tool_result: result}, 3, "answer.complete");
    assert.equal(answer.citation, file + ":" + line);
    assert.equal(peers.size, 1);
    console.log("同一会话核对通过 · 最终引用 %s", answer.citation);
  }

  try {
    await Promise.race([exchange(), failure]);
  } finally {
    clearTimeout(deadline);
    client?.destroy();
    for (const peer of peers) peer.destroy();
    if (server.listening) await new Promise(resolve => server.close(resolve));
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
