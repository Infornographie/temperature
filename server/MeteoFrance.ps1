# Meteo-France : DPClim (historique consolide) complete par DPObs (temps reel, 24 h d'historique).

$MeteoApi = "https://public-api.meteofrance.fr/public"
$DPClimDelay = 7200      # DPClim refuse une date de fin trop recente
$DPObsHours = 6          # profondeur du complement temps reel
$MeteoToken = @{ value = $null; expires = 0 }

function Get-MeteoHeaders {
    if ((Get-UnixTime) -ge $MeteoToken.expires) {
        $response = Invoke-RestMethod -Uri "https://portail-api.meteofrance.fr/token" -Method Post `
            -Headers @{ Authorization = "Basic $($Global:Config.meteofrance_app_id)" } `
            -Body @{ grant_type = "client_credentials" }
        $MeteoToken.value = $response.access_token
        $MeteoToken.expires = (Get-UnixTime) + 3500
    }
    return @{ Authorization = "Bearer $($MeteoToken.value)" }
}

function Format-MeteoHour([int]$unix) {
    [DateTimeOffset]::FromUnixTimeSeconds($unix).UtcDateTime.ToString("yyyy-MM-ddTHH:00:00Z")
}

function ConvertTo-Number($text) {
    # Valeur absente -> $null, pour ne jamais confondre "pas de mesure" et zero.
    if ("$text".Trim() -eq "") { return $null }
    return [double]::Parse("$text".Replace(",", "."), [Globalization.CultureInfo]::InvariantCulture)
}

function ConvertFrom-DPClimCsv([string]$csv) {
    $points = @{}
    foreach ($row in ($csv | ConvertFrom-Csv -Delimiter ";")) {
        $hour = [DateTime]::ParseExact($row.DATE, "yyyyMMddHH", [Globalization.CultureInfo]::InvariantCulture)
        $timestamp = [DateTimeOffset]::new($hour, [TimeSpan]::Zero).ToUnixTimeSeconds()
        $points["$timestamp"] = [ordered]@{ t_ext = ConvertTo-Number $row.T; rr1 = ConvertTo-Number $row.RR1 }
    }
    return $points
}

function Get-DPClimPoints([int]$since) {
    $until = (Get-UnixTime) - $DPClimDelay
    if ($until -le $since) {
        Write-Log "[Meteo-France] historique deja a jour"
        return @{}
    }
    Write-Log "[Meteo-France] historique demande du $(Format-LocalTime $since) au $(Format-LocalTime $until)"
    $headers = Get-MeteoHeaders
    $query = "id-station=$($Global:Config.meteofrance_station_id)" +
        "&date-deb-periode=$(Format-MeteoHour $since)&date-fin-periode=$(Format-MeteoHour $until)"
    $order = Invoke-RestMethod -Uri "$MeteoApi/DPClim/v1/commande-station/horaire?$query" -Headers $headers
    $orderId = $order.elaboreProduitAvecDemandeResponse.return

    # Le fichier est prepare a la demande : on patiente jusqu'a 30 s.
    for ($attempt = 0; $attempt -lt 10; $attempt++) {
        Start-Sleep -Seconds 3
        try { $csv = Invoke-RestMethod -Uri "$MeteoApi/DPClim/v1/commande/fichier?id-cmde=$orderId" -Headers $headers }
        catch { Write-Log "[Meteo-France] fichier pas encore pret ($($_.Exception.Message))"; continue }
        if ($csv) {
            $points = ConvertFrom-DPClimCsv $csv
            Write-Log "[Meteo-France] $($points.Count) heure(s) d'historique recue(s)"
            return $points
        }
    }
    throw "Fichier DPClim jamais pret (commande $orderId)"
}

function Get-DPObsPoints {
    $points = @{}
    $lastHour = [Math]::Floor((Get-UnixTime) / 3600) * 3600
    for ($i = 0; $i -lt $DPObsHours; $i++) {
        $hour = Format-MeteoHour ($lastHour - $i * 3600)
        $query = "id_station=$($Global:Config.meteofrance_station_id)&date=$hour&format=json"
        try {
            $entry = @(Invoke-RestMethod -Uri "$MeteoApi/DPObs/v2/station/horaire?$query" -Headers (Get-MeteoHeaders))[0]
        } catch {
            Write-Log "[Meteo-France] pas de temps reel pour $hour ($($_.Exception.Message))"
            continue
        }
        if (-not $entry.t) { continue }
        $time = [DateTimeOffset]::Parse($entry.validity_time, [Globalization.CultureInfo]::InvariantCulture).ToUnixTimeSeconds()
        $points["$time"] = [ordered]@{ t_ext = [Math]::Round($entry.t - 273.15, 1); rr1 = $entry.rr1; provisional = $true }
    }
    Write-Log "[Meteo-France] $($points.Count) heure(s) de temps reel recue(s) sur $DPObsHours"
    return $points
}

function Update-MeteoFrance {
    Invoke-Exclusive {
        $points = Get-Points "meteofrance"
        $history = Get-DPClimPoints (Get-ResumeTime $points)
        $recent = Get-DPObsPoints
        $added = (Merge-Points $points $history) + (Merge-Points $points $recent)
        Save-Points "meteofrance" $points (@($history.Keys) + @($recent.Keys))
        Write-CollectReport "Meteo-France" $points $added 75
        return $added
    }
}
