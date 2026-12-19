param(
    [int]$BackendPort = 8000,
    [int]$FrontendPort = 5173
)

$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $ProjectRoot "BE\travel-ai-backend"
$FrontendDir = Join-Path $ProjectRoot "FE\travel-ai-frontend"

function Resolve-Executable {
    param(
        [string]$Name,
        [string[]]$FallbackPaths = @()
    )

    $cmd = Get-Command $Name -ErrorAction SilentlyContinue
    if ($cmd) {
        return $cmd.Source
    }

    foreach ($path in $FallbackPaths) {
        if (Test-Path $path) {
            return $path
        }
    }

    return $null
}

function Test-PortOpen {
    param(
        [string]$TargetHost = "127.0.0.1",
        [int]$Port
    )

    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $async = $client.BeginConnect($TargetHost, $Port, $null, $null)
        if ($async.AsyncWaitHandle.WaitOne(300)) {
            $client.EndConnect($async)
            return $true
        }
        return $false
    } catch {
        return $false
    } finally {
        $client.Close()
    }
}

$LaragonPhpFallbacks = @()
if (Test-Path "C:\laragon\bin\php") {
    $LaragonPhpFallbacks = Get-ChildItem -Path "C:\laragon\bin\php" -Directory |
        Sort-Object Name -Descending |
        ForEach-Object { Join-Path $_.FullName "php.exe" }
}

$PhpExe = Resolve-Executable -Name "php" -FallbackPaths $LaragonPhpFallbacks
$NpmExe = Resolve-Executable -Name "npm.cmd" -FallbackPaths @("C:\Program Files\nodejs\npm.cmd")
$NgrokExe = Resolve-Executable -Name "ngrok" -FallbackPaths @("C:\laragon\bin\ngrok\ngrok.exe")

if (-not $PhpExe) {
    Write-Error "PHP tidak ditemukan di PATH. Pastikan PHP/Laragon tersedia."
    exit 1
}
if (-not $NpmExe) {
    Write-Error "npm tidak ditemukan di PATH. Pastikan Node.js sudah terinstal."
    exit 1
}
if (-not $NgrokExe) {
    Write-Error "ngrok tidak ditemukan di PATH maupun di C:\laragon\bin\ngrok\ngrok.exe."
    exit 1
}

& $NgrokExe config check *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host ""
    Write-Host "Konfigurasi ngrok belum valid atau authtoken belum dipasang." -ForegroundColor Yellow
    Write-Host "Jalankan perintah berikut sekali saja dengan token dari dashboard.ngrok.com:" -ForegroundColor Yellow
    Write-Host "  `"$NgrokExe`" config add-authtoken <TOKEN_ANDA>" -ForegroundColor Cyan
    Write-Host ""
    exit 1
}

$StartedProcesses = @()

try {
    if (Test-PortOpen -Port $BackendPort) {
        Write-Host "[BE] Port $BackendPort sudah aktif, menggunakan server yang berjalan." -ForegroundColor Green
    } else {
        Write-Host "[BE] Menjalankan Laravel backend di http://127.0.0.1:$BackendPort ..." -ForegroundColor Cyan
        $beProc = Start-Process -FilePath $PhpExe `
            -ArgumentList "artisan", "serve", "--host=127.0.0.1", "--port=$BackendPort" `
            -WorkingDirectory $BackendDir `
            -PassThru
        $StartedProcesses += $beProc
    }

    if (Test-PortOpen -Port $FrontendPort) {
        Write-Host "[FE] Port $FrontendPort sudah aktif, menggunakan server yang berjalan." -ForegroundColor Green
    } else {
        Write-Host "[FE] Menjalankan Vite frontend di http://127.0.0.1:$FrontendPort ..." -ForegroundColor Cyan
        $env:VITE_PROXY_TARGET = "http://127.0.0.1:$BackendPort"
        $feProc = Start-Process -FilePath $NpmExe `
            -ArgumentList "run", "dev", "--", "--host", "--port", "$FrontendPort" `
            -WorkingDirectory $FrontendDir `
            -PassThru
        $StartedProcesses += $feProc
    }

    Write-Host "Menunggu backend & frontend siap..." -ForegroundColor Gray
    $deadline = (Get-Date).AddSeconds(30)
    while ((Get-Date) -lt $deadline) {
        if ((Test-PortOpen -Port $BackendPort) -and (Test-PortOpen -Port $FrontendPort)) {
            break
        }
        Start-Sleep -Milliseconds 500
    }

    if (-not (Test-PortOpen -Port $BackendPort)) {
        throw "Laravel backend gagal berjalan di port $BackendPort. Periksa terminal backend."
    }
    if (-not (Test-PortOpen -Port $FrontendPort)) {
        throw "Vite frontend gagal berjalan di port $FrontendPort. Periksa terminal frontend."
    }

    Write-Host ""
    Write-Host "Membuka tunnel ngrok ke http://127.0.0.1:$FrontendPort ..." -ForegroundColor Green
    Write-Host "Bagikan URL HTTPS (Forwarding) yang muncul di ngrok ke pengguna lain." -ForegroundColor Green
    Write-Host "Tekan Ctrl+C untuk menghentikan ngrok." -ForegroundColor Yellow
    Write-Host ""

    & $NgrokExe http $FrontendPort
} finally {
    foreach ($proc in $StartedProcesses) {
        if ($proc -and -not $proc.HasExited) {
            Write-Host "Menghentikan proses (PID $($proc.Id))..." -ForegroundColor Gray
            & taskkill.exe /PID $proc.Id /T /F *> $null
        }
    }
}
