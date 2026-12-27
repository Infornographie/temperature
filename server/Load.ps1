# Charge tout ce qui est commun au programme (start.ps1) et a la collecte automatique (collecte.ps1).

$CacheDir = Join-Path $Root "cache"

foreach ($name in "Files", "Log", "Config", "Lock", "Status", "Store", "Backup", "MeteoFrance", "Netatmo") {
    . "$PSScriptRoot\$name.ps1"
}

$Global:Config = Get-Config
