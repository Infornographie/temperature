# Netatmo : connexion OAuth et releves du thermostat par tranches de 30 minutes.

$NetatmoApi = "https://api.netatmo.com"
$NetatmoStep = 1800
$NetatmoPageSize = 1024
$NetatmoRetryDelays = 5, 20      # secondes
$NetatmoLogin = @{ state = $null }

function Invoke-Netatmo([string]$path, [hashtable]$options) {
    # Netatmo repond parfois "503 indisponible" pendant quelques secondes : on reessaie avant d'abandonner.
    for ($attempt = 0; ; $attempt++) {
        try { return Invoke-RestMethod -Uri "$NetatmoApi/$path" @options } catch {
            $status = [int]$_.Exception.Response.StatusCode
            if ($status -lt 500 -or $attempt -ge $NetatmoRetryDelays.Count) { throw }
            Write-Log "[Netatmo] service indisponible ($status), nouvel essai dans $($NetatmoRetryDelays[$attempt]) s"
            Start-Sleep -Seconds $NetatmoRetryDelays[$attempt]
        }
    }
}

function Get-NetatmoLoginUrl {
    $NetatmoLogin.state = [guid]::NewGuid().ToString("N")
    return "$NetatmoApi/oauth2/authorize?client_id=$($Global:Config.netatmo_client_id)" +
        "&redirect_uri=$([Uri]::EscapeDataString($RedirectUri))&scope=read_thermostat&state=$($NetatmoLogin.state)"
}

function Request-NetatmoToken([hashtable]$grant) {
    # Netatmo renouvelle les deux jetons a chaque appel : les deux sont enregistres aussitot.
    $config = $Global:Config
    $response = Invoke-Netatmo "oauth2/token" @{ Method = "Post"; Body = $grant + @{
        client_id     = $config.netatmo_client_id
        client_secret = $config.netatmo_client_secret
    } }
    $config.netatmo_access_token = $response.access_token
    $config.netatmo_refresh_token = $response.refresh_token
    $config.netatmo_token_expires = (Get-UnixTime) + $response.expires_in
    Save-Config
}

function Complete-NetatmoLogin([string]$code, [string]$state) {
    if (-not $code -or -not $NetatmoLogin.state -or $state -ne $NetatmoLogin.state) {
        throw "Connexion Netatmo refusee ou perimee, relance-la depuis le tableau de bord."
    }
    $NetatmoLogin.state = $null
    Invoke-Exclusive {
        Request-NetatmoToken @{
            grant_type = "authorization_code"; code = $code; redirect_uri = $RedirectUri; scope = "read_thermostat"
        }
    }
}

function Get-NetatmoHeaders {
    $config = $Global:Config
    if (-not $config.netatmo_refresh_token) { throw "Netatmo n'est pas connecte." }
    if ((Get-UnixTime) -ge ($config.netatmo_token_expires - 60)) {
        Request-NetatmoToken @{ grant_type = "refresh_token"; refresh_token = $config.netatmo_refresh_token }
    }
    return @{ Authorization = "Bearer $($config.netatmo_access_token)" }
}

function Initialize-NetatmoDevice {
    $config = $Global:Config
    if ($config.netatmo_device_id -and $config.netatmo_module_id) { return }
    $response = Invoke-Netatmo "api/getthermostatsdata" @{ Headers = Get-NetatmoHeaders }
    $device = $response.body.devices[0]
    $config.netatmo_device_id = $device._id
    $config.netatmo_module_id = $device.modules[0]._id
    Save-Config
}

function Get-NetatmoPoints([int]$since) {
    Initialize-NetatmoDevice
    # Netatmo decoupe ses tranches a partir de la date de debut : on la cale sur une demi-heure ronde
    # pour que deux collectes donnent les memes horodatages.
    $cursor = [int]([Math]::Floor($since / $NetatmoStep) * $NetatmoStep)
    $until = Get-UnixTime
    $points = @{}
    Write-Log "[Netatmo] collecte depuis le $(Format-LocalTime $cursor)"
    while ($cursor -lt $until) {
        $response = Invoke-Netatmo "api/getmeasure" @{ Headers = Get-NetatmoHeaders; Body = @{
            device_id  = $Global:Config.netatmo_device_id
            module_id  = $Global:Config.netatmo_module_id
            scale      = "30min"
            type       = "temperature,sp_temperature,boileron,boileroff"
            date_begin = $cursor
            date_end   = $until
            limit      = $NetatmoPageSize
            optimize   = "false"
            real_time  = "true"
        } }
        # Sans aucune mesure, "body" est un tableau vide et non un objet.
        $entries = @($response.body.PSObject.Properties | Where-Object { $_.Name -match '^\d+$' })
        foreach ($entry in $entries) {
            $v = $entry.Value
            $points[$entry.Name] = [ordered]@{ t_int = $v[0]; sp_temp = $v[1]; boiler_on = $v[2]; boiler_off = $v[3] }
        }
        Write-Log "[Netatmo] $($entries.Count) releve(s) recu(s) a partir du $(Format-LocalTime $cursor)"
        if ($entries.Count -lt $NetatmoPageSize) { break }
        $cursor = ($entries | ForEach-Object { [int]$_.Name } | Measure-Object -Maximum).Maximum + $NetatmoStep
    }
    return $points
}

function Update-Netatmo {
    Invoke-Exclusive {
        $points = Get-Points "netatmo"
        $new = Get-NetatmoPoints (Get-ResumeTime $points)
        $added = Merge-Points $points $new
        Save-Points "netatmo" $points $new.Keys
        Write-CollectReport "Netatmo" $points $added 40
        return $added
    }
}
