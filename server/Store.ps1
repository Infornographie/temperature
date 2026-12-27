# Stockage des mesures : un dossier par source, un fichier par mois (UTC), nomme 2026-12.json :
#   { "format": 1, "points": { "<timestamp unix>": { ...champs... } } }
# Un point "provisional" sera remplace par sa version definitive des qu'elle existe.
# La sauvegarde utilise les memes fichiers (voir docs/SAUVEGARDE.md).

$Sources = "netatmo", "meteofrance"
$BackupFormat = 1

function Get-UnixTime { [int][DateTimeOffset]::UtcNow.ToUnixTimeSeconds() }

function Get-MonthFiles([string]$folder) {
    if (Test-Path $folder) { Get-ChildItem $folder -File | Where-Object { $_.Name -match '^\d{4}-\d{2}\.json$' } }
}

function Read-MonthFile([string]$path) {
    $points = @{}
    foreach ($property in (Read-JsonFile $path).points.PSObject.Properties) { $points[$property.Name] = $property.Value }
    return $points
}

function Write-MonthFile([string]$path, [hashtable]$points) {
    # Cles triees : deux fichiers de meme contenu sont identiques, et restent lisibles.
    $sorted = [ordered]@{}
    foreach ($key in ($points.Keys | Sort-Object)) { $sorted[$key] = $points[$key] }
    Write-JsonFile $path ([ordered]@{ format = $BackupFormat; points = $sorted })
}

function Get-MonthName([string]$timestamp) {
    [DateTimeOffset]::FromUnixTimeSeconds([long]$timestamp).UtcDateTime.ToString("yyyy-MM")
}

function Get-Points([string]$source) {
    $points = @{}
    foreach ($file in (Get-MonthFiles (Join-Path $CacheDir $source))) { $points += Read-MonthFile $file.FullName }
    return $points
}

function Save-Points([string]$source, [hashtable]$points, $changedKeys) {
    # Seuls les mois touches par la collecte sont reecrits.
    $changed = @($changedKeys | ForEach-Object { Get-MonthName $_ } | Sort-Object -Unique)
    if ($changed.Count -eq 0) { return }
    $months = $points.Keys | Group-Object { Get-MonthName $_ } | Where-Object { $changed -contains $_.Name }
    foreach ($month in $months) {
        $selection = @{}
        foreach ($key in $month.Group) { $selection[$key] = $points[$key] }
        Write-MonthFile (Join-Path $CacheDir "$source\$($month.Name).json") $selection
    }
}

function Merge-Points([hashtable]$points, [hashtable]$newPoints) {
    # Renvoie le nombre de points reellement ajoutes. Un point provisoire n'ecrase jamais un definitif.
    $added = 0
    foreach ($key in $newPoints.Keys) {
        $exists = $points.ContainsKey($key)
        if ($exists -and $newPoints[$key].provisional -and -not $points[$key].provisional) { continue }
        if (-not $exists) { $added++ }
        $points[$key] = $newPoints[$key]
    }
    return $added
}

function Format-LocalTime([int]$unix) {
    [DateTimeOffset]::FromUnixTimeSeconds($unix).ToLocalTime().ToString("dd/MM/yyyy HH:mm")
}

function Write-CollectReport([string]$source, [hashtable]$points, [int]$added, [int]$maxGapMinutes) {
    # Bilan affiche dans le terminal : nouveautes, dernier releve et trous dans l'historique.
    $times = @($points.Keys | ForEach-Object { [int]$_ } | Sort-Object)
    if ($times.Count -eq 0) { return Write-Log "[$source] aucune mesure en stock" }
    Write-Log "[$source] $added nouveau(x) point(s), $($times.Count) en stock, dernier releve : $(Format-LocalTime $times[-1])"
    $gaps = 0
    for ($i = 1; $i -lt $times.Count; $i++) {
        $minutes = ($times[$i] - $times[$i - 1]) / 60
        if ($minutes -le $maxGapMinutes) { continue }
        $gaps++
        Write-Log "[$source] trou de $minutes min entre $(Format-LocalTime $times[$i - 1]) et $(Format-LocalTime $times[$i])"
    }
    if ($gaps -eq 0) { Write-Log "[$source] aucun trou de plus de $maxGapMinutes min" }
}

function Get-ResumeTime([hashtable]$points) {
    # Le dernier point definitif est redemande : il pouvait etre incomplet lors de la collecte precedente.
    $last = $points.Keys | Where-Object { -not $points[$_].provisional } |
        ForEach-Object { [int]$_ } | Measure-Object -Maximum
    if ($last.Count -gt 0) { return [int]$last.Maximum }
    return [int][DateTimeOffset]::Parse($Global:Config.history_start, [Globalization.CultureInfo]::InvariantCulture).ToUnixTimeSeconds()
}
