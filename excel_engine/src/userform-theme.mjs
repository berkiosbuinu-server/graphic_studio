/**
 * Thème visuel d'un UserForm décodé depuis vbaProject.bin : couleur et image de fond du formulaire, couleurs, police,
 * bordure et transparence de chaque contrôle. Module pur (navigateur et Node) ; rien n'est exécuté.
 *
 * Valeurs par défaut de MS Forms quand une propriété n'est pas stockée dans le flux :
 *   formulaire/bouton : fond BTNFACE (0x8000000F), texte BTNTEXT (0x80000012) ;
 *   étiquette : fond opaque BTNFACE ; zone de texte : fond WINDOW (0x80000005), texte WINDOWTEXT (0x80000008), effet « creux ».
 */
import { oleColorToHex } from './msforms-designer.mjs';

const DEFAULT_VARIOUS = { Label: 0x8c00001b, TextBox: 0x2c80481b, CommandButton: 0 };
const SIZE_MODES = { 0: 'clip', 1: 'stretch', 3: 'zoom' };
const ALIGNMENTS = { 0: 'top left', 1: 'top right', 2: 'center', 3: 'bottom left', 4: 'bottom right' };

function toBase64(bytes) {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** @returns {{ backColor:string, foreColor:string, picture:null|{ dataUri:string, mime:string, sizeMode:string, alignment:string, tiling:boolean, width:number|null, height:number|null }, fontName:string|null, fontSizePt:number|null }} */
export function formTheme(decoded) {
  const props = decoded?.formProps ?? {};
  const pic = decoded?.picture;
  const mime = pic ? ({ jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', bmp: 'image/bmp' })[pic.format] : null;
  return {
    backColor: oleColorToHex(props.backColor ?? 0x8000000f) ?? '#f0f0f0',
    foreColor: oleColorToHex(props.foreColor ?? 0x80000012) ?? '#000000',
    picture: pic?.bytes && mime ? {
      dataUri: `data:${mime};base64,${toBase64(pic.bytes)}`, mime,
      sizeMode: SIZE_MODES[props.pictureSizeMode ?? 0] ?? 'clip', alignment: ALIGNMENTS[props.pictureAlignment ?? 2] ?? 'center', tiling: Boolean(props.pictureTiling),
      width: pic.width ?? null, height: pic.height ?? null,
    } : null,
    fontName: decoded?.font?.name ?? null, fontSizePt: decoded?.font?.sizePt ?? null,
  };
}

/** Style visuel d'un contrôle décodé (couleurs réelles ou valeurs par défaut de MS Forms). */
export function controlTheme(control) {
  const p = control?.properties ?? {};
  const type = control?.type;
  const isText = type === 'TextBox';
  const back = oleColorToHex(p.backColor ?? (isText ? 0x80000005 : 0x8000000f)) ?? (isText ? '#ffffff' : '#f0f0f0');
  const fore = oleColorToHex(p.foreColor ?? (isText ? 0x80000008 : 0x80000012)) ?? '#000000';
  const various = (p.variousPropertyBits ?? DEFAULT_VARIOUS[type] ?? 0) >>> 0;
  const transparent = type === 'Label' || isText ? (various & 8) === 0 : false; // bit 3 : BackStyle (0 = transparent)
  const style = { color: fore, background: transparent ? 'transparent' : back };
  const font = control?.font?.decoded ? control.font : null;
  if (font?.sizePt) style.fontSize = Math.round(font.sizePt * 4 / 3);
  if (font?.bold) style.fontWeight = 'bold';
  if (font?.name) style.fontFamily = font.name;
  if (font?.italic || ((font?.effects ?? 0) & 2)) style.fontStyle = 'italic';
  if ((font?.effects ?? 0) & 4) style.textDecoration = 'underline';
  // Bordure : BorderStyle « simple » (1) ou effets 3D ; la zone de texte est « creuse » par défaut.
  const effect = p.specialEffect ?? (isText ? 2 : type === 'CommandButton' ? 1 : 0);
  if ((p.borderStyle ?? 0) === 1) { style.borderWidth = 1; style.borderColor = oleColorToHex(p.borderColor ?? 0x80000006) ?? '#646464'; }
  else if (effect === 2) { style.borderWidth = 1; style.borderColor = '#7a7a7a'; }
  else if (effect === 1 || effect === 6) { style.borderWidth = 1; style.borderColor = '#adadad'; }
  else if (effect === 3) { style.borderWidth = 1; style.borderColor = '#a0a0a0'; }
  if (type === 'CommandButton') { style.align = 'center'; style.radius = 2; }
  else if (!style.align) style.align = 'left';
  return { style, passwordChar: isText && p.passwordChar ? String.fromCharCode(p.passwordChar) : null, maxLength: isText ? p.maxLength || null : null };
}
