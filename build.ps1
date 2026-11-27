# Merge index.html + js/*.js into one offline HTML file.
# Usage: .\build.ps1 -Dest "..\三角背架單面牆模設計.html"
param([string]$Dest)
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$html = [System.IO.File]::ReadAllText((Join-Path $root 'index.html'), [System.Text.Encoding]::UTF8)
$pattern = '<script src="js/([\w]+)\.js"></script>'
$out = [regex]::Replace($html, $pattern, {
    param($m)
    $js = [System.IO.File]::ReadAllText((Join-Path $root ("js\" + $m.Groups[1].Value + ".js")), [System.Text.Encoding]::UTF8)
    "<script>`n" + $js.Replace('</script>', '<\/script>') + "`n</script>"
  })
if ($Dest) { $dest = [System.IO.Path]::GetFullPath((Join-Path $root $Dest)) } else { $dest = Join-Path (Split-Path -Parent $root) 'TriangleWallForm.html' }
[System.IO.File]::WriteAllText($dest, $out, (New-Object System.Text.UTF8Encoding($false)))
"built: $dest"
