@echo off
setlocal
cd /d "%~dp0"
title Installa l'app sull'orologio
call :strumenti || goto :fine

echo.
echo === 1. Abbinamento (solo la prima volta) ===
echo Sull'orologio: Impostazioni ^> Opzioni sviluppatore ^> Debug wireless ^> Associa nuovo dispositivo.
echo Se hai gia' abbinato questo computer, premi solo Invio.
set "INDIRIZZO="
set /p "INDIRIZZO=Indirizzo e porta mostrati (esempio 192.168.1.50:41234): "
if not defined INDIRIZZO goto :collega
set "CODICE="
set /p "CODICE=Codice di 6 cifre: "
%ADB% pair %INDIRIZZO% %CODICE%
if errorlevel 1 (
  echo Abbinamento non riuscito. Richiedi un nuovo codice sull'orologio e riprova.
  goto :fine
)

:collega
echo.
echo === 2. Collegamento ===
echo Torna indietro alla schermata "Debug wireless": la porta e' DIVERSA da quella di prima.
set "OROLOGIO="
set /p "OROLOGIO=Indirizzo e porta mostrati (esempio 192.168.1.50:37777): "
if not defined OROLOGIO goto :fine
%ADB% connect %OROLOGIO%
%ADB% -s %OROLOGIO% get-state >nul 2>&1
if errorlevel 1 (
  echo Orologio non raggiunto. Controlla che computer e orologio siano sullo stesso Wi-Fi.
  goto :fine
)
>orologio.txt echo %OROLOGIO%

echo.
echo === 3. Installazione ===
%ADB% -s %OROLOGIO% install -r stipendio-orologio.apk
if errorlevel 1 (
  echo Installazione non riuscita. Copia il messaggio qui sopra nella chat.
  goto :fine
)
echo.
echo FATTO. La prima volta continua con 2-collega-google.bat

:fine
echo.
pause
exit /b

:strumenti
set "ADB=platform-tools\adb.exe"
if exist %ADB% exit /b 0
echo Scarico da Google lo strumento per parlare con l'orologio (circa 8 MB)...
curl.exe -L --fail -o platform-tools.zip https://dl.google.com/android/repository/platform-tools-latest-windows.zip
if errorlevel 1 (
  echo Download non riuscito. Controlla la connessione e riprova.
  exit /b 1
)
tar.exe -xf platform-tools.zip
del platform-tools.zip
if exist %ADB% exit /b 0
echo Non riesco ad aprire il file scaricato.
exit /b 1
