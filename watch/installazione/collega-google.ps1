# Accede a Google dal browser del computer e passa l'accesso all'orologio con adb.
# Non salva nulla sul computer. Solo ASCII: Windows PowerShell 5.1 legge male gli accenti senza BOM.
param(
    [string]$Adb = '',
    [string]$Accesso = 'https://accounts.google.com/o/oauth2/v2/auth',
    [string]$Token = 'https://oauth2.googleapis.com/token',
    [string]$Drive = 'https://www.googleapis.com/drive/v3/files',
    [int]$Attesa = 300
)
if (-not $Adb) { $Adb = Join-Path $PSScriptRoot 'platform-tools\adb.exe' }
$permesso = 'https://www.googleapis.com/auth/drive.appdata'
$ricordo = Join-Path $PSScriptRoot 'orologio.txt'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
$ProgressPreference = 'SilentlyContinue'

function Ferma([string]$testo) {
    Write-Host ''
    Write-Host $testo -ForegroundColor Yellow
    exit 1
}

function Base64Url([byte[]]$dati) {
    [Convert]::ToBase64String($dati).TrimEnd('=').Replace('+', '-').Replace('/', '_')
}

function Casuale {
    $dati = New-Object byte[] 32
    $generatore = [Security.Cryptography.RandomNumberGenerator]::Create()
    $generatore.GetBytes($dati)
    Base64Url $dati
}

function Collegato([string]$orologio) {
    if (-not $orologio) { return $false }
    & $Adb connect $orologio 2>&1 | Out-Null
    $stato = & $Adb -s $orologio get-state 2>&1 | Out-String
    $stato.Trim() -eq 'device'
}

function Errore($e) {
    if ($e.ErrorDetails -and $e.ErrorDetails.Message) { $e.ErrorDetails.Message } else { $e.Exception.Message }
}

if (-not (Test-Path $Adb)) { Ferma 'Avvia prima 1-installa.bat' }

Write-Host '=== 1. Orologio ==='
$orologio = ''
if (Test-Path $ricordo) { $orologio = "$(Get-Content $ricordo -TotalCount 1)".Trim() }
while (-not (Collegato $orologio)) {
    Write-Host "Sull'orologio apri Impostazioni > Opzioni sviluppatore > Debug wireless."
    $orologio = "$(Read-Host 'Indirizzo e porta mostrati (Invio per uscire)')".Trim()
    if (-not $orologio) { Ferma 'Orologio non raggiunto.' }
}
Set-Content -Path $ricordo -Value $orologio -Encoding ascii
Write-Host 'Orologio collegato.'

Write-Host ''
Write-Host '=== 2. Client Google di tipo "App desktop" ==='
Write-Host "I valori restano sull'orologio: non scriverli in chat."
$id = "$(Read-Host 'ID client')".Trim()
$segreto = "$(Read-Host 'Client secret')".Trim()
if ($id -notlike '*.apps.googleusercontent.com' -or -not $segreto) {
    Ferma 'Valori non validi. L''ID finisce con .apps.googleusercontent.com'
}

Write-Host ''
Write-Host '=== 3. Accesso ==='
$ascolto = New-Object Net.Sockets.TcpListener ([Net.IPAddress]::Loopback), 0
$ascolto.Start()
$ritorno = "http://127.0.0.1:$($ascolto.LocalEndpoint.Port)"
$verifica = Casuale
$stato = Casuale
$impronta = [Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::ASCII.GetBytes($verifica))
$campi = [ordered]@{
    client_id = $id; redirect_uri = $ritorno; response_type = 'code'; scope = $permesso; state = $stato
    code_challenge = (Base64Url $impronta); code_challenge_method = 'S256'; access_type = 'offline'; prompt = 'consent select_account'
}
$pagina = $Accesso + '?' + (($campi.GetEnumerator() | ForEach-Object { "$($_.Key)=$([Uri]::EscapeDataString($_.Value))" }) -join '&')
Write-Host "Nel browser scegli lo stesso account che usi nell'app. Se non si apre, copia questo indirizzo:"
Write-Host $pagina
try { Start-Process $pagina } catch { }

