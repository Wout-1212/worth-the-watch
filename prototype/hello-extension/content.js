// Throwaway prototype — only proves the content script runs on the streaming sites.
(() => {
  const host = location.hostname;
  console.log(`[Worth The Watch] loaded on ${host}`);

  // Small pill in a shadow root so the site's CSS can't affect it.
  const container = document.createElement('div');
  const shadow = container.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>
      .pill {
        position: fixed;
        right: 16px;
        bottom: 16px;
        z-index: 2147483647;
        padding: 6px 12px;
        border-radius: 999px;
        background: #f5c518;
        color: #000;
        font: 600 12px/1.2 system-ui, sans-serif;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4);
        cursor: pointer;
      }
    </style>
    <div class="pill" title="Click to hide">Worth The Watch · ${host}</div>
  `;
  shadow.querySelector('.pill').addEventListener('click', () => container.remove());
  document.documentElement.appendChild(container);
})();
