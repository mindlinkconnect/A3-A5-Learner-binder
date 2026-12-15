/**
 * Every country's starting point for the till: currency, decimals, cash rounding, whether menu prices include tax, what the
 * tax and the business tax number are called on a receipt, and — where the law needs more than a printed receipt — what
 * (a fiscal device, certified till software, sending receipts to the tax office). A guide as of 2026, not legal advice:
 * the company changes any of it in Restaurant Setup → Settings, and should check the fiscal note with an accountant.
 * Receipt printers only print plain Latin letters, so the names here are ASCII.
 */
export interface CountryInfo {
    country: string;
    currency: string;
    minor_digits: number;
    cash_rounding: number;
    tax_inclusive: boolean;
    /** VAT, GST, Sales tax, IVA, TVA, MwSt, … */
    tax_name: string;
    /** What the seller's tax number is called: TIN, VAT No, ABN, GSTIN, TRN, RFC, CNPJ, … */
    tax_id_label: string;
    /** Heading the law asks for on the receipt (e.g. "Tax invoice"); empty = none */
    receipt_title: string;
    /** What the law needs beyond a printed receipt, or null when nothing is known */
    fiscal: string | null;
}

// ISO 3166-1 country → ISO 4217 currency (inhabited countries and territories)
const CURRENCY = `AD EUR AE AED AF AFN AG XCD AI XCD AL ALL AM AMD AO AOA AR ARS AS USD AT EUR AU AUD AW AWG AX EUR AZ AZN BA BAM BB BBD
BD BDT BE EUR BF XOF BG EUR BH BHD BI BIF BJ XOF BL EUR BM BMD BN BND BO BOB BQ USD BR BRL BS BSD BT BTN BW BWP BY BYN BZ BZD
CA CAD CC AUD CD CDF CF XAF CG XAF CH CHF CI XOF CK NZD CL CLP CM XAF CN CNY CO COP CR CRC CU CUP CV CVE CW XCG CX AUD CY EUR
CZ CZK DE EUR DJ DJF DK DKK DM XCD DO DOP DZ DZD EC USD EE EUR EG EGP EH MAD ER ERN ES EUR ET ETB FI EUR FJ FJD FK FKP FM USD
FO DKK FR EUR GA XAF GB GBP GD XCD GE GEL GF EUR GG GBP GH GHS GI GIP GL DKK GM GMD GN GNF GP EUR GQ XAF GR EUR GT GTQ GU USD
GW XOF GY GYD HK HKD HN HNL HR EUR HT HTG HU HUF ID IDR IE EUR IL ILS IM GBP IN INR IO USD IQ IQD IR IRR IS ISK IT EUR JE GBP
JM JMD JO JOD JP JPY KE KES KG KGS KH KHR KI AUD KM KMF KN XCD KP KPW KR KRW KW KWD KY KYD KZ KZT LA LAK LB LBP LC XCD LI CHF
LK LKR LR LRD LS LSL LT EUR LU EUR LV EUR LY LYD MA MAD MC EUR MD MDL ME EUR MF EUR MG MGA MH USD MK MKD ML XOF MM MMK MN MNT
MO MOP MP USD MQ EUR MR MRU MS XCD MT EUR MU MUR MV MVR MW MWK MX MXN MY MYR MZ MZN NA NAD NC XPF NE XOF NF AUD NG NGN NI NIO
NL EUR NO NOK NP NPR NR AUD NU NZD NZ NZD OM OMR PA USD PE PEN PF XPF PG PGK PH PHP PK PKR PL PLN PM EUR PN NZD PR USD PS ILS
PT EUR PW USD PY PYG QA QAR RE EUR RO RON RS RSD RU RUB RW RWF SA SAR SB SBD SC SCR SD SDG SE SEK SG SGD SH SHP SI EUR SJ NOK
SK EUR SL SLE SM EUR SN XOF SO SOS SR SRD SS SSP ST STN SV USD SX XCG SY SYP SZ SZL TC USD TD XAF TG XOF TH THB TJ TJS TK NZD
TL USD TM TMT TN TND TO TOP TR TRY TT TTD TV AUD TW TWD TZ TZS UA UAH UG UGX US USD UY UYU UZ UZS VA EUR VC XCD VE VES VG USD
VI USD VN VND VU VUV WF XPF WS WST XK EUR YE YER YT EUR ZA ZAR ZM ZMW ZW ZWG`;

// Decimals in everyday prices: ISO 4217 zero-decimal currencies, plus those priced in whole units in practice
const ZERO_DIGITS = new Set('BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX VND VUV XAF XOF XPF IDR COP TWD HUF UZS IQD LBP IRR MMK LAK TZS KHR MGA KPW SYP'.split(' '));
const THREE_DIGITS = new Set('BHD KWD OMR JOD TND LYD'.split(' '));

