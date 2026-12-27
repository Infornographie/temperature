<#
  Installe la tache Windows qui lance collecte.ps1 toutes les heures, ou la retire avec -Remove.
  Droits d'administrateur inutiles. A relancer si le dossier du programme change de place.
#>
param([switch]$Remove)

$ErrorActionPreference = "Stop"
$TaskName = "Temperature - collecte"

if ($Remove) {
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
    return Write-Host "Tache '$TaskName' retiree."
}

# conhost --headless evite qu'une fenetre s'ouvre toutes les heures.
$powershell = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
$action = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\conhost.exe" `
    -Argument "--headless `"$powershell`" -NoProfile -ExecutionPolicy Bypass -File `"$PSScriptRoot\collecte.ps1`""

# A la minute 23, le releve Meteo-France de l'heure est publie, et Netatmo est moins sollicite qu'aux minutes rondes.
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).Date.AddMinutes(23) -RepetitionInterval (New-TimeSpan -Hours 1)

# PC eteint ou en veille : le passage manque est rattrape au retour.
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -RunOnlyIfNetworkAvailable -MultipleInstances IgnoreNew `
    -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 10)

Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Force `
    -Description "Collecte les mesures de temperature et les sauvegarde, toutes les heures." | Out-Null
Write-Host "Tache '$TaskName' installee, prochain passage : $((Get-ScheduledTaskInfo $TaskName).NextRunTime)"
