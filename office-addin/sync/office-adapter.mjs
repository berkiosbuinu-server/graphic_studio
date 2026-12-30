/**
 * Adaptateur Office.js pour capturer le classeur actif.
 * Compatible avec les API Excel modernes (ExcelApi 1.7+). Il ne surveille pas
 * chaque frappe : la capture est déclenchée par l'utilisateur ou par le cycle sync.
 */
export async function captureWorkbook(Excel, workbookId) {
  if (!Excel || typeof Excel.run !== "function") throw new Error("Office.js Excel indisponible.");
  return Excel.run(async context => {
    const sheets = context.workbook.worksheets;
    sheets.load("items/name");
    await context.sync();
    const captured = [];
    for (const sheet of sheets.items) {
      const used = sheet.getUsedRangeOrNullObject();
      used.load("address,values,formulas");
      captured.push({ sheet, used });
    }
    await context.sync();
    return {
      workbookId,
      sheets: captured.filter(x => !x.used.isNullObject).map(x => ({
        name: x.sheet.name, address: x.used.address,
        values: x.used.values, formulas: x.used.formulas
      }))
    };
  });
}

export function createBrowserQueue(storage, key = "berkios.excel-sync.queue.v1") {
  const read = () => {
    try { const value = JSON.parse(storage.getItem(key) || "[]"); return Array.isArray(value) ? value : []; }
    catch { return []; }
  };
  const write = value => storage.setItem(key, JSON.stringify(value));
  return {
    list: () => read(),
    enqueue: item => { const items = read(); items.push(item); write(items); return items.length; },
    remove: id => { const items = read(); const next = items.filter(x => x.id !== id); write(next); return items.length - next.length; },
    replace: items => write(items)
  };
}
