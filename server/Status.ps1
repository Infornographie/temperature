# Dernier resultat de la collecte automatique et de la sauvegarde. Il est garde dans un fichier : la page
# affiche ainsi ce qui s'est passe quand le programme etait ferme.

function Get-StatusPath([string]$name) { Join-Path $CacheDir "statut-$name.txt" }

function Set-Status([string]$name, [string]$result) {
    Write-Text (Get-StatusPath $name) ("{0} le {1:dd/MM} {2} {1:HH:mm}" -f $result, (Get-Date), [char]0xE0)
}

function Get-Status([string]$name) {
    $path = Get-StatusPath $name
    if (Test-Path $path) { Read-Text $path } else { "pas encore faite" }
}

$StatusOk = "{0} jour" -f [char]0xE0
$StatusFailed = "en {0}chec" -f [char]0xE9
