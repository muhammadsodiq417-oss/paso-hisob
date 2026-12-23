; PASO Do'kon — o'rnatish fayli. Administrator huquqi so'ralmaydi, hamma narsa shu foydalanuvchi papkasiga tushadi.
Unicode True
!include MUI2.nsh
!include WinVer.nsh
!define NOM "PASO Do'kon"
!define PAPKA "PASO Dokon"
!define UNINST "Software\Microsoft\Windows\CurrentVersion\Uninstall\PASO Dokon"
Name "${NOM}"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\${PAPKA}"
RequestExecutionLevel user
SetCompressor /SOLID lzma
ManifestDPIAware true
BrandingText "PASO ${VER}"
VIProductVersion "${VER}.0"
VIAddVersionKey "ProductName" "${NOM}"
VIAddVersionKey "FileDescription" "${NOM} o'rnatish"
VIAddVersionKey "CompanyName" "PASO"
VIAddVersionKey "LegalCopyright" "PASO"
VIAddVersionKey "FileVersion" "${VER}"
VIAddVersionKey "ProductVersion" "${VER}"

!define MUI_ICON "${IKON}"
!define MUI_UNICON "${IKON}"
!define MUI_INSTFILESPAGE_COLORS "C99444 F6F3EE"
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TITLE "PASO Do'kon o'rnatildi"
!define MUI_FINISHPAGE_TEXT "Ish stolida «${PAPKA}» belgisi paydo bo'ldi. Dastur kompyuter yonganda o'zi ochiladi (buni dasturning Sozlamalar bo'limida o'chirish mumkin)."
!define MUI_FINISHPAGE_RUN "$INSTDIR\PASO Dokon.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Hozir ochish"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Uzbek"

!macro YOP
  ; ochiq turgan dastur avval yumshoq, keyin majburan yopiladi (yozuvlar har sotuvda diskka yozilgan bo'ladi)
  nsExec::Exec 'taskkill /IM "PASO Dokon.exe"'
  Pop $0
  ${If} $0 == 0
    Sleep 2500
    nsExec::Exec 'taskkill /F /T /IM "PASO Dokon.exe"'
    Pop $0
    Sleep 800
  ${EndIf}
!macroend

Function .onInit
  ${IfNot} ${AtLeastWin7}
    MessageBox MB_ICONSTOP "Bu kompyuterdagi Windows juda eski. Windows 7 yoki yangirog'i kerak."
    Abort
  ${EndIf}
FunctionEnd

Section
  !insertmacro YOP
  SetOutPath "$INSTDIR"
  RMDir /r "$INSTDIR\resources"
  File /r "${SRC}/*.*"
  WriteUninstaller "$INSTDIR\O'chirish.exe"
  CreateShortCut "$DESKTOP\${PAPKA}.lnk" "$INSTDIR\PASO Dokon.exe"
  CreateShortCut "$SMPROGRAMS\${PAPKA}.lnk" "$INSTDIR\PASO Dokon.exe"
  WriteRegStr HKCU "${UNINST}" "DisplayName" "${NOM}"
  WriteRegStr HKCU "${UNINST}" "DisplayVersion" "${VER}"
  WriteRegStr HKCU "${UNINST}" "Publisher" "PASO"
  WriteRegStr HKCU "${UNINST}" "DisplayIcon" "$INSTDIR\PASO Dokon.exe"
  WriteRegStr HKCU "${UNINST}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINST}" "UninstallString" '"$INSTDIR\O$\'chirish.exe"'
  WriteRegDWORD HKCU "${UNINST}" "EstimatedSize" ${KB}
  WriteRegDWORD HKCU "${UNINST}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  !insertmacro YOP
  Delete "$DESKTOP\${PAPKA}.lnk"
  Delete "$SMPROGRAMS\${PAPKA}.lnk"
  DeleteRegKey HKCU "${UNINST}"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "uz.paso.dokon"
  ; faqat o'rnatilgan fayllar; savdo yozuvlari ($APPDATA\PASO Dokon) va zaxiralar joyida qoladi
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  Delete "$INSTDIR\*.*"
  RMDir "$INSTDIR"
  MessageBox MB_ICONINFORMATION "Dastur olib tashlandi. Savdo yozuvlaringiz o'chirilmadi: dastur qayta o'rnatilsa hammasi joyida bo'ladi." /SD IDOK
SectionEnd
