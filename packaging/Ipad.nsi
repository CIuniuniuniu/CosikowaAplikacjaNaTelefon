Unicode true
Name "Pulpit 4 iPad"
RequestExecutionLevel user
SilentInstall normal
AutoCloseWindow true
ShowInstDetails nevershow
Page instfiles
LoadLanguageFile "${NSISDIR}/Contrib/Language files/Polish.nlf"
SetCompressor /FINAL zlib
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Pulpit4\ipad\${VERSION}"
Section
  IfFileExists "$INSTDIR\.complete" start
  SetOutPath "$INSTDIR"
  ClearErrors
  File /r /x "*.apk" /x "*.cmd" /x "*.ps1" /x "START-USB.exe" "${PAYLOAD}/*"
  IfErrors failed
  FileOpen $1 "$INSTDIR\.complete" w
  FileClose $1
start:
  CreateDirectory "$SMPROGRAMS\Pulpit 4"
  CreateShortcut "$SMPROGRAMS\Pulpit 4\Panel iPad.lnk" "$INSTDIR\Pulpit4.exe" "--ipad"
  ClearErrors
  Exec '"$INSTDIR\Pulpit4.exe" --ipad'
  IfErrors failed
  Goto done
failed:
  MessageBox MB_ICONSTOP "Nie udalo sie uruchomic panelu iPad."
  SetErrorLevel 1
done:
SectionEnd
