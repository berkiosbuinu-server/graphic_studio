// Chargeur du convertisseur Excel → projet BERKIOS.
//
// Le test porte sur la forme littérale `import.meta.env.VITE_ATELIER` : Vite la remplace à la fabrication, la branche morte est supprimée et le
// convertisseur (excel-import-browser.ts et ce qu'il importe) n'est alors PAS inclus dans le Studio public. À vérifier après `npm run build` :
// `dist/assets` ne doit contenir aucun fichier « excel-import-browser-*.js » sans VITE_ATELIER=1.
export type ConvertExcel = typeof import("./excel-import-browser.ts")["convertExcelFileInBrowser"];

export async function loadConverter(): Promise<ConvertExcel> {
  if (import.meta.env.VITE_ATELIER !== "1") {
    throw new Error("La conversion de classeurs Excel n'est pas disponible dans ce Studio : elle est réservée à l'atelier ExcelPro.");
  }
  return (await import("./excel-import-browser.ts")).convertExcelFileInBrowser;
}
