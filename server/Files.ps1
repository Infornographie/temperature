# Lecture et ecriture de fichiers. Tout est ecrit a cote puis renomme : une coupure ne laisse jamais
# un fichier a moitie ecrit. Le nom "~...tmp" est ignore par Dropbox, qui ne voit donc que le resultat.

function Read-Text([string]$path) { [IO.File]::ReadAllText($path) }

function Write-Text([string]$path, [string]$text) {
    $folder = Split-Path $path
    [void][IO.Directory]::CreateDirectory($folder)
    $temp = Join-Path $folder "~$(Split-Path $path -Leaf).tmp"
    [IO.File]::WriteAllText($temp, $text)      # UTF-8 sans BOM, lisible par toutes les plateformes
    Move-Item -LiteralPath $temp -Destination $path -Force
}

function Read-JsonFile([string]$path) {
    try { Read-Text $path | ConvertFrom-Json } catch { throw "$path est illisible : $($_.Exception.Message)" }
}

function Write-JsonFile([string]$path, $value) {
    Write-Text $path ($value | ConvertTo-Json -Depth 10 -Compress)
}
