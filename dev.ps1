# Fablecast AI — One-Command Auto-Reloading Dev Launcher
# Launches FastAPI (with --reload) and Vite (with HMR + config auto-restart) together.

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting Fablecast AI (Backend :8000 + Frontend :5173) with auto-reload..." -ForegroundColor Magenta

$backendProc = Start-Process -FilePath "uv" `
    -ArgumentList @("--directory", "$Root\backend", "run", "uvicorn", "app.main:app", "--reload", "--reload-dir", "app", "--port", "8000") `
    -PassThru -NoNewWindow

$frontendProc = Start-Process -FilePath "npm.cmd" `
    -ArgumentList @("--prefix", "$Root\frontend", "run", "dev") `
    -PassThru -NoNewWindow

Write-Host "App URL:  http://localhost:5173" -ForegroundColor Cyan
Write-Host "API Docs: http://localhost:8000/docs" -ForegroundColor Cyan
Write-Host "Press Ctrl+C to stop both servers." -ForegroundColor Yellow

try {
    Wait-Process -Id $backendProc.Id, $frontendProc.Id
} finally {
    foreach ($p in @($backendProc, $frontendProc)) {
        if ($p -and -not $p.HasExited) {
            Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
        }
    }
}
