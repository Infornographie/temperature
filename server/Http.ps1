# Reponses HTTP et table des routes.

$WebDir = Join-Path $Root "web"
$RedirectUri = "$BaseUrl/auth/netatmo/callback"
$MimeTypes = @{ ".html" = "text/html"; ".css" = "text/css"; ".js" = "text/javascript" }

function Send-Bytes($response, [byte[]]$bytes, [string]$mimeType, [int]$status = 200) {
    $response.StatusCode = $status
    $response.ContentType = "$mimeType; charset=utf-8"
    $response.Headers["Cache-Control"] = "no-cache"
    $response.ContentLength64 = $bytes.Length
    $response.OutputStream.Write($bytes, 0, $bytes.Length)
    $response.OutputStream.Close()
}

function Send-Json($response, $value, [int]$status = 200) {
    $json = $value | ConvertTo-Json -Depth 10 -Compress
    Send-Bytes $response ([Text.Encoding]::UTF8.GetBytes($json)) "application/json" $status
}

function Send-Redirect($response, [string]$location) {
    $response.StatusCode = 302
    $response.RedirectLocation = $location
    $response.OutputStream.Close()
}

function Send-WebFile($response, [string]$urlPath) {
    if ($urlPath -eq "/") { $urlPath = "/index.html" }
    $file = [IO.Path]::GetFullPath((Join-Path $WebDir $urlPath))
    $mimeType = $MimeTypes[[IO.Path]::GetExtension($file)]
    if (-not $mimeType -or -not $file.StartsWith("$WebDir\") -or -not (Test-Path $file -PathType Leaf)) {
        return Send-Json $response @{ error = "Page introuvable" } 404
    }
    Send-Bytes $response ([IO.File]::ReadAllBytes($file)) $mimeType
}

function Invoke-Route($request, $response) {
    # Une autre page web ouverte dans le navigateur ne doit pas pouvoir piloter ce serveur.
    $origin = $request.Headers["Origin"]
    if ($origin -and $origin -ne $BaseUrl) { return Send-Json $response @{ error = "Origine refusee" } 403 }

    switch ("$($request.HttpMethod) $($request.Url.AbsolutePath)") {
        "GET /api/config" { Send-Json $response (Get-PublicConfig) }
        "POST /api/config" {
            $reader = New-Object IO.StreamReader($request.InputStream, [Text.Encoding]::UTF8)
            Update-Config ($reader.ReadToEnd() | ConvertFrom-Json)
            Send-Json $response (Get-PublicConfig)
        }
        "GET /auth/netatmo/start" { Send-Redirect $response (Get-NetatmoLoginUrl) }
        "GET /auth/netatmo/callback" {
            Complete-NetatmoLogin $request.QueryString["code"] $request.QueryString["state"]
            Send-Redirect $response $BaseUrl
        }
        "POST /api/refresh/netatmo" { Send-Json $response @{ new_points = Update-Netatmo } }
        "POST /api/refresh/meteofrance" { Send-Json $response @{ new_points = Update-MeteoFrance } }
        "POST /api/backup" {
            Sync-Backup
            Send-Json $response (Get-PublicConfig)
        }
        "GET /api/data/netatmo" { Send-Json $response @{ points = Get-Points "netatmo" } }
        "GET /api/data/meteofrance" { Send-Json $response @{ points = Get-Points "meteofrance" } }
        default { Send-WebFile $response $request.Url.AbsolutePath }
    }
}
