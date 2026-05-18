Write-Host ""
Write-Host "=== MercadoGame — Expo Dev Server ===" -ForegroundColor Magenta
Write-Host ""
Write-Host "Iniciando Expo..." -ForegroundColor Cyan
Write-Host "Escaneie o QR code com o Expo Go no celular." -ForegroundColor Yellow
Write-Host "Certifique-se que o celular e o PC estão na mesma rede Wi-Fi!" -ForegroundColor Yellow
Write-Host ""

$root = $PSScriptRoot
Set-Location (Join-Path $root "artifacts\mercadogame")

npx expo start
