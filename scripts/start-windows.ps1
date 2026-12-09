$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$Python = Get-Command py -ErrorAction SilentlyContinue
if ($Python) {
    & py -m http.server 8080
    exit $LASTEXITCODE
}
$Python = Get-Command python -ErrorAction SilentlyContinue
if ($Python) {
    & python -m http.server 8080
    exit $LASTEXITCODE
}
Write-Error 'Python 3 não encontrado. Instale Python ou use outro servidor estático.'
exit 1
