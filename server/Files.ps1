# Lecture et ecriture de fichiers. Tout est ecrit a cote puis renomme : une coupure ne laisse jamais
# un fichier a moitie ecrit. Le nom "~...tmp" est ignore par Dropbox, qui ne voit donc que le resultat.

function Invoke-FileAction([scriptblock]$action) {
    # Dropbox verrouille un instant les fichiers qu'il envoie : on reessaie pendant 5 secondes avant d'abandonner.
    for ($attempt = 1; ; $attempt++) {
        try { return & $action } catch {
            $cause = $_.Exception.GetBaseException()
            $missing = $cause -is [IO.FileNotFoundException] -or $cause -is [IO.DirectoryNotFoundException]
            $locked = -not $missing -and ($cause -is [IO.IOException] -or $cause -is [UnauthorizedAccessException])
            if (-not $locked -or $attempt -ge 20) { throw }
            Start-Sleep -Milliseconds 250
        }
    }
}

function Read-Text([string]$path) { Invoke-FileAction { [IO.File]::ReadAllText($path) } }

function Write-Text([string]$path, [string]$text) {
    $folder = Split-Path $path
    [void][IO.Directory]::CreateDirectory($folder)
    $temp = Join-Path $folder "~$(Split-Path $path -Leaf).tmp"
    Invoke-FileAction { [IO.File]::WriteAllText($temp, $text) }      # UTF-8 sans BOM, lisible par toutes les plateformes
    Invoke-FileAction {
        # Replace echange les deux fichiers d'un coup : un lecteur voit l'ancien ou le nouveau, jamais un vide.
        if ([IO.File]::Exists($path)) { [IO.File]::Replace($temp, $path, [NullString]::Value) }
        else { [IO.File]::Move($temp, $path) }
    }
}

function Read-JsonFile([string]$path) {
    try { Read-Text $path | ConvertFrom-Json } catch { throw "$path est illisible : $($_.Exception.Message)" }
}

function Write-JsonFile([string]$path, $value) {
    Write-Text $path ($value | ConvertTo-Json -Depth 10 -Compress)
}
