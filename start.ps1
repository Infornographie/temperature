<#
  Analyseur de température - serveur local
  Double-clique (ou clic droit > Executer avec PowerShell) pour lancer.
  Ouvre ensuite http://localhost:8080 si le navigateur ne s'ouvre pas seul.
#>

$ErrorActionPreference = "Stop"
$Root = $PSScriptRoot
$ConfigPath = Join-Path $Root "config.json"
$CacheDir = Join-Path $Root "cache"
$PortNumber = 8080
$BaseUrl = "http://localhost:$PortNumber"

if (-not (Test-Path $CacheDir)) { New-Item -ItemType Directory -Path $CacheDir | Out-Null }
$NetatmoCachePath = Join-Path $CacheDir "netatmo.json"
$MeteoCachePath = Join-Path $CacheDir "meteofrance.json"

# ---------- Config ----------
function Get-DefaultConfig {
    [PSCustomObject]@{
        meteofrance_app_id     = ""
        meteofrance_station_id = "69123002"
        netatmo_client_id      = ""
        netatmo_client_secret  = ""
        netatmo_redirect_uri   = "$BaseUrl/auth/netatmo/callback"
        netatmo_access_token   = ""
        netatmo_refresh_token  = ""
        netatmo_token_expires  = 0
        netatmo_device_id      = ""
        netatmo_module_id      = ""
    }
}

function Get-Config {
    if (Test-Path $ConfigPath) {
        return Get-Content $ConfigPath -Raw | ConvertFrom-Json
    }
    $cfg = Get-DefaultConfig
    Save-Config $cfg
    return $cfg
}

function Save-Config($cfg) {
    $cfg | ConvertTo-Json -Depth 10 | Set-Content $ConfigPath -Encoding UTF8
}

$Global:Config = Get-Config
$Global:MFToken = $null
$Global:MFTokenExpires = 0

