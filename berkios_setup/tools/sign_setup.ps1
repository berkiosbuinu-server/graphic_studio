param(
  [Parameter(Mandatory=$true)][string]$FilePath,
  [Parameter(Mandatory=$true)][string]$Thumbprint,
  [string]$TimestampUrl = 'https://timestamp.digicert.com'
)
$ErrorActionPreference = 'Stop'
$file = (Resolve-Path -LiteralPath $FilePath).Path
$thumb = ($Thumbprint -replace '\s','').ToUpperInvariant()
$cert = Get-ChildItem Cert:\CurrentUser\My, Cert:\LocalMachine\My -ErrorAction SilentlyContinue |
  Where-Object { $_.Thumbprint.ToUpperInvariant() -eq $thumb -and $_.HasPrivateKey } | Select-Object -First 1
if (-not $cert) { throw "Certificat avec clé privée introuvable : $thumb" }
$signtool = Get-Command signtool.exe -ErrorAction SilentlyContinue
if (-not $signtool) { throw 'signtool.exe introuvable. Installez Windows SDK (Signing Tools for Desktop Apps) et ajoutez-le au PATH.' }
& $signtool.Source sign /fd SHA256 /sha1 $thumb /tr $TimestampUrl /td SHA256 $file
if ($LASTEXITCODE -ne 0) { throw "signtool sign a échoué (code $LASTEXITCODE)." }
& $signtool.Source verify /pa /v $file
if ($LASTEXITCODE -ne 0) { throw 'La vérification Authenticode a échoué.' }
Write-Output "Signature Authenticode vérifiée : $file"
