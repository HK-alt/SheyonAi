const MIND_ELIXIR_VERSION = '5.12.2';
const CDN = `https://cdn.jsdelivr.net/npm/mind-elixir@${MIND_ELIXIR_VERSION}`;

/** Professional light canvas — cool slate ink, teal/blue branch accents (no purple glow). */
const THEME_LATTE = JSON.stringify({
  name: 'SheyonLight',
  palette: [
    '#0F766E',
    '#1D4ED8',
    '#0369A1',
    '#15803D',
    '#B45309',
    '#0E7490',
    '#1E40AF',
    '#334155',
    '#047857',
    '#075985',
  ],
  cssVar: {
    '--main-color': '#0F172A',
    '--main-bgcolor': '#FFFFFF',
    '--color': '#475569',
    '--bgcolor': '#F1F5F9',
    '--panel-color': '#0F172A',
    '--panel-bgcolor': '#FFFFFF',
    '--panel-border-color': '#E2E8F0',
    '--root-radius': '12px',
    '--main-radius': '10px',
    '--topic-padding': '8px 14px',
  },
});

const THEME_DARK = JSON.stringify({
  name: 'SheyonDark',
  palette: [
    '#2DD4BF',
    '#60A5FA',
    '#38BDF8',
    '#4ADE80',
    '#FBBF24',
    '#22D3EE',
    '#93C5FD',
    '#CBD5E1',
    '#34D399',
    '#7DD3FC',
  ],
  cssVar: {
    '--main-color': '#F8FAFC',
    '--main-bgcolor': '#1E293B',
    '--color': '#CBD5E1',
    '--bgcolor': '#0F172A',
    '--panel-color': '#F8FAFC',
    '--panel-bgcolor': '#1E293B',
    '--panel-border-color': '#334155',
    '--root-radius': '12px',
    '--main-radius': '10px',
    '--topic-padding': '8px 14px',
  },
});

/** Self-contained HTML shell for Mind Elixir v5 inside a React Native WebView. */
export const MIND_MAP_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
  <link rel="stylesheet" href="${CDN}/dist/MindElixir.css" />
  <style>
    html, body {
      margin: 0; padding: 0; height: 100%; width: 100%; overflow: hidden;
      background: transparent;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
    }
    #map { height: 100%; width: 100%; }
    /* Soft canvas + refined node chrome on top of Mind Elixir defaults */
    .mind-elixir-container,
    .map-container,
    #map > div {
      background:
        radial-gradient(ellipse 80% 55% at 50% 42%, rgba(15, 118, 110, 0.06), transparent 70%),
        radial-gradient(ellipse 60% 40% at 80% 10%, rgba(29, 78, 216, 0.04), transparent 55%) !important;
    }
    .mind-elixir .root,
    me-root,
    .root {
      font-weight: 700 !important;
      letter-spacing: -0.02em !important;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08), 0 4px 12px rgba(15, 23, 42, 0.06) !important;
    }
    .mind-elixir .main,
    me-main,
    .main {
      font-weight: 600 !important;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06) !important;
    }
    .lines,
    .lt,
    .lb,
    .rt,
    .rb {
      stroke-opacity: 0.75 !important;
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script type="module">
    import MindElixir from '${CDN}/dist/MindElixir.js';

    var mind = null;
    var currentTheme = 'light';

    var THEMES = {
      light: ${THEME_LATTE},
      dark: ${THEME_DARK},
    };

    function post(type, extra) {
      var payload = JSON.stringify(Object.assign({ type: type }, extra || {}));
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(payload);
      } else if (window.parent && window.parent !== window) {
        window.parent.postMessage(payload, '*');
      }
    }

    function applyTheme(scheme) {
      currentTheme = scheme;
      if (mind) {
        try { mind.changeTheme(THEMES[scheme] || THEMES.light); } catch(e) {}
      }
      document.documentElement.setAttribute('data-theme', scheme === 'dark' ? 'dark' : 'light');
    }

    function initMap(raw, scheme) {
      try {
        var data = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (!data || !data.nodeData) return;

        if (scheme) currentTheme = scheme;

        if (mind) {
          mind.refresh(data);
          applyTheme(currentTheme);
          return;
        }

        var direction = typeof MindElixir.SIDE !== 'undefined' ? MindElixir.SIDE : 2;
        mind = new MindElixir({
          el: '#map',
          direction: direction,
          draggable: true,
          editable: false,
          toolBar: false,
          keypress: false,
          contextMenu: false,
          overflowHidden: false,
          theme: THEMES[currentTheme] || THEMES.light,
        });
        mind.init(data);
        applyTheme(currentTheme);

        mind.bus.addListener('selectNodes', function(nodes) {
          var node = nodes && nodes[0];
          if (node && node.nodeObj && node.nodeObj.topic) {
            post('nodeSelected', { topic: node.nodeObj.topic });
          }
        });

      } catch (e) {
        post('error', { message: String(e) });
      }
    }

    function handleCommand(cmd) {
      if (!mind) return;
      try {
        if (cmd === 'zoomIn') {
          mind.scaleVal = Math.min((mind.scaleVal || 1) + 0.2, 3);
          mind.scaleWithCenter(mind.scaleVal);
        } else if (cmd === 'zoomOut') {
          mind.scaleVal = Math.max((mind.scaleVal || 1) - 0.2, 0.3);
          mind.scaleWithCenter(mind.scaleVal);
        } else if (cmd === 'reset') {
          mind.toCenter();
        }
      } catch(e) {}
    }

    window.__initMindMap = function(raw, scheme) { initMap(raw, scheme); };
    window.__mindMapCommand = handleCommand;
    window.__mindMapApplyTheme = applyTheme;

    function handleMessage(event) {
      if (!event || !event.data) return;
      try {
        var msg = JSON.parse(event.data);
        if (msg && msg.type === 'init') {
          initMap(msg.data, msg.theme);
        } else if (msg && msg.type === 'setTheme') {
          applyTheme(msg.theme);
        } else if (msg && msg.type === 'command') {
          handleCommand(msg.command);
        } else {
          initMap(event.data);
        }
      } catch(e) {
        initMap(event.data);
      }
    }

    document.addEventListener('message', handleMessage);
    window.addEventListener('message', handleMessage);

    post('ready');
  </script>
</body>
</html>`;

export const MIND_MAP_BASE_URL = 'https://cdn.jsdelivr.net';
