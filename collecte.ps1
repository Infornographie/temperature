<#
  Collecte et sauvegarde sans fenetre ni navigateur, lancees toutes les heures par la tache Windows
  (voir tache.ps1). Le detail est dans cache\collecte.log.
#>
$ErrorActionPreference = "Stop"
$Root = $PSScriptRoot

. "$Root\server\Load.ps1"

Start-LogFile (Join-Path $CacheDir "collecte.log")

$result = $StatusOk
foreach ($update in "Update-Netatmo", "Update-MeteoFrance") {
    # Une source en panne n'empeche pas l'autre d'avancer. L'heure suivante rattrapera le retard.
    try { [void](& $update) } catch {
        $result = $StatusFailed
        Write-Log "ERREUR $update : $($_.Exception.Message)"
    }
}
Set-Status "collecte" $result
Sync-Backup
