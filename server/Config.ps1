# Configuration locale : config.example.json donne les cles et les valeurs par defaut,
# config.json (jamais suivi par Git) contient les valeurs du logement.

$ExampleConfigPath = Join-Path $Root "config.example.json"
$ConfigPath = Join-Path $Root "config.json"
$RedirectUri = "$BaseUrl/auth/netatmo/callback"

function Read-JsonFile([string]$path) {
    Get-Content $path -Raw -Encoding UTF8 | ConvertFrom-Json
}

function Write-JsonFile([string]$path, $value) {
    # Ecriture a cote puis remplacement : une coupure ne laisse jamais un fichier a moitie ecrit.
    $temp = "$path.tmp"
    $value | ConvertTo-Json -Depth 10 -Compress | Set-Content $temp -Encoding UTF8
    Move-Item $temp $path -Force
}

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
    }
}

function Update-Config($changes) {
    $editable = "home_name", "latitude", "longitude", "meteofrance_app_id", "meteofrance_station_id",
                "netatmo_client_id", "netatmo_client_secret"
    foreach ($name in $editable) {
        $value = $changes.$name
        if ($null -ne $value -and "$value" -ne "") { $Global:Config.$name = $value }
    }
    Save-Config
}
