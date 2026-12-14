@echo off
rem Converts every newsletter .pptx in a folder to PDF + JPEG using PowerPoint.
rem Drag an output folder onto this file, or double-click it and pick the folder.
title Newsletter Studio - PDF/JPEG converter
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\convert.ps1" %1
echo.
pause
