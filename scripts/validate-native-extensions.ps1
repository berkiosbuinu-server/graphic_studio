[CmdletBinding()]
param(
    [string]$FlutterProjectPath = "",
    [switch]$BuildWindows
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$studio = Join-Path $root 'studio'
$bridge = Join-Path $root 'bridge'

function Invoke-Step([string]$Name, [string]$WorkingDirectory, [string]$File, [string[]]$Arguments) {
    Write-Host "`n=== $Name ===" -ForegroundColor Cyan
    Push-Location $WorkingDirectory
    try {
        & $File @Arguments
        if ($LASTEXITCODE -ne 0) { throw "Échec : $Name (code $LASTEXITCODE)" }
    }
    finally { Pop-Location }
}

$nodeCommand = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCommand) { throw 'Node.js est introuvable dans PATH.' }
$nodeVersion = (& node -p "process.versions.node").Trim()
$parts = $nodeVersion.Split('.') | ForEach-Object { [int]$_ }
if (($parts[0] -lt 22) -or (($parts[0] -eq 22) -and ($parts[1] -lt 18))) {
    throw "Node.js 22.18 ou supérieur est requis. Version détectée : $nodeVersion"
}
Write-Host "Node.js $nodeVersion détecté." -ForegroundColor Green

if (-not (Test-Path (Join-Path $studio 'package-lock.json'))) {
    throw 'studio/package-lock.json est absent : npm ci ne peut pas être exécuté de manière reproductible.'
}
Invoke-Step 'Installation reproductible des dépendances Studio' $studio 'npm' @('ci')
Invoke-Step 'Vérification TypeScript du Studio' $studio 'npm' @('run', 'typecheck')
Invoke-Step 'Build Vite du Studio' $studio 'npm' @('run', 'build')
Invoke-Step 'Tests du Studio' $studio 'npm' @('test')

# Node 22.18 prend en charge le chargement TypeScript utilisé par les tests du Bridge.
$oldNodeOptions = $env:NODE_OPTIONS
try {
    if ($env:NODE_OPTIONS -notmatch '--experimental-strip-types') {
        $env:NODE_OPTIONS = (($env:NODE_OPTIONS + ' --experimental-strip-types').Trim())
    }
    Invoke-Step 'Tests complets du Bridge' $bridge 'npm' @('test')
}
finally { $env:NODE_OPTIONS = $oldNodeOptions }

if ($FlutterProjectPath) {
    $project = (Resolve-Path $FlutterProjectPath).Path
    if (-not (Test-Path (Join-Path $project 'pubspec.yaml'))) {
        throw "Le chemin Flutter ne contient pas pubspec.yaml : $project"
    }
    if (-not (Get-Command flutter -ErrorAction SilentlyContinue)) {
        throw 'Flutter est introuvable dans PATH.'
    }
    if (Test-Path (Join-Path $project 'pubspec.lock')) {
        Invoke-Step 'Résolution verrouillée des dépendances Flutter' $project 'flutter' @('pub', 'get', '--enforce-lockfile')
    }
    else {
        Invoke-Step 'Première résolution des dépendances Flutter' $project 'flutter' @('pub', 'get')
    }
    Invoke-Step 'Analyse statique Flutter' $project 'flutter' @('analyze')
    if ($BuildWindows) {
        Invoke-Step 'Compilation Windows Release' $project 'flutter' @('build', 'windows', '--release')
    }
}
else {
    Write-Host "`nÉtape Flutter ignorée : passez -FlutterProjectPath avec le dossier d'un projet généré pour l'analyser et, si souhaité, le compiler." -ForegroundColor Yellow
}

Write-Host "`nValidation terminée sans erreur pour les étapes demandées." -ForegroundColor Green
