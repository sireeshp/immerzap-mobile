/**
 * The page that holds a spoken conversation, run in a web view: the browser's own microphone, echo cancellation and
 * audio scheduling, speaking the server's realtime voice protocol. It never sees the person's login, only the
 * one-use socket address it is handed.
 *
 * Page → app: `ready` (the microphone is open), `mic_denied`, `tool_call`, `ended`.
 * App → page: `window.connect(session)` and `window.toolResult(callId, output)`.
 */

const SCRIPT = `
(function () {
  var RATE = 24000;
  var $ = function (id) { return document.getElementById(id); };
  var post = function (m) { window.ReactNativeWebView.postMessage(JSON.stringify(m)); };
  var ctx, mic, source, processor, ws, timer;
  var closed = false, bargeIn = true, speaking = false;
  var playing = [], head = 0, playedMs = 0, said = null;

  var ERRORS = {
    tier_not_allowed: 'Talking with the AI is not part of your plan.',
    insufficient_credits: 'You have no credits left for voice.',
    session_time_limit: 'This conversation reached its time limit.'
  };
  var status = function (text) { $('status').textContent = text; };
  var send = function (m) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
  var line = function (who, text) {
    var el = document.createElement('p');
    el.className = who;
    el.textContent = text;
    $('log').appendChild(el);
    $('log').scrollTop = $('log').scrollHeight;
    return el;
  };

  function toBase64(input, rate) {
    var n = Math.floor(input.length * RATE / rate);
    var bytes = new Uint8Array(n * 2), view = new DataView(bytes.buffer);
    for (var i = 0; i < n; i++) {
      var at = i * rate / RATE, low = Math.floor(at), high = Math.min(low + 1, input.length - 1);
      var s = input[low] + (input[high] - input[low]) * (at - low);
      s = Math.max(-1, Math.min(1, s));
      view.setInt16(i * 2, s < 0 ? s * 32768 : s * 32767, true);
    }
    var text = '';
    for (var j = 0; j < bytes.length; j += 8192) text += String.fromCharCode.apply(null, bytes.subarray(j, j + 8192));
    return btoa(text);
  }

  function enqueue(b64) {
    var raw = atob(b64), n = raw.length >> 1;
    if (!n) return;
    // Nothing queued: a new reply begins, and "played" is counted per reply.
    if (!playing.length) playedMs = 0;
    var buffer = ctx.createBuffer(1, n, RATE), out = buffer.getChannelData(0);
    for (var i = 0; i < n; i++) {
      var v = raw.charCodeAt(i * 2) | (raw.charCodeAt(i * 2 + 1) << 8);
      out[i] = (v >= 32768 ? v - 65536 : v) / 32768;
    }
    var node = ctx.createBufferSource();
    node.buffer = buffer;
    node.connect(ctx.destination);
    var startAt = Math.max(ctx.currentTime, head);
    node.start(startAt);
    head = startAt + buffer.duration;
    var entry = { node: node, startAt: startAt, duration: buffer.duration };
    playing.push(entry);
    node.onended = function () {
      playing = playing.filter(function (e) { return e !== entry; });
      playedMs += entry.duration * 1000;
      send({ type: 'played', ms: Math.round(playedMs) });
    };
  }

  /** Stop what is queued and say how much of it was heard. */
  function flush() {
    if (!playing.length) return;
    var now = ctx.currentTime;
    playing.forEach(function (e) {
      playedMs += Math.min(Math.max(now - e.startAt, 0), e.duration) * 1000;
      e.node.onended = null;
      try { e.node.stop(); } catch (x) {}
    });
    playing = [];
    head = now;
    send({ type: 'played', ms: Math.round(playedMs) });
    playedMs = 0;
  }

  function release() {
    clearTimeout(timer);
    if (processor) processor.disconnect();
    if (source) source.disconnect();
    if (mic) mic.getTracks().forEach(function (t) { t.stop(); });
    playing.forEach(function (e) { e.node.onended = null; try { e.node.stop(); } catch (x) {} });
    playing = [];
    if (ctx && ctx.close) ctx.close();
  }

  function end(text) {
    if (closed) return;
    closed = true;
    send({ type: 'stop' });
    if (ws) ws.close();
    release();
    status(text || 'Conversation ended');
    $('stop').hidden = true;
    post({ type: 'ended' });
  }

  function receive(event) {
    var m;
    try { m = JSON.parse(event.data); } catch (e) { return; }
    if (m.type === 'state') {
      speaking = m.state === 'speaking';
      status({ idle: 'Say something', listening: 'Listening…', thinking: 'Thinking…', speaking: 'Speaking…' }[m.state] || m.state);
    } else if (m.type === 'assistant_audio') enqueue(m.audio);
    else if (m.type === 'clear_audio') { flush(); said = null; }
    else if (m.type === 'user_transcript') { if (m.final && m.text) line('you', m.text); }
    else if (m.type === 'assistant_delta') {
      if (!said) said = line('ai', '');
      said.textContent += m.text || '';
      $('log').scrollTop = $('log').scrollHeight;
    } else if (m.type === 'assistant_message') {
      if (m.text) { if (said) said.textContent = m.text; else line('ai', m.text); }
      said = null;
    } else if (m.type === 'tool_call') post({ type: 'tool_call', call_id: m.call_id, name: m.name, arguments: m.arguments });
    else if (m.type === 'error') end(ERRORS[m.code] || m.message || 'Voice stopped.');
  }

  window.connect = function (session) {
    if (closed) return;
    bargeIn = session.bargeIn !== false;
    status('Connecting…');
    ws = new WebSocket(session.url);
    ws.onopen = function () {
      send({ type: 'start' });
      status('Say something');
      $('stop').hidden = false;
      if (session.maxSeconds > 0) timer = setTimeout(function () { end(ERRORS.session_time_limit); }, session.maxSeconds * 1000);
      source = ctx.createMediaStreamSource(mic);
      processor = ctx.createScriptProcessor(2048, 1, 1);
      processor.onaudioprocess = function (e) {
        // Without barge-in the microphone waits while the assistant talks.
        if (closed || (!bargeIn && (speaking || playing.length))) return;
        send({ type: 'audio', audio: toBase64(e.inputBuffer.getChannelData(0), ctx.sampleRate) });
      };
      source.connect(processor);
      processor.connect(ctx.destination);
    };
    ws.onmessage = receive;
    ws.onclose = function (e) {
      end(e.code === 4402 ? ERRORS.insufficient_credits : e.code === 4403 ? ERRORS.tier_not_allowed
        : e.code === 1000 ? '' : 'The connection to voice was lost.');
    };
  };

  window.toolResult = function (callId, output) { send({ type: 'tool_result', call_id: callId, output: output }); };

  $('start').onclick = function () {
    if (!navigator.mediaDevices) { status('Voice needs a secure (https) connection.'); return; }
    $('start').hidden = true;
    status('Opening the microphone…');
    // Made inside the tap, so the phone lets it play.
    var Context = window.AudioContext || window.webkitAudioContext;
    ctx = new Context();
    if (ctx.resume) ctx.resume();
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      .then(function (stream) { mic = stream; post({ type: 'ready' }); })
      .catch(function () { status('The microphone is not allowed.'); post({ type: 'mic_denied' }); });
  };
  $('stop').onclick = function () { flush(); send({ type: 'interrupt' }); };
})();
`;

const HTML = `<!doctype html>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  html,body{margin:0;height:100%;background:#06070c;color:#f1f3f8;font:16px system-ui}
  body{display:flex;flex-direction:column}
  #status{padding:8px 16px;color:#9aa3b8;text-align:center}
  #log{flex:1;overflow:auto;padding:0 16px}
  p{border-radius:12px;padding:8px 12px;margin:8px 0;width:fit-content;max-width:85%}
  .you{background:#5b8bff;margin-left:auto}
  .ai{background:#1c2033}
  nav{display:flex;justify-content:center;padding:16px}
  button{background:#5b8bff;color:#fff;border:0;border-radius:999px;padding:16px 28px;font:inherit}
  #stop{background:#1c2033;border:1px solid #333a55}
  [hidden]{display:none}
</style>
<div id="status">Tap to start talking</div>
<div id="log"></div>
<nav><button id="start">Start talking</button><button id="stop" hidden>Interrupt</button></nav>
`;

export const voicePage = () => `${HTML}<script>${SCRIPT}</script>`;
export const voiceScript = SCRIPT;
