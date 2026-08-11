export const EMBED_JS = `(function () {
  'use strict';

  var script = document.currentScript;
  if (!script || !script.src) return;

  var scriptUrl = new URL(script.src);
  var API_BASE = scriptUrl.origin;
  var apiKey = script.dataset.key;

  if (!apiKey) {
    console.error('[widget] embed.js requires a data-key attribute with a project API key.');
    return;
  }

  fetch(API_BASE + '/widget/config', {
    headers: { 'X-API-Key': apiKey },
  })
    .then(function (res) {
      if (!res.ok) throw new Error('config request failed');
      return res.json();
    })
    .then(init)
    .catch(function (err) {
      console.error('[widget] failed to load config:', err);
    });

  function init(data) {
    var widget = data.widget || {};

    var launcher = document.createElement('button');
    launcher.type = 'button';
    launcher.textContent = widget.launcherText || 'Chat with us';
    launcher.id = 'ai-widget-launcher';

    var frame = document.createElement('iframe');
    frame.id = 'ai-widget-frame';
    frame.title = widget.title || 'Chat widget';
    frame.src = API_BASE + '/widget';
    frame.setAttribute('allow', 'clipboard-write');
    frame.style.display = 'none';

    var styles = document.createElement('style');
    styles.textContent =
      '#ai-widget-launcher{' +
      'position:fixed;z-index:2147483000;bottom:20px;right:20px;' +
      'background:' + (widget.primaryColor || '#4f46e5') + ';color:#fff;' +
      'border:0;border-radius:9999px;padding:14px 22px;font:500 15px/1.2 system-ui,sans-serif;' +
      'cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.25);' +
      '}#ai-widget-frame{' +
      'position:fixed;z-index:2147483001;bottom:20px;right:20px;width:400px;height:600px;' +
      'max-width:calc(100vw - 32px);max-height:calc(100vh - 32px);' +
      'border:0;border-radius:16px;box-shadow:0 12px 40px rgba(0,0,0,.3);' +
      '}';
    if (widget.position === 'bottom-left' || widget.position === 'top-left') {
      styles.textContent += '#ai-widget-launcher{left:20px;right:auto;}#ai-widget-frame{left:20px;right:auto;}';
    }
    if (widget.position === 'top-right' || widget.position === 'top-left') {
      styles.textContent += '#ai-widget-launcher{bottom:auto;top:20px;}#ai-widget-frame{bottom:auto;top:20px;}';
    }

    (document.head || document.documentElement).appendChild(styles);
    document.body.appendChild(launcher);
    document.body.appendChild(frame);

    launcher.addEventListener('click', function () {
      if (frame.style.display === 'none') {
        frame.style.display = 'block';
        launcher.style.display = 'none';
      }
    });

    window.addEventListener('message', function (event) {
      if (event.source !== frame.contentWindow) return;
      if (event.data && event.data.type === 'WIDGET_READY') {
        frame.contentWindow.postMessage({ type: 'WIDGET_INIT', config: widget, apiKey: apiKey }, '*');
      }
      if (event.data && event.data.type === 'WIDGET_CLOSE') {
        frame.style.display = 'none';
        launcher.style.display = 'block';
      }
    });
  }
})();
`;

