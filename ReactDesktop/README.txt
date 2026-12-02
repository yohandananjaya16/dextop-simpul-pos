COUNTER POS 1.6.0 - REACT DESKTOP APPLICATION

Current project documentation starts at ../README.md.
Installers:
https://github.com/yohandananjaya16/dextop-simpul-pos/releases/latest

Initial demo login: admin / admin
Manage passwords and cashier accounts in Back office > Administration > Users.

Build on Windows from this directory:
  npm ci
  npm run build
  npm start

Create the installer:
  npm run dist

Current installer output:
  Release/1.6.0/Counter-POS-Setup-1.6.0.exe

Guides:
  ../docs/installation.md
  ../docs/cashier-guide.md
  ../docs/purchasing-and-stock.md
  ../docs/pricing-and-reports.md
  ../docs/network-and-backup.md
  ../docs/development.md
  ../docs/troubleshooting.md
  ../docs/quick-start-si.md

Local data:
  %LOCALAPPDATA%\Counter POS

The parent Source directory supplies the C# register service. The current
desktop shell uses Electron.
