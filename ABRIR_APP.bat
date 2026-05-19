@echo off
title JF Closet y Cocinas - Iniciando...
color 0A
cls

echo.
echo  ================================================
echo    JF Closet y Cocinas - Sistema de Gestion
echo  ================================================
echo.

:: Verificar si Node.js esta instalado
node --version >nul 2>&1
if %errorlevel% neq 0 (
    color 0C
    echo  [ERROR] Node.js no esta instalado.
    echo.
    echo  Por favor instala Node.js desde:
    echo  https://nodejs.org/es/
    echo.
    echo  Luego cierra esta ventana y vuelve a abrir la app.
    echo.
    pause
    start https://nodejs.org/es/
    exit /b
)

echo  [OK] Node.js encontrado
echo.

:: Ir a la carpeta del proyecto (misma carpeta donde esta este .bat)
cd /d "%~dp0"

:: Verificar si existe la carpeta del proyecto
if not exist "jf-v2" (
    color 0C
    echo  [ERROR] No se encontro la carpeta jf-v2
    echo.
    echo  Asegurate de que este archivo este en la misma
    echo  carpeta donde descomprimiste el ZIP del proyecto.
    echo.
    pause
    exit /b
)

cd jf-v2

:: Verificar si ya estan instaladas las dependencias
if not exist "node_modules" (
    echo  Instalando dependencias por primera vez...
    echo  Esto puede tardar 2-3 minutos. Por favor espera...
    echo.
    npm install
    if %errorlevel% neq 0 (
        color 0C
        echo.
        echo  [ERROR] Fallo la instalacion de dependencias.
        echo  Verifica tu conexion a internet e intenta de nuevo.
        echo.
        pause
        exit /b
    )
    echo.
    echo  [OK] Dependencias instaladas correctamente
    echo.
)

:: Abrir el navegador despues de 3 segundos
echo  Abriendo la aplicacion en el navegador...
echo.
echo  Si el navegador no abre automaticamente,
echo  escribe esto en tu navegador: http://localhost:5174
echo.
echo  Para CERRAR la app, cierra esta ventana.
echo.
echo  ================================================
echo.

:: Esperar 3 segundos y abrir el navegador
timeout /t 3 /nobreak >nul
start http://localhost:5174

:: Iniciar el servidor
npm run dev

pause
