<#
  Suivi de temperature - serveur local. A lancer avec lancer.bat.
  Ouvre ensuite http://localhost:8080 si le navigateur ne s'ouvre pas seul.
#>
param([int]$Port = 8080, [switch]$NoBrowser)

$ErrorActionPreference = "Stop"
$Root = $PSScriptRoot
$BaseUrl = "http://localhost:$Port"

$CacheDir = Join-Path $Root "cache"
$NetatmoPath = Join-Path $CacheDir "netatmo.json"
$MeteoPath = Join-Path $CacheDir "meteofrance.json"
New-Item -ItemType Directory -Path $CacheDir -Force | Out-Null

function Write-Log([string]$message) { Write-Host "[$(Get-Date -Format 'HH:mm:ss')] $message" }

. "$Root\server\Config.ps1"
. "$Root\server\Store.ps1"
. "$Root\server\MeteoFrance.ps1"
. "$Root\server\Netatmo.ps1"
. "$Root\server\Http.ps1"

$Global:Config = Get-Config

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("$BaseUrl/")
$listener.Start()
Write-Log "Serveur demarre sur $BaseUrl"
if (-not $NoBrowser) { Start-Process $BaseUrl }

while ($listener.IsListening) {
    $context = $listener.GetContext()
    try {
        Invoke-Route $context.Request $context.Response
    } catch {
        Write-Log "ERREUR $($context.Request.Url.AbsolutePath) : $($_.Exception.Message)"
        try { Send-Json $context.Response @{ error = $_.Exception.Message } 500 } catch {}
    }
}
