# Lancer avec : powershell -NoProfile -ExecutionPolicy Bypass -File tests\serveur.tests.ps1
$ErrorActionPreference = "Stop"
$BaseUrl = "http://localhost:8080"
$Root = Join-Path ([IO.Path]::GetTempPath()) "temperature-tests-$PID"
New-Item -ItemType Directory -Path $Root | Out-Null
$Source = Split-Path $PSScriptRoot
Copy-Item (Join-Path $Source "config.example.json") $Root

function Write-Log([string]$message) { Write-Host $message }
. "$Source\server\Config.ps1"
. "$Source\server\Store.ps1"
. "$Source\server\MeteoFrance.ps1"

function Assert-Equal($actual, $expected, [string]$label) {
    if ("$actual" -ne "$expected") { throw "ECHEC $label : attendu '$expected', obtenu '$actual'" }
    Write-Host "ok  $label"
}

try {
    $Global:Config = Get-Config
    Update-Config ([PSCustomObject]@{ home_name = "Chez moi"; netatmo_client_id = ""; netatmo_access_token = "pirate" })
    $reloaded = Get-Config
    Assert-Equal $reloaded.home_name "Chez moi" "la configuration est relue"
    Assert-Equal $reloaded.netatmo_access_token "" "la page ne peut pas ecrire les jetons"
    Assert-Equal $reloaded.meteofrance_station_id "69123002" "les cles absentes prennent la valeur par defaut"

    $path = Join-Path $Root "points.json"
    Save-Points $path @{ "1000" = @{ rr1 = 1.4 }; "4600" = @{ rr1 = 0; provisional = $true } }
    $points = Get-Points $path
    $added = Merge-Points $points @{
        "1000" = @{ rr1 = 0; provisional = $true }
        "4600" = @{ rr1 = 0.8 }
        "8200" = @{ rr1 = 0; provisional = $true }
    }
    Assert-Equal $points["1000"].rr1 1.4 "un point provisoire n'ecrase pas un definitif"
    Assert-Equal $points["4600"].rr1 0.8 "un point definitif remplace un provisoire"
    Assert-Equal $added 1 "seuls les nouveaux points sont comptes"
    Assert-Equal (Get-ResumeTime $points) 4600 "la reprise part du dernier point definitif"
    Assert-Equal ((Get-ResumeTime @{}) -gt 0) $true "sans donnees, la reprise part du debut d'historique"

    $rows = ConvertFrom-DPClimCsv "POSTE;DATE;RR1;T`n69123002;2026120110;1,4;-0,5`n69123002;2026120111;;`n"
    Assert-Equal $rows.Count 2 "chaque heure du CSV donne un point"
    Assert-Equal $rows["1796119200"].rr1 1.4 "la pluie du CSV est lue"
    Assert-Equal $rows["1796119200"].t_ext -0.5 "la temperature du CSV est lue"
    Assert-Equal ($null -eq $rows["1796122800"].rr1) $true "une pluie absente reste absente"
} finally {
    Remove-Item $Root -Recurse -Force
}
