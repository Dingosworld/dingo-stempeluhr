# Kleiner Webserver nur für diesen PC: zeigt Demo und Tests unter http://localhost:8377/tests/
$wurzel = (Resolve-Path "$PSScriptRoot\..").Path
$typen = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.py'='text/plain; charset=utf-8'; '.png'='image/png' }
$l = New-Object System.Net.HttpListener
$l.Prefixes.Add('http://localhost:8377/')
$l.Start()
Write-Host 'Bereit: http://localhost:8377/tests/demo.html'
while ($l.IsListening) {
  $c = $l.GetContext()
  try {
    $p = [IO.Path]::GetFullPath((Join-Path $wurzel ([Uri]::UnescapeDataString($c.Request.Url.AbsolutePath).TrimStart('/'))))
    if ($p.EndsWith('dingo_stempeluhr\icon.png')) { $p = $p.Replace('icon.png', 'brand\icon.png') }  # wie LOGO_URL in Home Assistant
    if ($p.StartsWith($wurzel + '\') -and (Test-Path -LiteralPath $p -PathType Leaf)) {
      $b = [IO.File]::ReadAllBytes($p)
      $t = $typen[[IO.Path]::GetExtension($p)]; if ($t) { $c.Response.ContentType = $t }
      $c.Response.Headers.Add('Cache-Control', 'no-store')
      $c.Response.OutputStream.Write($b, 0, $b.Length)
    } else { $c.Response.StatusCode = 404 }
  } catch {} finally { $c.Response.Close() }
}
