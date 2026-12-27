#requires -Version 7
$ErrorActionPreference = 'Stop'
$exe = Resolve-Path "$PSScriptRoot\..\..\build\Release\nova.exe"
. "$PSScriptRoot\PrepareTheme.ps1"
$install = "$env:USERPROFILE\.vscode\extensions\nova-engine.nova-language-0.1.0"
if (Test-Path $install) {
    $item = Get-Item $install
    if ($item.LinkType -eq 'Junction' -and $item.Target -eq $PSScriptRoot) {
        Remove-Item -LiteralPath $install
    } elseif ($item.LinkType) { throw 'Beklenmeyen bağlantı.' }
}
New-Item -ItemType Directory -Path "$install\bin","$install\mocha" -Force | Out-Null
Copy-Item $exe -Destination "$install\bin" -Force
foreach ($entry in 'package.json','extension.js','intellisense.js','language.js','inspector.js','nova.svg','language-configuration.json','snippets','syntaxes') {
    Copy-Item "$PSScriptRoot\$entry" -Destination $install -Recurse -Force
}
Copy-Item "$dest\theme.json","$dest\LICENSE*" -Destination "$install\mocha" -Force
Copy-Item "$source\icons" -Destination "$install\mocha" -Recurse -Force
