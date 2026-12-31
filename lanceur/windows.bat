@echo off
setlocal
title Remparts 1684
cd /d "%~dp0"
if not exist "jeu\lanceur\jouer.mjs" goto extraire
set "NODE=jeu\outils\node.exe"
set "SHA=48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e"
if exist "%NODE%" goto lancer
echo.
echo   Premiere fois : je prepare le jeu (environ 90 Mo a telecharger)...
echo.
if not exist "jeu\outils" mkdir "jeu\outils"
curl.exe -L --fail -o "%NODE%.tmp" "https://nodejs.org/dist/v24.24.0/win-x64/node.exe"
if errorlevel 1 goto internet
certutil -hashfile "%NODE%.tmp" SHA256 | findstr /i "%SHA%" >nul
if errorlevel 1 goto internet
move /y "%NODE%.tmp" "%NODE%" >nul
:lancer
set "NODE_OPTIONS="
set "NODE_USE_SYSTEM_CA=1"
set "NODE_NO_WARNINGS=1"
chcp 65001 >nul
"%NODE%" "jeu\lanceur\jouer.mjs"
echo.
echo   Le jeu est arrete.
pause
exit /b 0
:internet
del "%NODE%.tmp" 2>nul
echo.
echo   Le telechargement a rate. Verifie ton internet et relance ce fichier.
pause
exit /b 1
:extraire
echo.
echo   Il faut d'abord sortir le jeu du zip :
echo   clic droit sur le fichier zip, puis "Extraire tout",
echo   et relance JOUER dans le nouveau dossier.
echo.
pause
exit /b 1
