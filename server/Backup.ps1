# Sauvegarde dans un dossier synchronise (Dropbox par defaut). Le format est decrit dans docs/SAUVEGARDE.md.
# Export et import sont la meme operation : chaque mois est fusionne, puis ecrit des deux cotes.
# Rien n'est jamais supprime, et aucun autre dossier de Dropbox n'est lu ni parcouru.

function Get-DropboxDir {
    foreach ($base in $env:LOCALAPPDATA, $env:APPDATA) {
        $info = Join-Path $base "Dropbox\info.json"
        if (-not (Test-Path $info)) { continue }
        $accounts = Read-JsonFile $info
        foreach ($account in $accounts.personal, $accounts.business) { if ($account.path) { return $account.path } }
    }
}

function Get-BackupDir {
    if ($Global:Config.backup_dir) { return $Global:Config.backup_dir }
    $dropbox = Get-DropboxDir
    if ($dropbox) { return Join-Path $dropbox "Temperature" }
}

function Sync-MonthFile([string]$local, [string]$backup) {
    # Renvoie le nombre de points que la sauvegarde a rendus au PC.
    $hasLocal = Test-Path $local
    if (-not (Test-Path $backup)) {
        Write-Text $backup (Read-Text $local)
        return 0
    }
    $backupText = Read-Text $backup
    if ($hasLocal -and (Read-Text $local) -ceq $backupText) { return 0 }

    $points = if ($hasLocal) { Read-MonthFile $local } else { @{} }
    $before = $points.Count
    $merged = Read-MonthFile $backup
    [void](Merge-Points $merged $points)       # a egalite, la mesure du PC est la plus recente
    Write-MonthFile $local $merged
    Write-Text $backup (Read-Text $local)
    return $merged.Count - $before
}

function Save-MonthlyArchive([string]$backupDir) {
    # Une copie figee par mois, pour revenir en arriere si un bug abimait les mesures.
    $archive = Join-Path $backupDir "archives\$(Get-Date -Format 'yyyy-MM').zip"
    if (Test-Path $archive) { return }
    [void][IO.Directory]::CreateDirectory((Split-Path $archive))
    Invoke-FileAction { Compress-Archive -Path (Join-Path $backupDir "mesures") -DestinationPath $archive -Force -ErrorAction Stop }
    Write-Log "[Sauvegarde] archive du mois creee"
}

function Export-Home([string]$backupDir) {
    # Ce qu'il faut a l'appli mobile pour nommer le logement et calculer le jour et la nuit. Aucune cle.
    $config = $Global:Config
    $text = [ordered]@{
        format = $BackupFormat; home_name = $config.home_name
        latitude = [double]$config.latitude; longitude = [double]$config.longitude
    } | ConvertTo-Json -Compress
    $path = Join-Path $backupDir "logement.json"
    if (-not (Test-Path $path) -or (Read-Text $path) -cne $text) { Write-Text $path $text }
}

function Sync-Sources([string]$backupDir) {
    $restored = 0
    foreach ($source in $Sources) {
        $localDir = Join-Path $CacheDir $source
        $remoteDir = Join-Path $backupDir "mesures\$source"
        $months = @(Get-MonthFiles $localDir) + @(Get-MonthFiles $remoteDir) | ForEach-Object { $_.Name } | Sort-Object -Unique
        foreach ($month in $months) { $restored += Sync-MonthFile (Join-Path $localDir $month) (Join-Path $remoteDir $month) }
    }
    return $restored
}

function Sync-Backup {
    # Un echec est signale sans jamais bloquer la collecte : la synchronisation suivante rattrapera.
    try {
        Invoke-Exclusive {
            $backupDir = Get-BackupDir
            if (-not $backupDir) {
                Set-Status "sauvegarde" "Dropbox introuvable"
                return Write-Log "[Sauvegarde] Dropbox introuvable : renseigne un dossier dans la configuration"
            }
            # Un dossier choisi n'est jamais cree : s'il manque, Dropbox ne le synchronise pas sur ce PC, et le
            # recreer ferait un doublon en conflit.
            if ($Global:Config.backup_dir -and -not [IO.Directory]::Exists($backupDir)) {
                Set-Status "sauvegarde" "dossier introuvable"
                return Write-Log "ERREUR [Sauvegarde] dossier introuvable sur ce PC : $backupDir"
            }
            $restored = Sync-Sources $backupDir
            if (Test-Path (Join-Path $backupDir "mesures")) { Save-MonthlyArchive $backupDir }
            Export-Home $backupDir
            Set-Status "sauvegarde" $StatusOk
            Write-Log "[Sauvegarde] a jour dans $backupDir$(if ($restored) { ", $restored mesure(s) restauree(s)" })"
        }
    } catch {
        Write-Log "ERREUR [Sauvegarde] $($_.Exception.Message)"
        Set-Status "sauvegarde" $StatusFailed
    }
}
