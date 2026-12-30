$ErrorActionPreference = "Stop"
$studio = Split-Path -Parent $PSScriptRoot
$assetDir = Join-Path $studio "public\assets\icon-fonts"
New-Item -ItemType Directory -Force -Path $assetDir | Out-Null
$base = "https://raw.githubusercontent.com/berkiosbuinu-server/berkios_icons/main"

$downloads = @(
  @{ Name = "MaterialSymbolsOutlined.ttf"; Url = "$base/fonts/material/MaterialSymbolsOutlined.ttf" },
  @{ Name = "CupertinoIcons.ttf"; Url = "$base/fonts/cupertino/CupertinoIcons.ttf" },
  @{ Name = "MaterialSymbols-LICENSE.txt"; Url = "$base/fonts/material/LICENSE.txt" },
  @{ Name = "CupertinoIcons-LICENSE.txt"; Url = "$base/fonts/cupertino/LICENSE.txt" }
)
foreach ($item in $downloads) {
  $destination = Join-Path $assetDir $item.Name
  Write-Host "Téléchargement depuis le registre BERKIOS : $($item.Name)..."
  Invoke-WebRequest -Uri $item.Url -OutFile $destination
  if ((Get-Item $destination).Length -lt 100) { throw "Ressource invalide : $($item.Name)" }
}
Write-Host "Polices et licences du dépôt central installées."

Push-Location $studio
try {
  node .\scripts\generate-cupertino-map.mjs
  if ($LASTEXITCODE -ne 0) { throw "La génération de la table Cupertino a échoué." }
} finally {
  Pop-Location
}
Write-Host "Ressources d'icônes installées depuis berkios_icons."
