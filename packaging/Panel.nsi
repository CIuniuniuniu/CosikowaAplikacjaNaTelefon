Unicode true
Name "Pulpit 4 USB"
RequestExecutionLevel user
SilentInstall silent
SetCompressor /FINAL zlib
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Pulpit4\versions\${VERSION}"
Section
  System::Call 'kernel32::CreateMutexW(p0,i0,w "Local\Pulpit4Install") p.r0 ?e'
  Pop $1
  StrCmp $1 183 done
  IfFileExists "$INSTDIR\.complete" start
  SetOutPath "$INSTDIR"
  ClearErrors
  File /r "${PAYLOAD}/*"
  IfErrors failed
  FileOpen $1 "$INSTDIR\.complete" w
  FileClose $1
start:
  CreateDirectory "$SMPROGRAMS\Pulpit 4"
  CreateShortcut "$SMPROGRAMS\Pulpit 4\Uruchom panel.lnk" "$INSTDIR\START-USB.exe"
  CreateShortcut "$SMPROGRAMS\Pulpit 4\Zatrzymaj panel.lnk" "$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" '-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "$INSTDIR\Zatrzymaj.ps1"'
  IfFileExists "$SMSTARTUP\Pulpit 4 USB.lnk" 0 +2
  CreateShortcut "$SMSTARTUP\Pulpit 4 USB.lnk" "$INSTDIR\START-USB.exe"
  Exec '"$INSTDIR\START-USB.exe"'
  IfErrors failed done
failed:
  MessageBox MB_ICONSTOP "Nie udalo sie zainstalowac lub uruchomic panelu USB."
  SetErrorLevel 1
done:
SectionEnd
