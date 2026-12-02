# සිංහල Quick Start

[Documentation home](../README.md#documentation)

## Install කිරීම

1. [Releases](https://github.com/yohandananjaya16/dextop-simpul-pos/releases/latest) එකෙන් `Counter-POS-Setup-1.6.0.exe` download කරන්න.
2. Installer එක run කරලා folder එක තෝරන්න.
3. Desktop shortcut එකෙන් Counter POS open කරන්න.
4. මුල් demo login එකට username `admin` සහ password `admin` දෙන්න.

**Back office → Administration → Users** එකෙන් admin password එක වෙනස් කරලා cashier accounts හදන්න පුළුවන්.

## මුල් setup එක

| Menu එක | කරන දේ |
| --- | --- |
| Administration → Outlet details | නම, address, contact සහ bill එකේ print වන details |
| Catalog → Categories | Category සහ Subcategory |
| Catalog → Units of measure | Item units |
| Purchasing → Supplier / Distributor registration | Supplier සහ Distributor ලියාපදිංචිය |
| Catalog → Item registration | Items, costs, prices, barcodes සහ allocations |
| Purchasing → GRN | ලැබුණු stock එක |
| Inventory → Stock count | Opening stock හෝ physical count |
| POS settings | Colour, backup folder සහ network controls |

අලුත් Item codes `000001` වගේ digits හයකින් generate වෙනවා. Billing සඳහා barcode එක හෝ සම්පූර්ණ code එක භාවිත කරන්න.

## Billing

1. Login වෙලා **Cash in** එකෙන් opening cash එක දාන්න.
2. Item scan කරන්න හෝ code එක දෙන්න.
3. **Auto qty** එකෙන් එක unit බැගින්, **Manual qty** එකෙන් අවශ්‍ය quantity එක දාන්න.
4. **Checkout** එකේ amounts apply කරන්න. Cash සහ Card වගේ methods කිහිපයක් භාවිත කරන්න පුළුවන්.
5. Remaining zero වුණාම **Complete sale** කරන්න.

**Hold / Recall** වලින් unfinished bills තබාගෙන නැවත ගන්න පුළුවන්. Item එක ඉස්සරහ × එක ඒ line එකටත්, Actions වල **Void** එක current bill එකටත් භාවිත කරන්න.

## Shift end සහ Day end

Opening cash කොටස් වශයෙන් cash-out කරන්න පුළුවන්. Rs. 1,000ක් cash-in කළා නම් Rs. 400 සහ Rs. 600 ලෙස cash-out කරන්න පුළුවන්.

Cash-in amount එකේ ඉතිරිය cash-out කළාම **Shift end** කරන්න. Cash, Card සහ අනෙකුත් totals report එකේ පෙන්වනවා. එක දවසේ shifts කිහිපයක් කරන්න පුළුවන්.

Open shifts අවසන් කරලා **Day end** කරන්න. කලින් දවසේ Day end එක ඉතිරි නම් අලුත් දවසේ billing block වෙනවා. Close එක අදාළ පරණ business date එකටම record වෙනවා.

## Purchase Order සහ GRN

**Purchasing → Purchase Order** එකේ supplier/distributor තෝරලා items, quantities, free quantities සහ discounts දාලා save කරන්න.

**Search all items** unchecked නම් allocated items පෙන්වනවා. Check කළාම තවත් items search කරන්න පුළුවන්.

**PO-based GRN** එකෙන් saved PO එක තෝරලා ඇත්තටම ලැබුණු quantity එක දාන්න. ඉතිරි quantity එක පස්සේ receive කරන්න පුළුවන්. Saved documents සඳහා PDF සහ Excel actions තියෙනවා.

## POS සම්බන්ධ කිරීම

**Administration → Connections and sync** එකේ එක POS එක **Host**, අනෙක් ඒවා **Terminal** ලෙස setup කරන්න. Terminal එකට Host IP, port සහ එකම shared key එක දෙන්න.

එකම Item codes සහ Category names භාවිත කරන්න. Sales, price changes සහ promotions sync වෙනවා. Green dot එක recent successful sync එකක් පෙන්වනවා. **POS settings** එකෙන් on/off කරන්න පුළුවන්.

## Backup සහ වැඩි විස්තර

**POS settings** එකේ backup folder එක save කරලා status එක බලන්න. Restore සඳහා [Network and backup guide](network-and-backup.md#restore-a-sqlite-backup) එක අනුගමනය කරන්න.

- [Cashier guide](cashier-guide.md)
- [Purchasing and stock](purchasing-and-stock.md)
- [Pricing and reports](pricing-and-reports.md)
- [Troubleshooting](troubleshooting.md)