$codice = ''
$rifiuto = ''
$fine = (Get-Date).AddSeconds($Attesa)
while (-not $codice -and -not $rifiuto -and (Get-Date) -lt $fine) {
    if (-not $ascolto.Pending()) { Start-Sleep -Milliseconds 200; continue }
    $visita = $ascolto.AcceptTcpClient()
    try {
        # Il browser apre anche connessioni vuote: non devono bloccare l'attesa
        $visita.ReceiveTimeout = 2000
        $flusso = $visita.GetStream()
        $riga = (New-Object IO.StreamReader $flusso).ReadLine()
        $valori = @{}
        if ($riga -match '^GET /\?(\S+) ') {
            foreach ($parte in $Matches[1].Split('&')) {
                $nome, $valore = $parte.Split('=', 2)
                $valori[$nome] = [Uri]::UnescapeDataString("$valore")
            }
        }
        if ($valori['state'] -ceq $stato) {
            $codice = "$($valori['code'])"
            $rifiuto = "$($valori['error'])"
        }
        $corpo = '<!doctype html><meta charset="utf-8"><body style="font:20px sans-serif;margin:3em">Fatto. Torna alla finestra nera sul computer.'
        $risposta = "HTTP/1.1 200 OK`r`nContent-Type: text/html; charset=utf-8`r`nContent-Length: $($corpo.Length)`r`nConnection: close`r`n`r`n$corpo"
        $byte = [Text.Encoding]::ASCII.GetBytes($risposta)
        $flusso.Write($byte, 0, $byte.Length)
    } catch { } finally { $visita.Close() }
}
$ascolto.Stop()
if ($rifiuto) { Ferma "Google non ha concesso l'accesso ($rifiuto). Riprova." }
if (-not $codice) { Ferma "Tempo scaduto. Se nel browser vedi un errore di Google, controlla che il client sia di tipo `"App desktop`"." }

try {
    $concesso = Invoke-RestMethod -Method Post -Uri $Token -Body @{
        client_id = $id; client_secret = $segreto; code = $codice; code_verifier = $verifica
        grant_type = 'authorization_code'; redirect_uri = $ritorno
    }
} catch { Ferma "Google ha rifiutato i dati del client: $(Errore $_)" }
if (-not $concesso.refresh_token -or "$($concesso.scope)" -notlike "*$permesso*") {
    Ferma 'Manca il permesso per i dati dell''app. Riprova e, se Google mostra una casella, selezionala.'
}

# Controllo qui, dove c'e' spazio per spiegare: con un altro account l'orologio resterebbe vuoto
try {
    $cerca = [Uri]::EscapeDataString("name='gestione-stipendio-sync.json' and trashed=false")
    $file = Invoke-RestMethod -Uri "$Drive`?spaces=appDataFolder&q=$cerca&fields=files(id)" -Headers @{ Authorization = "Bearer $($concesso.access_token)" }
} catch { Ferma "Google Drive non risponde: $(Errore $_)" }
if (@($file.files).Count -eq 0) {
    Ferma "Con questo account non ci sono dati dell'app. Usa lo stesso account del telefono e un client creato nello stesso progetto Google Cloud."
}
Write-Host 'Dati trovati su Google Drive.'

Write-Host ''
Write-Host "=== 4. Invio all'orologio ==="
if (-not (Collegato $orologio)) { Ferma 'Orologio non raggiunto. Tieni acceso lo schermo e avvia di nuovo questo programma.' }
$esito = & $Adb -s $orologio shell am broadcast --include-stopped-packages -n it.gestionestipendio.watch/.ClientReceiver --es id $id --es secret $segreto --es token $concesso.refresh_token 2>&1 | Out-String
if ($esito -notlike '*COLLEGATO*') { Ferma "L'orologio non ha accettato l'accesso. Avvia di nuovo 1-installa.bat per avere la versione nuova, poi riprova." }
& $Adb -s $orologio shell am start -n it.gestionestipendio.watch/.MainActivity 2>&1 | Out-Null
Write-Host ''
Write-Host "FATTO. Guarda l'orologio: le cifre arrivano in pochi secondi." -ForegroundColor Green
