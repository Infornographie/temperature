# Stockage local des mesures : { "points": { "<timestamp unix>": { ...champs... } } }
# Un point "provisional" sera remplace par sa version definitive des qu'elle existe.

function Get-UnixTime { [int][DateTimeOffset]::UtcNow.ToUnixTimeSeconds() }

function Get-Points([string]$path) {
    $points = @{}
    if (Test-Path $path) {
        foreach ($property in (Read-JsonFile $path).points.PSObject.Properties) {
            $points[$property.Name] = $property.Value
        }
    }
    return $points
}

function Save-Points([string]$path, [hashtable]$points) {
    Write-JsonFile $path @{ points = $points }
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
