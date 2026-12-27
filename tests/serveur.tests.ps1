# Lancer avec : powershell -NoProfile -ExecutionPolicy Bypass -File tests\serveur.tests.ps1
$ErrorActionPreference = "Stop"
$Root = Join-Path ([IO.Path]::GetTempPath()) "temperature-tests-$PID"
New-Item -ItemType Directory -Path $Root | Out-Null
$Source = Split-Path $PSScriptRoot
Copy-Item (Join-Path $Source "config.example.json") $Root

. "$Source\server\Load.ps1"

function Assert-Equal($actual, $expected, [string]$label) {
    if ("$actual" -ne "$expected") { throw "ECHEC $label : attendu '$expected', obtenu '$actual'" }
    Write-Host "ok  $label"
}

try {
    Update-Config ([PSCustomObject]@{ home_name = "Chez moi"; netatmo_client_id = ""; netatmo_access_token = "pirate" })
    $reloaded = Get-Config
    Assert-Equal $reloaded.home_name "Chez moi" "la configuration est relue"
    Assert-Equal $reloaded.netatmo_access_token "" "la page ne peut pas ecrire les jetons"
    Assert-Equal $reloaded.meteofrance_station_id "69123002" "les cles absentes prennent la valeur par defaut"

    $stock = @{ "1000" = @{ rr1 = 1.4 }; "4600" = @{ rr1 = 0; provisional = $true } }
    Save-Points "meteofrance" $stock $stock.Keys
    $points = Get-Points "meteofrance"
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

    # Sauvegarde : 1796083200 = 01/12/2026 00:00 UTC, un mois different de 1000
    Remove-Item $CacheDir -Recurse
    $backup = Join-Path $Root "In&Out"      # le "&" est permis dans un nom d'appli Dropbox
    Update-Config ([PSCustomObject]@{ backup_dir = $backup })
    $november = "1796079600"; $december = "1796083200"
    $stock = @{ $november = [ordered]@{ t_int = 19.5 }; $december = [ordered]@{ t_int = 20.1 } }
    Save-Points "netatmo" $stock $stock.Keys
    Sync-Backup
    Assert-Equal (Test-Path $backup) $false "un dossier choisi mais absent n'est pas cree"
    Assert-Equal ((Get-Status "sauvegarde").StartsWith("dossier introuvable")) $true "un dossier absent est signale"
    New-Item -ItemType Directory $backup | Out-Null
    Sync-Backup
    Assert-Equal ((Get-MonthFiles "$backup\mesures\netatmo").Name -join ",") "2026-11.json,2026-12.json" "un fichier par mois est sauvegarde"
    $bytes = [IO.File]::ReadAllBytes("$backup\mesures\netatmo\2026-12.json")
    Assert-Equal ([char]$bytes[0]) "{" "le fichier commence sans BOM"
    Assert-Equal (Test-Path "$backup\archives\$(Get-Date -Format 'yyyy-MM').zip") $true "une archive du mois est creee"
    Assert-Equal ((Read-Text "$backup\logement.json") -match "netatmo|meteofrance|token|secret") $false "aucune cle dans la sauvegarde"
    Assert-Equal (@(Get-ChildItem $backup -Recurse -Force -Filter "*.tmp").Count) 0 "aucun fichier temporaire ne reste"

    Remove-Item $CacheDir -Recurse
    Sync-Backup
    Assert-Equal (Get-Points "netatmo").Count 2 "un PC vierge recupere tout l'historique"

    Write-MonthFile "$CacheDir\netatmo\2026-12.json" @{ $december = @{ t_int = 20.4 } }
    Write-MonthFile "$backup\mesures\netatmo\2026-12.json" @{ $december = @{ t_int = 20.1 }; "1796085000" = @{ t_int = 20.0 } }
    Sync-Backup
    $points = Get-Points "netatmo"
    Assert-Equal $points[$december].t_int 20.4 "la mesure du PC l'emporte sur la sauvegarde"
    Assert-Equal $points["1796085000"].t_int 20 "la mesure absente du PC est ajoutee"
    Assert-Equal ((Read-Text "$CacheDir\netatmo\2026-12.json") -ceq (Read-Text "$backup\mesures\netatmo\2026-12.json")) $true "les deux cotes sont identiques"

    Write-Text "$CacheDir\netatmo\2026-12.json" ""
    Sync-Backup
    Assert-Equal (Get-Points "netatmo").Count 3 "un fichier vide sur le PC est repare"

    # Un autre programme garde les fichiers ouverts une seconde, comme Dropbox pendant un envoi
    $locked = "$backup\mesures\netatmo\2026-12.json", "$backup\mesures\netatmo\2026-11.json"
    $ready = Join-Path $Root "verrou"
    $job = Start-Job -ArgumentList $locked, $ready {
        param($paths, $ready)
        $streams = $paths | ForEach-Object { [IO.File]::Open($_, "Open", "Read", "None") }
        New-Item -ItemType File $ready | Out-Null
        Start-Sleep -Seconds 1
        $streams | ForEach-Object { $_.Dispose() }
    }
    while (-not (Test-Path $ready) -and $job.State -in "NotStarted", "Running") { Start-Sleep -Milliseconds 50 }
    Assert-Equal (Test-Path $ready) $true "les fichiers sont verrouilles"
    $points["1796085000"].t_int = 20.7
    Save-Points "netatmo" $points @("1796085000")
    Sync-Backup
    $job | Wait-Job | Remove-Job
    Assert-Equal (Read-MonthFile $locked[0])["1796085000"].t_int 20.7 "un fichier verrouille un instant est quand meme sauvegarde"

    Write-Text "$backup\mesures\netatmo\2026-12.json" "{abime"
    Sync-Backup
    Assert-Equal ((Get-Status "sauvegarde").StartsWith($StatusFailed)) $true "une sauvegarde illisible est signalee"
    Assert-Equal (Get-Points "netatmo").Count 3 "une sauvegarde illisible n'abime pas le PC"

    # Un autre processus tient le verrou une seconde et renouvelle les jetons, comme la collecte automatique
    Remove-Item $ready
    $job = Start-Job -ArgumentList $Root, "$Source\server", $ready {
        param($Root, $server, $ready)
        . "$server\Load.ps1"
        Invoke-Exclusive {
            New-Item -ItemType File $ready | Out-Null
            Start-Sleep -Seconds 1
            $Global:Config.netatmo_refresh_token = "renouvele"
            Save-Config
        }
    }
    while (-not (Test-Path $ready) -and $job.State -in "NotStarted", "Running") { Start-Sleep -Milliseconds 50 }
    Assert-Equal (Test-Path $ready) $true "l'autre processus tient le verrou"
    Update-Config ([PSCustomObject]@{ home_name = "Toujours moi" })
    $job | Wait-Job | Remove-Job
    $reloaded = Get-Config
    Assert-Equal $reloaded.netatmo_refresh_token "renouvele" "les jetons renouveles par l'autre processus sont gardes"
    Assert-Equal $reloaded.home_name "Toujours moi" "la modification faite en attendant est gardee"

    # Un faux Netatmo repond 503 une fois, puis normalement
    Remove-Item $ready
    $NetatmoApi = "http://localhost:8099"
    $NetatmoRetryDelays = , 0
    $job = Start-Job -ArgumentList $NetatmoApi, $ready {
        param($url, $ready)
        $listener = New-Object Net.HttpListener
        $listener.Prefixes.Add("$url/")
        $listener.Start()
        New-Item -ItemType File $ready | Out-Null
        foreach ($status in 503, 200, 503, 503) {
            $response = $listener.GetContext().Response
            $response.StatusCode = $status
            $bytes = [Text.Encoding]::UTF8.GetBytes('{"body":"ok"}')
            $response.OutputStream.Write($bytes, 0, $bytes.Length)
            $response.Close()
        }
        $listener.Stop()
    }
    while (-not (Test-Path $ready) -and $job.State -in "NotStarted", "Running") { Start-Sleep -Milliseconds 50 }
    Assert-Equal (Invoke-Netatmo "essai" @{}).body "ok" "une panne passagere de Netatmo est rattrapee"
    $failed = try { Invoke-Netatmo "essai" @{} | Out-Null; $false } catch { $true }
    Assert-Equal $failed $true "une panne qui dure est signalee"
    $job | Wait-Job | Remove-Job

    $log = Join-Path $Root "essai.log"
    [IO.File]::WriteAllLines($log, [string[]](1..2500))
    Start-LogFile $log
    Write-Log "fin"
    $lines = @(Get-Content $log)
    Assert-Equal $lines.Count 2001 "le journal garde les 2000 dernieres lignes"
    Assert-Equal $lines[0] 501 "les plus anciennes partent d'abord"
    $LogFile.path = $null
} finally {
    Remove-Item $Root -Recurse -Force
}
