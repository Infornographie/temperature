# Le programme ouvert et la collecte automatique partagent la configuration, les mesures et la sauvegarde.
# Un seul des deux y touche a la fois : l'autre attend son tour.

$LockName = "Local\temperature-" + ($Root.ToLower() -replace '[\\:]', '_')
$LockWait = [TimeSpan]::FromMinutes(3)

function Invoke-Exclusive([scriptblock]$action) {
    $mutex = New-Object Threading.Mutex($false, $LockName)
    try {
        try { $acquired = $mutex.WaitOne($LockWait) }
        catch [Threading.AbandonedMutexException] { $acquired = $true }      # l'autre s'est arrete en route
        if (-not $acquired) { throw "Une autre collecte est en cours depuis plus de 3 minutes." }
        try {
            $Global:Config = Get-Config      # l'autre a pu renouveler les jetons Netatmo
            & $action
        } finally { $mutex.ReleaseMutex() }
    } finally { $mutex.Dispose() }
}
