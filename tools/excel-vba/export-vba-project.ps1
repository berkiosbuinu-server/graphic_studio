[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)][string]$WorkbookPath,
  [Parameter(Mandatory=$true)][string]$OutputDirectory
)
$ErrorActionPreference = 'Stop'
$resolved = (Resolve-Path -LiteralPath $WorkbookPath).Path
$out = [System.IO.Path]::GetFullPath($OutputDirectory)
New-Item -ItemType Directory -Force -Path $out | Out-Null
$formsDir = Join-Path $out 'UserForms'
$modulesDir = Join-Path $out 'Modules'
New-Item -ItemType Directory -Force -Path $formsDir,$modulesDir | Out-Null
$excel = $null; $book = $null; $manifest = [ordered]@{
  source = $resolved; exportedAt = (Get-Date).ToString('o'); macrosExecuted = $false
  workbook = [ordered]@{ name = $null; worksheets = @(); startupCandidates = @() }
  components = @(); diagnostics = @()
}
try {
  $excel = New-Object -ComObject Excel.Application
  $excel.Visible = $false
  $excel.DisplayAlerts = $false
  # Force macro disable before opening; never call Run or invoke workbook macros.
  $excel.AutomationSecurity = 3 # msoAutomationSecurityForceDisable
  $book = $excel.Workbooks.Open($resolved, 0, $true)
  $manifest.workbook.name = [string]$book.Name
  foreach ($sheet in $book.Worksheets) {
    $manifest.workbook.worksheets += [ordered]@{ name=[string]$sheet.Name; visible=[int]$sheet.Visible }
  }
  try { $components = $book.VBProject.VBComponents }
  catch {
    throw 'Accès au projet VBA refusé. Dans Excel, activer Fichier > Options > Centre de gestion de la confidentialité > Paramètres des macros > « Accorder l’accès approuvé au modèle d’objet du projet VBA », puis relancer. Le classeur n’a pas été exécuté.'
  }
  foreach ($component in $components) {
    $type = [int]$component.Type
    $kind = switch ($type) { 1 {'standard'} 2 {'class'} 3 {'form'} 100 {'document'} default {'unknown'} }
    $name = [string]$component.Name
    $safe = ($name -replace '[\\/:*?"<>|]', '_')
    $source = ''
    try { if ($component.CodeModule.CountOfLines -gt 0) { $source = [string]$component.CodeModule.Lines(1, $component.CodeModule.CountOfLines) } } catch { $manifest.diagnostics += "Code source inaccessible pour $name : $($_.Exception.Message)" }
    $sourcePath = $null
    if ($kind -eq 'form') {
      $sourcePath = Join-Path $formsDir ($safe + '.frm')
      # Export creates .frm and, where needed, the matching .frx resource file.
      $component.Export($sourcePath)
    } elseif ($kind -eq 'standard' -or $kind -eq 'class') {
      $ext = if ($kind -eq 'standard') { '.bas' } else { '.cls' }
      $sourcePath = Join-Path $modulesDir ($safe + $ext)
      $component.Export($sourcePath)
    } elseif ($kind -eq 'document') {
      $sourcePath = Join-Path $modulesDir ($safe + '.cls')
      [System.IO.File]::WriteAllText($sourcePath, $source, [System.Text.Encoding]::UTF8)
      if ($name -eq 'ThisWorkbook') {
        $manifest.workbook.startupCandidates += [ordered]@{ module=$name; source=$source }
      }
    }
    $manifest.components += [ordered]@{ name=$name; kind=$kind; type=$type; sourceFile=$sourcePath; hasCode=([bool]($source -match '(?im)^\s*(Public |Private |Friend )?(Sub|Function|Property)\b')) }
  }
  $manifest.diagnostics += 'Export statique terminé. Les macros du classeur ont été désactivées avant ouverture et aucune procédure n’a été appelée par ce script.'
} catch {
  $manifest.diagnostics += $_.Exception.Message
  $manifest | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath (Join-Path $out 'manifest.json') -Encoding UTF8
  throw
} finally {
  if ($book -ne $null) { $book.Close($false) | Out-Null }
  if ($excel -ne $null) { $excel.Quit() | Out-Null }
  foreach ($obj in @($components,$book,$excel)) { if ($obj -ne $null) { try { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($obj) } catch {} } }
  [GC]::Collect(); [GC]::WaitForPendingFinalizers()
}
$manifest | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath (Join-Path $out 'manifest.json') -Encoding UTF8
Write-Host "Export terminé : $out"
