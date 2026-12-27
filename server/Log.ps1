# Journal : affiche dans le terminal, et garde aussi dans un fichier pour la collecte automatique, sans fenetre.

$LogFile = @{ path = $null }
$LogLines = 2000

function Start-LogFile([string]$path) {
    # Une collecte ecrit une dizaine de lignes : on garde a peu pres la derniere semaine.
    if (Test-Path $path) { Write-Text $path ((Get-Content $path -Tail $LogLines -Encoding UTF8 | ForEach-Object { "$_`r`n" }) -join "") }
    $LogFile.path = $path
}

function Write-Log([string]$message) {
    $line = "[$(Get-Date -Format 'dd/MM HH:mm:ss')] $message"
    Write-Host $line
    if ($LogFile.path) { [IO.File]::AppendAllText($LogFile.path, "$line`r`n") }
}