export const WIDGET_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Chat</title>
    <style>
      * { box-sizing: border-box; }
      html, body { margin: 0; padding: 0; height: 100%; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: #fff; color: #1f2937; }
      #root { display: flex; flex-direction: column; height: 100%; overflow: hidden; }
      header { padding: 14px 16px; color: #fff; background: var(--primary); flex: 0 0 auto; }
      header h1 { margin: 0; font-size: 16px; font-weight: 600; }
      header p { margin: 4px 0 0; font-size: 12px; opacity: 0.9; }
      #close { position: absolute; top: 10px; right: 12px; background: none; border: 0; color: #fff; font-size: 18px; cursor: pointer; }
      #messages { flex: 1 1 auto; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 10px; }
      .msg { max-width: 82%; padding: 10px 12px; border-radius: 14px; font-size: 14px; line-height: 1.45; white-space: pre-wrap; word-wrap: break-word; }
      .msg.user { align-self: flex-end; color: #fff; background: var(--primary); border-bottom-right-radius: 4px; }
      .msg.assistant { align-self: flex-start; background: #f3f4f6; border-bottom-left-radius: 4px; }
      .msg.error { align-self: flex-start; background: #fee2e2; color: #991b1b; }
      .msg.typing { display: inline-flex; align-items: center; gap: 4px; padding: 12px 14px; }
      .msg.typing .dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; opacity: 0.25; animation: dotBounce 1.2s infinite ease-in-out; }
      .msg.typing .dot:nth-child(2) { animation-delay: 0.15s; }
      .msg.typing .dot:nth-child(3) { animation-delay: 0.3s; }
      @keyframes dotBounce { 0%, 80%, 100% { opacity: 0.25; transform: translateY(0); } 40% { opacity: 1; transform: translateY(-3px); } }
      #composer { flex: 0 0 auto; display: flex; gap: 8px; padding: 12px; border-top: 1px solid #e5e7eb; }
      #input { flex: 1; border: 1px solid #d1d5db; border-radius: 10px; padding: 10px 12px; font-size: 14px; font-family: inherit; outline: none; resize: none; max-height: 120px; }
      #input:focus { border-color: var(--primary); }
      #send { border: 0; border-radius: 10px; padding: 0 18px; background: var(--primary); color: #fff; font-size: 14px; cursor: pointer; }
      #send:disabled { opacity: 0.6; cursor: default; }
    </style>
  </head>
  <body>
    <div id="root">
      <header>
        <h1 id="title">Chat with us</h1>
        <p id="subtitle"></p>
        <button id="close" aria-label="Close" title="Close">&times;</button>
      </header>
      <div id="messages"></div>
      <form id="composer">
        <textarea id="input" rows="1" placeholder="Type your message..."></textarea>
        <button id="send" type="submit">Send</button>
      </form>
    </div>

    <script>
      (function () {
        'use strict';

        var API_BASE = window.location.origin;
        var apiKey = null;

        var root = document.getElementById('root');
        var messagesEl = document.getElementById('messages');
        var composer = document.getElementById('composer');
        var input = document.getElementById('input');
        var send = document.getElementById('send');
        var closeBtn = document.getElementById('close');
        var titleEl = document.getElementById('title');
        var subtitleEl = document.getElementById('subtitle');

        var config = {};
        var conversationId = null;
        var streaming = false;
        var sessionKey = null;
        var sessionId = null;

        function hashKey(str) {
          var hash = 0;
          for (var i = 0; i < str.length; i++) {
            hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0;
          }
          return Math.abs(hash).toString(36);
        }

        function newSession() {
          var s = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
            var r = (Math.random() * 16) | 0;
            var v = c === 'x' ? r : (r & 0x3) | 0x8;
            return v.toString(16);
          });
          localStorage.setItem(sessionKey, s);
          return s;
        }

        function setTheme(widget) {
          var color = widget.primaryColor || '#4f46e5';
          root.style.setProperty('--primary', color);
          titleEl.textContent = widget.title || 'Chat with us';
          subtitleEl.textContent = widget.subtitle || '';
          input.placeholder = widget.placeholder || 'Type your message...';
        }

        function addMessage(role, text) {
          var el = document.createElement('div');
          el.className = 'msg ' + role;
          el.textContent = text;
          messagesEl.appendChild(el);
          messagesEl.scrollTop = messagesEl.scrollHeight;
          return el;
        }

        function showTyping() {
          var el = document.createElement('div');
          el.className = 'msg assistant typing';
          for (var i = 0; i < 3; i++) {
            var dot = document.createElement('span');
            dot.className = 'dot';
            el.appendChild(dot);
          }
          messagesEl.appendChild(el);
          messagesEl.scrollTop = messagesEl.scrollHeight;
          return el;
        }

        function headers() {
          return { 'Content-Type': 'application/json', 'X-API-Key': apiKey };
        }

        async function ensureConversation() {
          var res = await fetch(API_BASE + '/chat/conversations', {
            method: 'POST',
            headers: headers(),
            body: JSON.stringify({ sessionId: sessionId }),
          });
          if (!res.ok) throw new Error('Failed to create conversation');
          var data = await res.json();
          conversationId = data.id;
        }

        async function loadHistory() {
          var res = await fetch(API_BASE + '/chat/conversations/' + conversationId + '/messages', { headers: headers() });
          if (!res.ok) return;
          var msgs = await res.json();
          msgs.forEach(function (m) {
            if (m.role === 'user' || m.role === 'assistant') {
              addMessage(m.role, m.content);
            }
          });
        }

        function parseSse(buffer) {
          var events = [];
          var blocks = buffer.split('\\n\\n');
          for (var i = 0; i < blocks.length - 1; i++) {
            var block = blocks[i];
            var event = 'message';
            var data = '';
            block.split('\\n').forEach(function (line) {
              if (line.startsWith('event:')) event = line.slice(6).trim();
              else if (line.startsWith('data:')) data += line.slice(5).trim();
            });
            if (data) {
              try { events.push({ event: event, data: JSON.parse(data) }); } catch (e) { /* skip */ }
            }
          }
          return { events: events, rest: blocks[blocks.length - 1] };
        }

        async function streamMessage(content) {
          var res = await fetch(API_BASE + '/chat/conversations/' + conversationId + '/messages', {
            method: 'POST',
            headers: headers(),
            body: JSON.stringify({ content: content }),
          });
          if (!res.ok || !res.body) throw new Error('Failed to send message');

          var reader = res.body.getReader();
          var decoder = new TextDecoder();
          var buffer = '';
          var typingEl = showTyping();
          var assistantEl = null;
          var done = false;

          try {
            while (!done) {
              var result = await reader.read();
              if (result.done) break;
              buffer += decoder.decode(result.value, { stream: true });
              var parsed = parseSse(buffer);
              buffer = parsed.rest;
              parsed.events.forEach(function (ev) {
                if (ev.event === 'token') {
                  if (typingEl) {
                    typingEl.parentNode.removeChild(typingEl);
                    typingEl = null;
                  }
                  if (!assistantEl) assistantEl = addMessage('assistant', '');
                  assistantEl.textContent += ev.data.content;
                  messagesEl.scrollTop = messagesEl.scrollHeight;
                } else if (ev.event === 'done') {
                  done = true;
                } else if (ev.event === 'error') {
                  if (typingEl) {
                    typingEl.parentNode.removeChild(typingEl);
                    typingEl = null;
                  }
                  if (!assistantEl) addMessage('error', ev.data.message || 'Error');
                  else assistantEl.className = 'msg error';
                }
              });
            }
            if (typingEl) {
              typingEl.parentNode.removeChild(typingEl);
              typingEl = null;
            }
          } finally {
            if (typingEl && typingEl.parentNode) typingEl.parentNode.removeChild(typingEl);
          }
        }

        composer.addEventListener('submit', async function (e) {
          e.preventDefault();
          var content = input.value.trim();
          if (!content || streaming) return;
          input.value = '';
          addMessage('user', content);
          streaming = true;
          send.disabled = true;
          try {
            await streamMessage(content);
          } catch (err) {
            addMessage('error', err.message || 'Something went wrong');
          } finally {
            streaming = false;
            send.disabled = false;
            input.focus();
          }
        });

        input.addEventListener('input', function () {
          input.style.height = 'auto';
          input.style.height = Math.min(input.scrollHeight, 120) + 'px';
        });

        input.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            composer.dispatchEvent(new Event('submit', { cancelable: true }));
          }
        });

        closeBtn.addEventListener('click', function () {
          window.parent.postMessage({ type: 'WIDGET_CLOSE' }, '*');
        });

        window.addEventListener('message', function (event) {
          if (event.data && event.data.type === 'WIDGET_INIT') {
            apiKey = event.data.apiKey;
            config = event.data.config || {};
            sessionKey = 'ai-widget-session-' + hashKey(apiKey);
            sessionId = localStorage.getItem(sessionKey) || newSession();
            setTheme(config);
            ensureConversation()
              .then(loadHistory)
              .catch(function (err) {
                console.error('[widget] init failed:', err);
                addMessage('error', 'Failed to load widget');
              });
          }
        });

        window.parent.postMessage({ type: 'WIDGET_READY' }, '*');
      })();
    </script>
  </body>
</html>
`;
