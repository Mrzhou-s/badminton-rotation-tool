$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $here
try {
    $compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
    if (-not (Test-Path -LiteralPath $compiler)) { $compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework/v4.0.30319/csc.exe' }
    $page = (Get-ChildItem -LiteralPath '../outputs' -Filter '*-1.1.html' | Select-Object -First 1).FullName
    $bundle = (Join-Path $here 'output\lan-build')
    $check = (Join-Path $here 'output\lan-test')
    New-Item -ItemType Directory -Path $bundle,$check -Force | Out-Null
    Copy-Item -LiteralPath 'tools/qr/nuget/lib/net40/QRCoder.dll' -Destination $bundle -Force
    Copy-Item -LiteralPath 'tools/qr/LICENSE.txt' -Destination "$bundle/QRCoder-LICENSE.txt" -Force
    $opt = @('/nologo','/platform:anycpu','/optimize+','/codepage:65001','/reference:System.Windows.Forms.dll','/reference:System.Drawing.dll')
    & $compiler @opt /target:winexe "/reference:$bundle\QRCoder.dll" "/resource:$page,app.html" "/out:$bundle\ShuttleLink.exe" "$here\lan\Panel.cs" "$here\lan\Serve.cs"
    if ($LASTEXITCODE -ne 0) { throw 'Window build failed' }
    Copy-Item -Path "$bundle\ShuttleLink.exe","$bundle\QRCoder.dll" -Destination $check -Force
    & $compiler @opt /target:exe "/reference:$check\ShuttleLink.exe" "/out:$check\Verify.exe" "$here\lan\Verify.cs"
    if ($LASTEXITCODE -ne 0) { throw 'Check build failed' }
} finally { Pop-Location }

