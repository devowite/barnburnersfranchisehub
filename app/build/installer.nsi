Unicode true
!include "MUI2.nsh"
!define APP "Barnburners Franchise Hub"
!define VER "0.15.2"
!define EXE "Barnburners Franchise Hub.exe"
!define UN "Software\Microsoft\Windows\CurrentVersion\Uninstall\BarnburnersFranchiseHub"
Name "${APP}"
OutFile "..\release\Barnburners-Franchise-Hub-Setup-${VER}.exe"
InstallDir "$LOCALAPPDATA\Programs\${APP}" ; fixed on purpose: the uninstaller removes this folder
RequestExecutionLevel user
SetCompressor /SOLID lzma
VIProductVersion "0.15.2.0"
VIAddVersionKey "ProductName" "${APP}"
VIAddVersionKey "FileDescription" "${APP} setup"
VIAddVersionKey "FileVersion" "${VER}"
VIAddVersionKey "LegalCopyright" ""
!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_WELCOMEPAGE_TITLE "${APP}"
!define MUI_WELCOMEPAGE_TEXT "A tracker for your Barnburners franchises. It reads your saves and never changes them.$\r$\n$\r$\nYour history is kept in Documents, in a folder called Barnburners Franchise Hub. Updating or removing the app leaves it alone."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
Section
  nsExec::Exec 'taskkill /F /T /IM "${EXE}"'
  Sleep 800
  RMDir /r "$INSTDIR"
  SetOutPath "$INSTDIR"
  File /r "..\dist\win-unpacked\*.*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\${APP}.lnk" "$INSTDIR\${EXE}"
  CreateShortcut "$DESKTOP\${APP}.lnk" "$INSTDIR\${EXE}"
  WriteRegStr HKCU "${UN}" "DisplayName" "${APP}"
  WriteRegStr HKCU "${UN}" "DisplayVersion" "${VER}"
  WriteRegStr HKCU "${UN}" "Publisher" "${APP}"
  WriteRegStr HKCU "${UN}" "DisplayIcon" "$INSTDIR\${EXE}"
  WriteRegStr HKCU "${UN}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${UN}" "NoModify" 1
  WriteRegDWORD HKCU "${UN}" "NoRepair" 1
SectionEnd
Section "Uninstall"
  nsExec::Exec 'taskkill /F /T /IM "${EXE}"'
  Sleep 800
  StrCmp "$INSTDIR" "$LOCALAPPDATA\Programs\${APP}" 0 +2
  RMDir /r "$INSTDIR"
  Delete "$SMPROGRAMS\${APP}.lnk"
  Delete "$DESKTOP\${APP}.lnk"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "fan.barnburners.franchisehub"
  DeleteRegKey HKCU "${UN}"
SectionEnd