// Smallest cash step where small coins are gone or rounding is the rule
const CASH_ROUNDING: Record<string, number> = {
    AU: 0.05, NZ: 0.1, CA: 0.05, CH: 0.05, LI: 0.05, SE: 1, NO: 1, DK: 0.5, FO: 0.5, GL: 0.5, FI: 0.05, NL: 0.05, BE: 0.05,
    IE: 0.05, IT: 0.05, SK: 0.05, MY: 0.05, IN: 1, HU: 5, CZ: 1, IL: 0.1, CL: 10, PE: 0.1, CO: 50,
};

// Where menu prices usually leave the tax out and add it at the till
const TAX_EXCLUSIVE = new Set(['US', 'CA']);

const group = (codes: string, value: string) => Object.fromEntries(codes.split(' ').map((c) => [c, value]));
const TAX_NAME: Record<string, string> = {
    ...group('AU NZ SG IN MV PG BT', 'GST'),
    ...group('ES PT IT MX AR CL CO EC UY PY BO VE GT SV HN NI CR CV AO MZ ST GW', 'IVA'),
    ...group('FR LU MC MA TN DZ RO SN CI CM ML BF NE TG BJ GA CG CD CF TD GN MG HT', 'TVA'),
    ...group('DE AT', 'MwSt'), ...group('NL SR', 'BTW'), ...group('SE DK', 'Moms'), NO: 'MVA', FI: 'ALV',
    ...group('CZ SK', 'DPH'), HU: 'AFA', ...group('HR RS BA ME', 'PDV'), ...group('SI MK', 'DDV'), TR: 'KDV', ID: 'PPN', MY: 'SST',
    PE: 'IGV', PA: 'ITBMS', DO: 'ITBIS', BR: 'Tributos', JP: 'Consumption tax', TW: 'Business tax', US: 'Sales tax', PK: 'Sales tax',
    JO: 'Sales tax', CA: 'Tax', HK: 'Tax', MO: 'Tax', KW: 'Tax', QA: 'Tax', BN: 'Tax', KY: 'Tax', BM: 'Tax', MM: 'Commercial tax',
};
const TAX_ID_LABEL: Record<string, string> = {
    ...group('AT BE BG CY DK EE GR HR IE LT LU LV MT RO SI GB ZA AE BH SA OM KE', 'VAT No'),
    AU: 'ABN', NZ: 'GST No', SG: 'GST Reg No', IN: 'GSTIN', CA: 'GST/HST No', US: 'Tax ID', DE: 'USt-IdNr', FR: 'TVA', ES: 'NIF', PT: 'NIF',
    IT: 'P.IVA', NL: 'BTW-nr', CH: 'MWST-Nr', PL: 'NIP', CZ: 'DIC', SK: 'IC DPH', HU: 'Adoszam', SE: 'Momsreg.nr', NO: 'Org.nr MVA',
    FI: 'Y-tunnus', TR: 'VKN', RU: 'INN', UA: 'IPN', AE: 'TRN', MX: 'RFC', BR: 'CNPJ', AR: 'CUIT', CL: 'RUT', UY: 'RUT', CO: 'NIT',
    BO: 'NIT', GT: 'NIT', SV: 'NIT', PE: 'RUC', EC: 'RUC', PY: 'RUC', PA: 'RUC', HN: 'RTN', DO: 'RNC', VE: 'RIF', CR: 'Cedula',
    JP: 'Reg No', KR: 'Business Reg No', MY: 'SST No', ID: 'NPWP', VN: 'MST', PK: 'NTN', KE: 'PIN', EG: 'Tax Reg No',
};
const RECEIPT_TITLE: Record<string, string> = {
    ...group('AU NZ SG ZA AE BH OM IN', 'Tax invoice'), SA: 'Simplified tax invoice', PH: 'Invoice',
};