function Get-UnixTime {
    [int][DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
}

function Write-Log($msg) {
    Write-Host "[$((Get-Date).ToString('HH:mm:ss'))] $msg"
}

# ---------- Cache helpers ----------
# Cache format: { "points": { "<timestamp>": { ...fields... }, ... }, "last_update": <unix> }
function Get-Cache($path) {
    if (Test-Path $path) {
        $raw = Get-Content $path -Raw
        if ($raw.Trim().Length -gt 0) {
            $parsed = $raw | ConvertFrom-Json
            # Quel que soit ce que ConvertFrom-Json a produit pour .points (objet ou dictionnaire
            # selon les cas), on le convertit systematiquement en Hashtable propre ici, une fois
            # pour toutes, pour que TOUT le reste du script n'ait plus jamais a deviner la forme.
            $points = @{}
            if ($parsed.points) {
                if ($parsed.points -is [System.Collections.IDictionary]) {
                    foreach ($k in $parsed.points.Keys) { $points["$k"] = $parsed.points[$k] }
                } else {
                    $parsed.points.PSObject.Properties | ForEach-Object { $points[$_.Name] = $_.Value }
                }
            }
            $lastUpdate = if ($parsed.last_update) { $parsed.last_update } else { 0 }
            return [PSCustomObject]@{ points = $points; last_update = $lastUpdate }
        }
    }
    return [PSCustomObject]@{ points = @{}; last_update = 0 }
}

function Save-Cache($path, $cache) {
    $cache | ConvertTo-Json -Depth 10 -Compress | Set-Content $path -Encoding UTF8
}

function Merge-Points($cache, $newPointsHashtable) {
    # A ce stade .points est TOUJOURS un Hashtable (garanti par Get-Cache) : simple fusion directe.
    foreach ($k in $newPointsHashtable.Keys) { $cache.points["$k"] = $newPointsHashtable[$k] }
    return $cache
}

# ---------- Meteo-France ----------
function Get-MeteoFranceToken {
    if ($Global:MFToken -and (Get-UnixTime) -lt $Global:MFTokenExpires) { return $Global:MFToken }
    $resp = Invoke-RestMethod -Uri "https://portail-api.meteofrance.fr/token" -Method Post `
        -Headers @{ Authorization = "Basic $($Global:Config.meteofrance_app_id)" } `
        -Body @{ grant_type = "client_credentials" }
    $Global:MFToken = $resp.access_token
    $Global:MFTokenExpires = (Get-UnixTime) + 3500
    return $Global:MFToken
}

function Get-MeteoFranceRecentViaDPObs([int]$sinceUnix) {
    # DPClim a un delai de consolidation (~1-2h). Pour combler ce delai, on interroge
    # DPObs (temps reel) heure par heure entre le dernier point connu et maintenant.
    $token = Get-MeteoFranceToken
    $station = $Global:Config.meteofrance_station_id
    $endUnix = Get-UnixTime
    $points = @{}
    $cursor = [Math]::Floor($sinceUnix / 3600) * 3600  # cale sur l'heure ronde
    $calls = 0
    while ($cursor -lt $endUnix -and $calls -lt 8) {
        $calls++
        $dateParam = ([DateTimeOffset]::FromUnixTimeSeconds($cursor)).UtcDateTime.ToString("yyyy-MM-ddTHH:mm:ssZ")
        try {
            $resp = Invoke-RestMethod -Uri "https://public-api.meteofrance.fr/public/DPObs/v2/station/horaire?id_station=$station&date=$dateParam&format=json" -Headers @{ Authorization = "Bearer $token" }
            $entry = if ($resp -is [System.Array]) { $resp[0] } else { $resp }
            if ($entry -and $entry.t -and $entry.validity_time) {
                $dt = [DateTime]::Parse($entry.validity_time, [System.Globalization.CultureInfo]::InvariantCulture, [System.Globalization.DateTimeStyles]::RoundtripKind)
                $ts = [int][DateTimeOffset]::new($dt.ToUniversalTime(), [TimeSpan]::Zero).ToUnixTimeSeconds()
                if ($ts -ge $sinceUnix) {
                    $tCelsius = [Math]::Round([double]$entry.t - 273.15, 1)
                    $points["$ts"] = @{ t_ext = $tCelsius; rr1 = 0 }
                    Write-Log "DEBUG [MeteoFrance/DPObs] point recupere pour $dateParam -> $tCelsius C"
                }
            }
        } catch {
            Write-Log "DEBUG [MeteoFrance/DPObs] rien pour $dateParam ($($_.Exception.Message))"
        }
        $cursor += 3600
    }
    return $points
}

function Get-MeteoFranceSince([int]$sinceUnix) {
    $token = Get-MeteoFranceToken
    $station = $Global:Config.meteofrance_station_id
    $startDate = ([DateTimeOffset]::FromUnixTimeSeconds($sinceUnix)).UtcDateTime.ToString("yyyy-MM-ddTHH:00:00Z")
    # DPClim n'accepte pas une date de fin future : on plafonne a "maintenant - 2h" par securite
    $endUnix = (Get-UnixTime) - 7200
    Write-Log "DEBUG [MeteoFrance] since=$sinceUnix ($startDate) endUnix=$endUnix"
    if ($endUnix -le $sinceUnix) { Write-Log "DEBUG [MeteoFrance] fenetre vide, rien a demander"; return @{} }
    $endDate = ([DateTimeOffset]::FromUnixTimeSeconds($endUnix)).UtcDateTime.ToString("yyyy-MM-ddTHH:00:00Z")

    $cmdUrl = "https://public-api.meteofrance.fr/public/DPClim/v1/commande-station/horaire?id-station=$station&date-deb-periode=$startDate&date-fin-periode=$endDate"
    Write-Log "DEBUG [MeteoFrance] commande: $cmdUrl"
    $cmdResp = Invoke-RestMethod -Uri $cmdUrl -Headers @{ Authorization = "Bearer $token" }
    Write-Log "DEBUG [MeteoFrance] reponse commande: $($cmdResp | ConvertTo-Json -Depth 5 -Compress)"
    $idCmde = $cmdResp.elaboreProduitAvecDemandeResponse.return

    $csv = $null
    for ($i = 0; $i -lt 10; $i++) {
        Start-Sleep -Seconds 3
        try {
            $csv = Invoke-RestMethod -Uri "https://public-api.meteofrance.fr/public/DPClim/v1/commande/fichier?id-cmde=$idCmde" -Headers @{ Authorization = "Bearer $token" }
            if ($csv) { break }
        } catch {
            Write-Log "DEBUG [MeteoFrance] tentative $i fichier pas pret: $($_.Exception.Message)"
            continue
        }
    }
    if (-not $csv) { throw "Fichier DPClim jamais pret (id-cmde $idCmde)" }
    Write-Log "DEBUG [MeteoFrance] CSV recu, longueur=$($csv.Length) caracteres, debut: $($csv.Substring(0, [Math]::Min(200,$csv.Length)))"

    $lines = $csv -split "`n" | Where-Object { $_.Trim().Length -gt 0 }
    $header = $lines[0] -split ";"
    $points = @{}
    for ($i = 1; $i -lt $lines.Count; $i++) {
        $cols = $lines[$i] -split ";"
        $row = @{}
        for ($j = 0; $j -lt $header.Count; $j++) { $row[$header[$j]] = $cols[$j] }
        # DATE format: AAAAMMJJHH -> timestamp unix (UTC)
        $d = $row["DATE"]
        if ($d -match '^\d{10}$') {
            $dt = [DateTime]::ParseExact($d, "yyyyMMddHH", $null)
            $ts = [int][DateTimeOffset]::new($dt, [TimeSpan]::Zero).ToUnixTimeSeconds()
            $points["$ts"] = @{
                t_ext = ($row["T"] -replace ",", ".")
                rr1   = ($row["RR1"] -replace ",", ".")
            }
        }
    }
    Write-Log "DEBUG [MeteoFrance] $($points.Count) points parses sur $($lines.Count - 1) lignes"
    return $points
}

# ---------- Netatmo ----------
function Get-NetatmoAuthUrl {
    $cfg = $Global:Config
    $state = [guid]::NewGuid().ToString("N")
    $scope = "read_thermostat"
    $encRedirect = [Uri]::EscapeDataString($cfg.netatmo_redirect_uri)
    return "https://api.netatmo.com/oauth2/authorize?client_id=$($cfg.netatmo_client_id)&redirect_uri=$encRedirect&scope=$scope&state=$state"
}

function Invoke-NetatmoTokenExchange([string]$code) {
    $cfg = $Global:Config
    $resp = Invoke-RestMethod -Uri "https://api.netatmo.com/oauth2/token" -Method Post -Body @{
        grant_type    = "authorization_code"
        client_id     = $cfg.netatmo_client_id
        client_secret = $cfg.netatmo_client_secret
        code          = $code
        redirect_uri  = $cfg.netatmo_redirect_uri
        scope         = "read_thermostat"
    }
    $cfg.netatmo_access_token = $resp.access_token
    $cfg.netatmo_refresh_token = $resp.refresh_token
    $cfg.netatmo_token_expires = (Get-UnixTime) + $resp.expires_in
    Save-Config $cfg
    $Global:Config = $cfg
}

function Get-NetatmoToken {
    $cfg = $Global:Config
    if ((Get-UnixTime) -lt ($cfg.netatmo_token_expires - 60)) { return $cfg.netatmo_access_token }
    if (-not $cfg.netatmo_refresh_token) { throw "Netatmo non connecte. Passe par /auth/netatmo/start d'abord." }
    $resp = Invoke-RestMethod -Uri "https://api.netatmo.com/oauth2/token" -Method Post -Body @{
        grant_type    = "refresh_token"
        refresh_token = $cfg.netatmo_refresh_token
        client_id     = $cfg.netatmo_client_id
        client_secret = $cfg.netatmo_client_secret
    }
    $cfg.netatmo_access_token = $resp.access_token
    $cfg.netatmo_refresh_token = $resp.refresh_token
    $cfg.netatmo_token_expires = (Get-UnixTime) + $resp.expires_in
    Save-Config $cfg
    $Global:Config = $cfg
    return $cfg.netatmo_access_token
}

function Initialize-NetatmoDevice {
    $cfg = $Global:Config
    if ($cfg.netatmo_device_id -and $cfg.netatmo_module_id) { return }
    $token = Get-NetatmoToken
    $resp = Invoke-RestMethod -Uri "https://api.netatmo.com/api/getthermostatsdata" -Headers @{ Authorization = "Bearer $token" }
    $device = $resp.body.devices[0]
    $module = $device.modules[0]
    $cfg.netatmo_device_id = $device."_id"
    $cfg.netatmo_module_id = $module."_id"
    Save-Config $cfg
    $Global:Config = $cfg
}

function Get-NetatmoRecentFine([int]$sinceUnix) {
    # Complement a grain fin (scale=max) sur une petite fenetre recente seulement,
    # pour voir si des mesures plus recentes que le pas 30min sont deja disponibles.
    # Sans risque d'ecrasement : les timestamps "max" ne collisionnent quasiment jamais
    # avec les timestamps 30min deja en cache (cle differente = simple ajout).
    Initialize-NetatmoDevice
    $cfg = $Global:Config
    $token = Get-NetatmoToken
    $endUnix = Get-UnixTime
    if ($endUnix -le $sinceUnix) { return @{} }
    $points = @{}
    try {
        $resp = Invoke-RestMethod -Uri "https://api.netatmo.com/api/getmeasure" -Headers @{ Authorization = "Bearer $token" } -Body @{
            device_id  = $cfg.netatmo_device_id
            module_id  = $cfg.netatmo_module_id
            scale      = "max"
            type       = "temperature,sp_temperature,boileron,boileroff"
            date_begin = $sinceUnix
            date_end   = $endUnix
            limit      = 1024
            optimize   = "false"
            real_time  = "true"
        }
        $entries = @()
        if ($resp.body -is [System.Collections.IDictionary]) {
            foreach ($key in $resp.body.Keys) { $entries += [PSCustomObject]@{ Name = [string]$key; Value = $resp.body[$key] } }
        } elseif ($resp.body -is [System.Array]) {
            foreach ($item in $resp.body) {
                # forme possible : {"beg_time":..,"value":[[...]]} - ignore si pas reconnue
            }
        } else {
            $entries = @($resp.body.PSObject.Properties)
        }
        foreach ($prop in $entries) {
            if ($prop.Name -notmatch '^\d+$') { continue }
            $val = $prop.Value
            $points[$prop.Name] = @{ t_int = $val[0]; sp_temp = $val[1]; boiler_on = $val[2]; boiler_off = $val[3] }
        }
        Write-Log "DEBUG [Netatmo/fin] $($points.Count) point(s) recuperes en scale=max sur la fenetre recente"
    } catch {
        Write-Log "DEBUG [Netatmo/fin] echec: $($_.Exception.Message)"
    }
    return $points
}

function Get-NetatmoSince([int]$sinceUnix) {
    Initialize-NetatmoDevice
    $cfg = $Global:Config
    $endUnix = Get-UnixTime
    Write-Log "DEBUG [Netatmo] device_id=$($cfg.netatmo_device_id) module_id=$($cfg.netatmo_module_id) since=$sinceUnix end=$endUnix"
    if ($endUnix -le $sinceUnix) { Write-Log "DEBUG [Netatmo] fenetre vide"; return @{} }

    $points = @{}
    $cursor = $sinceUnix
    $safety = 0
    while ($cursor -lt $endUnix -and $safety -lt 200) {
        $safety++
        $token = Get-NetatmoToken
        $resp = Invoke-RestMethod -Uri "https://api.netatmo.com/api/getmeasure" -Headers @{ Authorization = "Bearer $token" } -Body @{
            device_id  = $cfg.netatmo_device_id
            module_id  = $cfg.netatmo_module_id
            scale      = "30min"
            type       = "temperature,sp_temperature,boileron,boileroff"
            date_begin = $cursor
            date_end   = $endUnix
            limit      = 1024
            optimize   = "false"
            real_time  = "true"
        }
        # Selon la taille/forme de la reponse, PowerShell peut deserialiser le JSON
        # soit en PSCustomObject (proprietes via .PSObject.Properties), soit en
        # IDictionary/Hashtable (cles via .Keys) -> on gere les deux explicitement
        # plutot que de supposer l'un ou l'autre.
        $entries = @()
        if ($resp.body -is [System.Collections.IDictionary]) {
            foreach ($key in $resp.body.Keys) {
                $entries += [PSCustomObject]@{ Name = [string]$key; Value = $resp.body[$key] }
            }
        } elseif ($resp.body -is [System.Array]) {
            Write-Log "DEBUG [Netatmo] body est un tableau, contenu brut: $($resp.body | ConvertTo-Json -Depth 8 -Compress)"
        } else {
            $entries = @($resp.body.PSObject.Properties)
        }
        $count = $entries.Count
        Write-Log "DEBUG [Netatmo] page depuis $cursor : $count entrees"
        if ($count -gt 0) {
            $sampleNames = ($entries | Select-Object -First 10 | ForEach-Object { $_.Name }) -join ', '
            Write-Log "DEBUG [Netatmo] noms bruts recus: $sampleNames"
        }
        if ($count -eq 0) { break }

        $maxTs = $cursor
        foreach ($prop in $entries) {
            if ($prop.Name -notmatch '^\d+$') { continue }
            $ts = [int]$prop.Name
            $val = $prop.Value
            $points["$ts"] = @{
                t_int      = $val[0]
                sp_temp    = $val[1]
                boiler_on  = $val[2]
                boiler_off = $val[3]
            }
            if ($ts -gt $maxTs) { $maxTs = $ts }
        }

        if ($count -lt 1024) { break }          # derniere page (pas pleine)
        if ($maxTs -le $cursor) { break }        # garde-fou anti boucle infinie
        $cursor = $maxTs + 1
    }
    Write-Log "DEBUG [Netatmo] $($points.Count) points parses au total ($safety page(s))"
    return $points
}

function Write-GapReport($cache, [string]$label, [int]$thresholdMin) {
    try {
        if (-not $cache.points) { return }
        $keys = @()
        if ($cache.points -is [System.Collections.IDictionary]) {
            $keys = @($cache.points.Keys | ForEach-Object { [long]$_ } | Sort-Object)
        } else {
            $keys = @($cache.points.PSObject.Properties | ForEach-Object { [long]$_.Name } | Sort-Object)
        }
        if ($keys.Count -lt 2) { return }
        $gapsFound = 0
        for ($i = 1; $i -lt $keys.Count; $i++) {
            $diffMin = [int](($keys[$i] - $keys[$i-1]) / 60)
            if ($diffMin -gt $thresholdMin) {
                $gapsFound++
                $from = [DateTimeOffset]::FromUnixTimeSeconds($keys[$i-1]).ToLocalTime().ToString("dd/MM HH:mm")
                $to = [DateTimeOffset]::FromUnixTimeSeconds($keys[$i]).ToLocalTime().ToString("dd/MM HH:mm")
                Write-Log "TROU DETECTE [$label] entre $from et $to (${diffMin} min sans donnee)"
            }
        }
        if ($gapsFound -eq 0) { Write-Log "Aucun trou de plus de $thresholdMin min detecte dans le cache $label." }
        else { Write-Log "$gapsFound trou(s) detecte(s) au total dans le cache $label." }
    } catch {
        Write-Log "DEBUG [$label] Write-GapReport a echoue (diagnostic seulement, sans impact sur les donnees): $($_.Exception.Message)"
    }
}

# ---------- HTTP server ----------
$Listener = New-Object System.Net.HttpListener
$Listener.Prefixes.Add("$BaseUrl/")
$Listener.Start()
Write-Host "Serveur demarre sur $BaseUrl"
try { Start-Process $BaseUrl } catch {}

function Send-Json($ctx, $obj, [int]$status = 200) {
    $json = $obj | ConvertTo-Json -Depth 10 -Compress
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
    $ctx.Response.StatusCode = $status
    $ctx.Response.ContentType = "application/json; charset=utf-8"
    $ctx.Response.ContentLength64 = $bytes.Length
    $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    $ctx.Response.OutputStream.Close()
}

function Send-Html($ctx, [string]$path) {
    $bytes = [System.IO.File]::ReadAllBytes($path)
    $ctx.Response.ContentType = "text/html; charset=utf-8"
    $ctx.Response.ContentLength64 = $bytes.Length
    $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    $ctx.Response.OutputStream.Close()
}

function Send-Redirect($ctx, [string]$location) {
    $ctx.Response.StatusCode = 302
    $ctx.Response.RedirectLocation = $location
    $ctx.Response.OutputStream.Close()
}

while ($Listener.IsListening) {
    $ctx = $Listener.GetContext()
    $req = $ctx.Request
    $path = $req.Url.AbsolutePath

    try {
        switch -Wildcard ($path) {
            "/" { Send-Html $ctx (Join-Path $Root "dashboard.html") }

            "/api/config" {
                $safe = [PSCustomObject]@{
                    meteofrance_app_id_set = [bool]$Global:Config.meteofrance_app_id
                    meteofrance_station_id = $Global:Config.meteofrance_station_id
                    netatmo_connected      = [bool]$Global:Config.netatmo_refresh_token
                }
                Send-Json $ctx $safe
            }

            "/api/config/save" {
                $body = New-Object System.IO.StreamReader($req.InputStream)
                $data = $body.ReadToEnd() | ConvertFrom-Json
                $cfg = $Global:Config
                if ($data.meteofrance_app_id) { $cfg.meteofrance_app_id = $data.meteofrance_app_id }
                if ($data.meteofrance_station_id) { $cfg.meteofrance_station_id = $data.meteofrance_station_id }
                if ($data.netatmo_client_id) { $cfg.netatmo_client_id = $data.netatmo_client_id }
                if ($data.netatmo_client_secret) { $cfg.netatmo_client_secret = $data.netatmo_client_secret }
                Save-Config $cfg
                $Global:Config = $cfg
                Send-Json $ctx @{ ok = $true }
            }

            "/auth/netatmo/start" { Send-Redirect $ctx (Get-NetatmoAuthUrl) }

            "/auth/netatmo/callback" {
                $code = $req.QueryString["code"]
                if (-not $code) { Send-Json $ctx @{ error = "pas de code recu" } 400; break }
                Invoke-NetatmoTokenExchange $code
                Send-Redirect $ctx $BaseUrl
            }

            "/api/refresh/netatmo" {
                Write-Log "=== Rafraichissement Netatmo demande ==="
                try {
                    $cache = Get-Cache $NetatmoCachePath
                    $since = if ($cache.last_update -gt 0) { $cache.last_update } else { [int][DateTimeOffset]::Parse("2026-07-01").ToUnixTimeSeconds() }
                    $newPoints = Get-NetatmoSince $since
                    $cache = Merge-Points $cache $newPoints
                    if ($newPoints.Count -gt 0) {
                        $maxTs = ($newPoints.Keys | ForEach-Object { [int]$_ } | Measure-Object -Maximum).Maximum
                        $cache.last_update = $maxTs + 1
                    }
                    # si 0 nouveau point, on NE touche PAS a last_update : le prochain rafraichissement
                    # redemandera exactement la meme fenetre (elargie par le temps ecoule), au lieu de
                    # se caler sur "maintenant" et rater le prochain releve Netatmo (toutes les 30 min).
                    Save-Cache $NetatmoCachePath $cache
                    Write-GapReport $cache "Netatmo" 40

                    # Complement grain fin sur les 2 dernieres heures, sans ecraser l'existant
                    $existingKeys = @{}
                    if ($cache.points) { $cache.points.PSObject.Properties | ForEach-Object { $existingKeys[$_.Name] = $true } }
                    $fineRaw = Get-NetatmoRecentFine ((Get-UnixTime) - 7200)
                    $fineNew = @{}
                    foreach ($k in $fineRaw.Keys) { if (-not $existingKeys.ContainsKey($k)) { $fineNew[$k] = $fineRaw[$k] } }
                    if ($fineNew.Count -gt 0) {
                        Write-Log "DEBUG [Netatmo/fin] $($fineNew.Count) point(s) reellement nouveau(x) ajoutes"
                        $cache = Merge-Points $cache $fineNew
                        Save-Cache $NetatmoCachePath $cache
                    }

                    Send-Json $ctx @{ ok = $true; new_points = ($newPoints.Count + $fineNew.Count) }
                } catch {
                    Write-Log "ERREUR [Netatmo]: $($_.Exception.Message)"
                    Send-Json $ctx @{ error = "[Netatmo] $($_.Exception.Message)" } 500
                }
            }

            "/api/refresh/meteofrance" {
                Write-Log "=== Rafraichissement MeteoFrance demande ==="
                try {
                    $cache = Get-Cache $MeteoCachePath
                    $since = if ($cache.last_update -gt 0) { $cache.last_update } else { [int][DateTimeOffset]::Parse("2026-07-01").ToUnixTimeSeconds() }
                    $newPoints = Get-MeteoFranceSince $since
                    $cache = Merge-Points $cache $newPoints
                    if ($newPoints.Count -gt 0) {
                        $maxTs = ($newPoints.Keys | ForEach-Object { [int]$_ } | Measure-Object -Maximum).Maximum
                        $cache.last_update = $maxTs + 1
                    }
                    # Complement temps reel : comble uniquement les VRAIS trous recents, sans jamais
                    # ecraser une donnee DPClim deja presente (DPClim est la source la plus fiable)
                    $existingKeys = @{}
                    if ($cache.points) { $cache.points.PSObject.Properties | ForEach-Object { $existingKeys[$_.Name] = $true } }
                    $recentSince = (Get-UnixTime) - 21600  # dernieres 6h
                    $dpObsRaw = Get-MeteoFranceRecentViaDPObs $recentSince
                    $dpObsPoints = @{}
                    foreach ($k in $dpObsRaw.Keys) {
                        if (-not $existingKeys.ContainsKey($k)) { $dpObsPoints[$k] = $dpObsRaw[$k] }
                    }
                    if ($dpObsPoints.Count -gt 0) {
                        Write-Log "DEBUG [MeteoFrance/DPObs] $($dpObsPoints.Count) point(s) reellement nouveau(x) apres filtrage (sur $($dpObsRaw.Count) recus)"
                        $cache = Merge-Points $cache $dpObsPoints
                    }
                    Save-Cache $MeteoCachePath $cache
                    Write-GapReport $cache "MeteoFrance" 75
                    Send-Json $ctx @{ ok = $true; new_points = ($newPoints.Count + $dpObsPoints.Count) }
                } catch {
                    Write-Log "ERREUR [MeteoFrance]: $($_.Exception.Message)"
                    Send-Json $ctx @{ error = "[MeteoFrance] $($_.Exception.Message)" } 500
                }
            }

            "/api/data/netatmo" { Send-Json $ctx (Get-Cache $NetatmoCachePath) }
            "/api/data/meteofrance" { Send-Json $ctx (Get-Cache $MeteoCachePath) }

            default { $ctx.Response.StatusCode = 404; $ctx.Response.OutputStream.Close() }
        }
    } catch {
        Write-Log "ERREUR: $($_.Exception.Message)"
        try { Send-Json $ctx @{ error = $_.Exception.Message } 500 } catch {}
    }
}