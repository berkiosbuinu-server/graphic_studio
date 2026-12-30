/** Écrit un ZIP minimal (deflate) : sert à fabriquer de petits .xlsx de test sans dépendance. */
import zlib from 'node:zlib';

export function writeZip(entries) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const [name, content] of Object.entries(entries)) {
    const nameBuf = Buffer.from(name, 'utf8'), data = Buffer.from(content, 'utf8');
    const comp = zlib.deflateRawSync(data), crc = zlib.crc32(data);
    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(local, 30);
    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(0x0800, 8); central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc, 16); central.writeUInt32LE(comp.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42); nameBuf.copy(central, 46);
    locals.push(local, comp); centrals.push(central);
    offset += local.length + comp.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(centrals.length, 8); end.writeUInt16LE(centrals.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
/** Entrées d'un classeur avec liens externes. `links` : [{ target, sheets:[{name, cells:'<cell …/>'…, refreshError}] }] dans l'ordre des [n]. */
export function externalLinkParts(links, { rIdBase = 10, kind = 'externalBook' } = {}) {
  const parts = {};
  const refs = [], rels = [];
  links.forEach((link, i) => {
    const n = i + 1, rId = `rId${rIdBase + n}`;
    refs.push(`<externalReference r:id="${rId}"/>`);
    rels.push(`<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/externalLink" Target="externalLinks/externalLink${n}.xml"/>`);
    const names = link.sheets.map(s => `<sheetName val="${s.name}"/>`).join('');
    const data = link.sheets.map((s, k) => (s.cells == null ? `<sheetData sheetId="${k}"${s.refreshError ? ' refreshError="1"' : ''}/>` : `<sheetData sheetId="${k}"${s.refreshError ? ' refreshError="1"' : ''}><row r="1">${s.cells}</row></sheetData>`)).join('');
    parts[`xl/externalLinks/externalLink${n}.xml`] = kind === 'externalBook'
      ? `<?xml version="1.0" encoding="UTF-8"?><externalLink xmlns="${NS}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><externalBook r:id="rId1"><sheetNames>${names}</sheetNames><sheetDataSet>${data}</sheetDataSet></externalBook></externalLink>`
      : `<?xml version="1.0" encoding="UTF-8"?><externalLink xmlns="${NS}"><ddeLink ddeService="x" ddeTopic="y"/></externalLink>`;
    parts[`xl/externalLinks/_rels/externalLink${n}.xml.rels`] = `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/externalLinkPath" Target="${link.target}" TargetMode="External"/></Relationships>`;
  });
  parts['xl/workbook.xml'] = `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="${NS}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Synthese" sheetId="1" r:id="rId1"/></sheets><externalReferences>${refs.join('')}</externalReferences></workbook>`;
  parts['xl/_rels/workbook.xml.rels'] = `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`;
  return parts;
}