const ONLINE_REGISTER = 'An online cash register connected to the tax office is required';
const FISCAL: Record<string, string> = {
    AT: 'RKSV: the till needs a registered signature device (Registrierkasse)',
    BE: 'Restaurants need a certified till with a fiscal data module (GKS / SCU)',
    BG: 'Sales must go through a fiscal device connected to the NRA',
    HR: 'Fiskalizacija: every receipt is sent to the tax office (JIR / ZKI codes)',
    DE: 'KassenSichV: the till needs a certified TSE security module and must be registered',
    FR: 'Till software must be certified (NF 525 or equivalent)',
    GR: 'Receipts go to myDATA through a certified provider or fiscal device',
    HU: 'An online cash register connected to the tax office (NAV) is required',
    IT: 'Receipts go to the tax office through a registratore telematico (RT)',
    PL: 'An online cash register (kasa online) is required',
    PT: 'Billing software certified by the tax authority (ATCUD and QR code) is required',
    RO: 'Sales must go through an approved fiscal device (AMEF) reporting to ANAF',
    RS: 'An approved electronic fiscal device (ESIR) must issue every receipt',
    SI: 'Davcne blagajne: each receipt is confirmed by FURS (EOR code)',
    SK: 'eKasa: receipts are registered online with the tax office',
    ES: 'VERI*FACTU / TicketBAI rules for till software are being phased in',
    SE: 'The till must be registered and use a certified control unit (kontrollenhet)',
    NO: 'The till must meet the cash register rules (kassasystemloven) with a product declaration',
    AL: 'Online fiscalization: each receipt is confirmed by the tax office',
    ME: 'Online fiscalization: each receipt is confirmed by the tax office',
    MK: 'Sales must go through an approved fiscal device',
    BA: 'Sales must go through an approved fiscal device',
    TR: 'A new-generation fiscal cash register (OKC) or e-Arsiv receipts are required',
    RU: '54-FZ: an online cash register sending receipts to a fiscal data operator (OFD)',
    UA: 'A registered cash register or software register (PRRO) is required',
    BY: ONLINE_REGISTER, KZ: ONLINE_REGISTER, UZ: ONLINE_REGISTER, KG: ONLINE_REGISTER,
    AZ: ONLINE_REGISTER, GE: ONLINE_REGISTER, AM: ONLINE_REGISTER, MD: ONLINE_REGISTER,
    SA: 'ZATCA e-invoicing (FATOORA): simplified tax invoices need a QR code and are reported to ZATCA',
    AE: 'E-invoicing is being introduced (large businesses first, from 2026)',
    JO: 'JoFotara: invoices are issued through the national e-invoicing system',
    EG: 'E-receipts: B2C receipts are sent to the tax authority (ETA)',
    KE: 'eTIMS: every invoice is sent to KRA',
    TZ: 'Receipts come from an EFD or a virtual fiscal device (VFD)',
    UG: 'EFRIS e-receipts for VAT-registered businesses',
    RW: 'Receipts come from an electronic billing machine (EBM)',
    ZM: 'Smart Invoice: invoices are sent to ZRA',
    ZW: 'A fiscal device connected to ZIMRA is required',
    ET: 'A registered sales register machine is required',
    GH: 'E-VAT: invoices come from a GRA-certified system',
    PH: 'BIR: the POS must be accredited and have a permit to use (PTU) before use',
    CN: 'Fapiao: issue an official invoice through the tax system when asked',
    TW: 'Uniform (e-)invoices must be issued',
    KR: 'Card and cash receipts are reported to the NTS; cash receipts on request',
    VN: 'Restaurants must issue e-invoices generated from the cash register',
    PK: 'Larger restaurants must link the POS to FBR / provincial tax systems',
    BD: 'Sales must go through an EFD / SDC device registered with NBR',
    NP: 'Billing software must be approved by IRD',
    MY: 'MyInvois e-invoicing is being phased in (walk-in sales go on a consolidated e-invoice)',
    MN: 'E-barimt: receipts are sent to the tax office',
    JP: 'Qualified invoices: show your registration number (T + 13 digits) and tax per rate',
    CA: 'Quebec: restaurants must use a sales recording module (SRM)',
    MX: 'CFDI e-invoices on request: customers can ask for one',
    BR: 'NFC-e (or SAT in Sao Paulo) electronic consumer receipts',
    AR: 'Electronic invoices (ARCA) or a fiscal printer',
    CL: 'Electronic boleta (SII) for every sale',
    CO: 'DIAN electronic POS document (documento equivalente electronico)',
    PE: 'Electronic boleta (SUNAT)',
    EC: 'SRI electronic invoicing',
    UY: 'CFE electronic receipts (DGI)',
    PY: 'SIFEN electronic invoicing is being phased in',
    BO: 'SIAT electronic invoicing',
    CR: 'Electronic invoice / ticket (Hacienda)',
    GT: 'FEL electronic invoices (SAT)',
    SV: 'DTE electronic documents (Ministerio de Hacienda)',
    DO: 'Fiscal printer or e-CF electronic receipts (DGII)',
    PA: 'Fiscal printer or electronic invoice (DGI)',
    VE: 'A fiscal printer approved by SENIAT',
};

const currencyOf: Record<string, string> = {};
{
    const parts = CURRENCY.split(/\s+/).filter(Boolean);
    for (let i = 0; i < parts.length; i += 2) currencyOf[parts[i]] = parts[i + 1];
}
export const COUNTRY_CODES = Object.keys(currencyOf).sort();

export function minorDigits(currency: string): number {
    return ZERO_DIGITS.has(currency) ? 0 : THREE_DIGITS.has(currency) ? 3 : 2;
}

/** The country's starting point, or null for a code not in the list */
export function countryInfo(code: string): CountryInfo | null {
    const currency = currencyOf[code];
    if (!currency) return null;
    return {
        country: code, currency, minor_digits: minorDigits(currency), cash_rounding: CASH_ROUNDING[code] ?? 0,
        tax_inclusive: !TAX_EXCLUSIVE.has(code), tax_name: TAX_NAME[code] ?? 'VAT', tax_id_label: TAX_ID_LABEL[code] ?? 'TIN',
        receipt_title: RECEIPT_TITLE[code] ?? '', fiscal: FISCAL[code] ?? null,
    };
}
