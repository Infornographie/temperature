# Configuration locale : config.example.json donne les cles et les valeurs par defaut,
# config.json (jamais suivi par Git) contient les valeurs du logement.

$ExampleConfigPath = Join-Path $Root "config.example.json"
$ConfigPath = Join-Path $Root "config.json"

function Get-Config {
    $config = Read-JsonFile $ExampleConfigPath
    if (Test-Path $ConfigPath) {
        $saved = Read-JsonFile $ConfigPath
        foreach ($property in $config.PSObject.Properties) {
            if ($null -ne $saved.($property.Name)) { $property.Value = $saved.($property.Name) }
        }
    }
    return $config
}

function Save-Config { Write-JsonFile $ConfigPath $Global:Config }

function Get-PublicConfig {
    # Ce que la page a le droit de voir : aucun secret.
    $c = $Global:Config
    return @{
        home_name              = $c.home_name
        latitude               = $c.latitude
        longitude              = $c.longitude
        meteofrance_station_id = $c.meteofrance_station_id
        meteofrance_configured = [bool]$c.meteofrance_app_id
        netatmo_connected      = [bool]$c.netatmo_refresh_token
        backup_dir             = $c.backup_dir
        backup_status          = Get-Status "sauvegarde"
        collect_status         = Get-Status "collecte"
    }
}

function Update-Config($changes) {
    $editable = "home_name", "latitude", "longitude", "meteofrance_app_id", "meteofrance_station_id",
                "netatmo_client_id", "netatmo_client_secret", "backup_dir"
    Invoke-Exclusive {
        foreach ($name in $editable) {
            $value = $changes.$name
            # Vide = inchange, sauf pour le dossier de sauvegarde : vide = detection de Dropbox.
            if ($null -eq $value -or ("$value" -eq "" -and $name -ne "backup_dir")) { continue }
            $Global:Config.$name = $value
        }
        Save-Config
    }
}
