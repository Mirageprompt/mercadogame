Write-Host ""
Write-Host "=== MercadoGame — API Server ===" -ForegroundColor Magenta
Write-Host ""

$root = $PSScriptRoot
$apiDir = Join-Path $root "artifacts\api-server"

Write-Host "Compilando TypeScript..." -ForegroundColor Cyan
Set-Location $apiDir
pnpm run build

if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Build falhou. Verifique os erros acima." -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "✅ Build OK — Iniciando servidor na porta 3001..." -ForegroundColor Green
Write-Host "   API rodando em: http://192.168.100.14:3001" -ForegroundColor Yellow
Write-Host ""

node --env-file=.env --enable-source-maps ./dist/index.mjs
