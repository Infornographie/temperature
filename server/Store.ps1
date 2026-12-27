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

function Get-ResumeTime([hashtable]$points) {
    # Le dernier point definitif est redemande : il pouvait etre incomplet lors de la collecte precedente.
    $last = $points.Keys | Where-Object { -not $points[$_].provisional } |
        ForEach-Object { [int]$_ } | Measure-Object -Maximum
    if ($last.Count -gt 0) { return [int]$last.Maximum }
    return [int][DateTimeOffset]::Parse($Global:Config.history_start, [Globalization.CultureInfo]::InvariantCulture).ToUnixTimeSeconds()
}
