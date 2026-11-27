!macro customInstall
  MessageBox MB_ICONINFORMATION|MB_OK "The installer will configure the MongoDB Community service for atomic pharmacy transactions. The service may restart once."
  ExecWait '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$INSTDIR\resources\desktop\configure-mongodb.ps1"' $0
  ${if} $0 != 0
    MessageBox MB_ICONSTOP|MB_OK "MongoDB setup failed. Install MongoDB Community Server and try again. No pharmacy data was intentionally deleted."
    Abort
  ${endif}
  System::Call 'shell32::SHChangeNotify(i 0x00008000, i 0x0000, p 0, p 0)'
!macroend
