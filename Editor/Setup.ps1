$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$cmake = (Get-Command cmake.exe -ErrorAction SilentlyContinue).Source
if (!$cmake) {
    $vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
    if (Test-Path $vswhere) {
        $cmake = & $vswhere -latest -products '*' -find 'Common7\IDE\CommonExtensions\Microsoft\CMake\CMake\bin\cmake.exe' | Select-Object -First 1
    }
}
if (!$cmake) { throw 'CMake and Visual Studio C++ desktop tools are required.' }
if (!(Get-Command npm.cmd -ErrorAction SilentlyContinue)) { throw 'Node.js with npm is required.' }
Push-Location $root
try {
    & $cmake -S . -B build
    if ($LASTEXITCODE) { throw 'CMake configuration failed.' }
    & $cmake --build build --config Release --target nova nova_editor_host --parallel 3
    if ($LASTEXITCODE) { throw 'Nova compilation failed.' }
    Set-Location $PSScriptRoot
    npm.cmd ci --no-fund --no-audit
    if ($LASTEXITCODE) { throw 'Editor installation failed.' }
    & .\node_modules\.bin\electron.cmd --version
    if ($LASTEXITCODE) { throw 'Electron setup failed.' }
} finally {
    Pop-Location
}
