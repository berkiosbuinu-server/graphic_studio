$ErrorActionPreference = 'Stop'
$innoDirectory = 'C:\Program Files\Inno Setup 7'
$compiler = Join-Path $innoDirectory 'ISCC.exe'

if (-not (Test-Path -LiteralPath $compiler -PathType Leaf)) {
    throw "ISCC.exe introuvable : $compiler. Vérifiez l'installation d'Inno Setup 7."
}

$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
$entries = @($userPath -split ';' | Where-Object { $_ -and $_.Trim() })
if (-not ($entries | Where-Object { $_.TrimEnd('\') -ieq $innoDirectory.TrimEnd('\') })) {
    $entries += $innoDirectory
    [Environment]::SetEnvironmentVariable('Path', ($entries -join ';'), 'User')
}
[Environment]::SetEnvironmentVariable('BERKIOS_ISCC_PATH', $compiler, 'User')

# Active aussi les variables dans la session qui exécute ce script.
if (($env:Path -split ';') -notcontains $innoDirectory) { $env:Path = "$env:Path;$innoDirectory" }
$env:BERKIOS_ISCC_PATH = $compiler

Write-Host 'Inno Setup configuré pour BERKIOS GRAPHIC.' -ForegroundColor Green
Write-Host "Compilateur : $compiler"
Write-Host 'Vérification ISCC.exe /? :' -ForegroundColor Cyan
& $compiler /?
if ($LASTEXITCODE -ne 0) { throw "ISCC.exe a retourné le code $LASTEXITCODE." }
