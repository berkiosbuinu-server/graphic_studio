// Séquences ANSI (couleurs SGR) → segments { text, fg, bold, italic, underline } pour le terminal de l'éditeur.
const COLORS = ["black", "red", "green", "yellow", "blue", "magenta", "cyan", "white"];
const SGR = /\u001b\[([0-9;]*)m/g;
// eslint-disable-next-line no-control-regex
const OTHER_ESC = /\u001b\[[0-9;?]*[A-LN-Za-ln-z]|\u001b\][^\u0007]*\u0007/g;

export const stripAnsi = (s) => String(s).replace(SGR, "").replace(OTHER_ESC, "");

export function parseAnsi(input) {
  const text = String(input).replace(OTHER_ESC, "");
  const out = [];
  let style = { fg: null, bold: false, italic: false, underline: false }, last = 0, m;
  const push = (t) => { if (t) out.push({ text: t, ...style }); };
  SGR.lastIndex = 0;
  while ((m = SGR.exec(text)) !== null) {
    push(text.slice(last, m.index)); last = m.index + m[0].length;
    const codes = m[1] === "" ? [0] : m[1].split(";").map(Number);
    for (const n of codes) {
      if (n === 0) style = { fg: null, bold: false, italic: false, underline: false };
      else if (n === 1) style = { ...style, bold: true }; else if (n === 22) style = { ...style, bold: false };
      else if (n === 3) style = { ...style, italic: true }; else if (n === 23) style = { ...style, italic: false };
      else if (n === 4) style = { ...style, underline: true }; else if (n === 24) style = { ...style, underline: false };
      else if (n >= 30 && n <= 37) style = { ...style, fg: COLORS[n - 30] };
      else if (n >= 90 && n <= 97) style = { ...style, fg: `bright-${COLORS[n - 90]}` };
      else if (n === 39) style = { ...style, fg: null };
    }
  }
  push(text.slice(last));
  return out;
}
