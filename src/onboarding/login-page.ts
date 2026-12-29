/**
 * Shared look for the sign-in pages (loopback browser login and the
 * self-contained remote login page). The logo is the project's own icon
 * (docs/assets/icon.svg) inlined so both pages stay single-file with no
 * network requests, which the remote page's CSP requires.
 */

export const LOGIN_LOGO_SVG =
  '<svg class="logo" viewBox="0 0 512 512" role="img" aria-label="TimeTree MCP">' +
  '<defs><linearGradient id="petal" x1="0" y1="0" x2="1" y2="1">' +
  '<stop stop-color="#A5F4B5"/><stop offset="1" stop-color="#15BCA6"/></linearGradient>' +
  '<linearGradient id="link" x1="0" y1="0" x2="1" y2="1">' +
  '<stop stop-color="#38D7A0"/><stop offset="1" stop-color="#00B8C9"/></linearGradient></defs>' +
  '<rect width="512" height="512" rx="108" fill="#FFFFFF"/>' +
  '<g fill="url(#petal)">' +
  '<path d="M246 248C174 249 112 207 112 119c91 0 135 55 134 129Z"/>' +
  '<path d="M249 248c0-72 50-122 132-122 0 80-49 124-132 122Z"/>' +
  '<path d="M246 255c-73-2-131 49-131 130 86 0 133-52 131-130Z"/>' +
  '<path d="M253 255c69 0 116 46 116 120-78 0-117-46-116-120Z"/></g>' +
  '<path d="M308 94A169 169 0 0 1 406 361A170 170 0 0 1 301 416" fill="none" ' +
  'stroke="url(#link)" stroke-width="19" stroke-linecap="round"/>' +
  '<g fill="#13CDAF" stroke="#FFFFFF" stroke-width="10">' +
  '<circle cx="308" cy="94" r="25"/><circle cx="423" cy="256" r="25"/>' +
  '<circle cx="301" cy="416" r="25"/></g></svg>';

export const LOGIN_PAGE_STYLE = [
  '*{box-sizing:border-box}',
  'body{font-family:system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif;' +
    'margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;' +
    'padding:1.25rem 1rem;color:#14342b;' +
    'background:linear-gradient(160deg,#e9fdf2 0%,#e2f7f5 55%,#e8f4ff 100%)}',
  '.card{background:#fff;width:100%;max-width:26rem;border-radius:1.25rem;' +
    'padding:2rem 1.75rem;box-shadow:0 12px 40px rgba(10,90,70,.14)}',
  '.logo{display:block;width:4.5rem;height:4.5rem;margin:0 auto .75rem;' +
    'border-radius:1rem;box-shadow:0 4px 16px rgba(10,90,70,.18)}',
  'h1{font-size:1.45rem;text-align:center;margin:.25rem 0 .5rem}',
  '.sub{text-align:center;color:#4c6a61;font-size:.92rem;line-height:1.6;margin:0 0 1.25rem}',
  'p{line-height:1.65}',
  'label{display:block;font-size:.9rem;font-weight:600;margin:1rem 0 .35rem}',
  'input,textarea{width:100%;font-size:1rem;padding:.8rem .9rem;border:1.5px solid #cfe3db;' +
    'border-radius:.75rem;background:#fbfefd;color:inherit}',
  'input:focus,textarea:focus{outline:none;border-color:#15bca6;' +
    'box-shadow:0 0 0 3px rgba(21,188,166,.22)}',
  'textarea{height:7.5rem;resize:vertical;word-break:break-all;font-size:.8rem}',
  'button{display:block;width:100%;min-height:3.25rem;margin-top:1.4rem;border:0;' +
    'border-radius:.85rem;font-size:1.02rem;font-weight:700;color:#fff;cursor:pointer;' +
    'background:linear-gradient(120deg,#1fce9d,#00b8c9);' +
    'box-shadow:0 6px 18px rgba(0,184,201,.35)}',
  'button:active{transform:translateY(1px)}',
  '.error{color:#b00020;background:#fdecec;border-radius:.65rem;padding:.7rem .9rem;' +
    'font-size:.92rem;line-height:1.55}',
  '.error:empty{display:none}',
  '.note{color:#6b857c;font-size:.82rem;text-align:center;margin:1.1rem 0 0;line-height:1.6}',
  '@media (max-width:30rem){body{padding:.75rem .6rem;align-items:flex-start}' +
    '.card{padding:1.5rem 1.15rem;border-radius:1rem}.logo{width:3.75rem;height:3.75rem}' +
    'h1{font-size:1.3rem}}',
  '@media (prefers-color-scheme:dark){body{color:#e6f4ef;' +
    'background:linear-gradient(160deg,#0b2620 0%,#0a2426 55%,#0b1e30 100%)}' +
    '.card{background:#12312a;box-shadow:0 12px 40px rgba(0,0,0,.45)}' +
    '.sub{color:#a8c6bb}.note{color:#8fb0a4}' +
    'input,textarea{background:#0e2a23;border-color:#26544a}' +
    '.error{background:#3d1620;color:#ffb4c0}}',
].join('');

/** Card header with the project logo, shared by both sign-in pages. */
export function loginCardHeader(title: string, subtitle: string): string {
  return `<main class="card">${LOGIN_LOGO_SVG}<h1>${title}</h1>` +
    `<p class="sub">${subtitle}</p>`;
}
