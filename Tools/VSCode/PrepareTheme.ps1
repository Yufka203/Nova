$ErrorActionPreference = 'Stop'
$base = (code --locate-extension thang-nm.catppuccin-perfect-icons | Select-Object -Last 1)
if (!$base) { throw 'Catppuccin Perfect Icons bulunamadı.' }
$source = Join-Path $base 'themes\mocha'
$dest = Join-Path $PSScriptRoot 'mocha'
New-Item -ItemType Directory -Path $dest -Force | Out-Null
Copy-Item "$base\LICENSE*" -Destination $dest
$theme = Get-Content "$source\theme.json" -Raw -Encoding utf8 | ConvertFrom-Json -AsHashtable
$theme.iconDefinitions['nova_engine'] = @{iconPath='../nova.svg'}
$theme.fileExtensions['nova'] = 'nova_engine'
$theme.languageIds['nova'] = 'nova_engine'
$theme | ConvertTo-Json -Depth 10 -Compress | Set-Content "$dest\theme.json" -Encoding utf8
