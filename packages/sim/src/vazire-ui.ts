/**
 * VAZIRE panel — right side. Abstract falcon logo + live speech log.
 * vazireSay(text, kind) adds a line; kinds: info | plan | warn | done | praise
 */

export type SayKind = "info" | "plan" | "warn" | "done" | "praise";

const FALCON_SVG = `
<svg viewBox="0 0 120 120" class="vz-logo" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="vzg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f4faff"/>
      <stop offset="0.5" stop-color="#c8d2dc"/>
      <stop offset="1" stop-color="#6f86a8"/>
    </linearGradient>
  </defs>
  <!-- wings: sharp abstract shards -->
  <path d="M60 58 L8 26 L20 40 L4 40 L24 52 L12 58 L32 62 L60 70 Z" fill="url(#vzg)" opacity="0.9"/>
  <path d="M60 58 L112 26 L100 40 L116 40 L96 52 L108 58 L88 62 L60 70 Z" fill="url(#vzg)" opacity="0.9"/>
  <!-- body: crystal diamond -->
  <path d="M60 36 L72 66 L60 98 L48 66 Z" fill="#e8f0f8" stroke="#86efac" stroke-width="1.2"/>
  <!-- inner emerald core -->
  <path d="M60 52 L65 66 L60 82 L55 66 Z" fill="#22c55e" opacity="0.9"/>
  <!-- head / crest -->
  <path d="M60 24 L66 40 L60 44 L54 40 Z" fill="#f4faff"/>
  <!-- eyes: two emerald points -->
  <circle cx="56" cy="40" r="1.5" fill="#22c55e"/>
  <circle cx="64" cy="40" r="1.5" fill="#22c55e"/>
  <!-- tail shards -->
  <path d="M56 96 L52 112 L60 104 L68 112 L64 96 Z" fill="url(#vzg)" opacity="0.85"/>
</svg>`;

export function createVazirePanel(): { say: (text: string, kind?: SayKind) => void; el: HTMLElement } {
  const panel = document.createElement("div");
  panel.id = "vazire-panel";
  panel.innerHTML = `
    <div class="vz-head">
      <div class="vz-logo-wrap">${FALCON_SVG}</div>
      <div class="vz-head-text">
        <div class="vz-name">VAZIRE</div>
        <div class="vz-role">farm minister · advisor</div>
      </div>
      <div class="vz-pulse"></div>
    </div>
    <div class="vz-log" id="vz-log"></div>
  `;
  document.body.appendChild(panel);
  const log = panel.querySelector("#vz-log") as HTMLElement;

  function say(text: string, kind: SayKind = "info") {
    const line = document.createElement("div");
    line.className = `vz-line vz-${kind}`;
    line.textContent = text;
    log.appendChild(line);
    // cap the log
    while (log.children.length > 40) log.firstChild?.remove();
    log.scrollTop = log.scrollHeight;
    // fade-in
    requestAnimationFrame(() => line.classList.add("in"));
  }

  return { say, el: panel };
}

/** Singleton created lazily. */
let _panel: ReturnType<typeof createVazirePanel> | null = null;
export function vazirePanel(): ReturnType<typeof createVazirePanel> {
  if (!_panel) _panel = createVazirePanel();
  return _panel;
}
export function vazireSay(text: string, kind: SayKind = "info") {
  vazirePanel().say(text, kind);
}